import { STATUS_CODES } from 'node:http';
import type { NextFunction, Request, Response } from 'express';
import {
  AbstractError,
  AppError,
  BadRequestError,
  ConflictError,
  ContentTooLargeError,
  ERRORS,
  ValidationError,
} from '@errors';
import { logger } from '@libs/logger';
import {
  isCastError,
  isDuplicateKeyError,
  isValidationError,
} from '@utils/check-mongo-db-error';
import { getRouteTemplate } from '@utils/route-template';

function sendError(error: AbstractError, res: Response) {
  const { code, status, message, details } = error;

  res.status(status).json({
    error: {
      code,
      message,
      ...(details && { details }),
    },
  });
}

function getClientError(error: unknown) {
  if (error instanceof AbstractError && error.isOperational) {
    return error;
  }

  if (!(error instanceof Error) || !('status' in error)) {
    return undefined;
  }

  const { status } = error;

  if (
    typeof status !== 'number' ||
    !Number.isInteger(status) ||
    status < 400 ||
    status >= 500
  ) {
    return undefined;
  }

  // Parser errors can contain fragments of the request body in their messages.
  if (status === 400) {
    return new BadRequestError(ERRORS.INVALID_REQUEST_DATA);
  }

  if (status === 413) {
    return new ContentTooLargeError('The request body is too large');
  }

  return new AbstractError({
    code: 'RequestError',
    status,
    // eslint-disable-next-line security/detect-object-injection -- status is a validated 4xx integer.
    message: STATUS_CODES[status] ?? 'Request failed',
  });
}

export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (res.headersSent) {
    next(error);

    return;
  }

  const context = {
    requestId: req.id,
    userId: req.session?.userId,
    method: req.method,
    route: getRouteTemplate(req),
  };
  const clientError = getClientError(error);

  if (clientError) {
    logger.info('handled_request_error', {
      ...context,
      status: clientError.status,
      code: clientError.code,
      error_message: clientError.message,
    });

    sendError(clientError, res);

    return;
  }

  logger.error('unhandled_request_error', { ...context, error });

  // MongoDB error messages include collection names and offending values.
  if (isCastError(error) || isValidationError(error)) {
    sendError(new ValidationError(ERRORS.INVALID_REQUEST_DATA), res);

    return;
  }

  if (isDuplicateKeyError(error)) {
    sendError(new ConflictError(ERRORS.RESOURCE_CONFLICT), res);

    return;
  }

  sendError(new AppError(), res);
}
