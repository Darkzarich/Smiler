import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { ForbiddenError, ERRORS } from '@errors';
import { isAllowedOrigin } from '@utils/allowed-origins';

const CSRF_HEADER = 'x-csrf-token';
// Kept stable on purpose: the client retries on this code, not on the message
export const CSRF_ERROR_CODE = 'CSRF_INVALID';
const CSRF_TOKEN_BYTES = 32;
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function createCsrfToken() {
  return crypto.randomBytes(CSRF_TOKEN_BYTES).toString('hex');
}

export function getOrCreateCsrfToken(req: Request) {
  if (!req.session.csrfToken) {
    req.session.csrfToken = createCsrfToken();
  }

  return req.session.csrfToken;
}

function getHeaderValue(req: Request, header: string) {
  return req.get(header);
}

function getRefererOrigin(req: Request) {
  const referer = getHeaderValue(req, 'referer');

  if (!referer) {
    return undefined;
  }

  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}

function requestHasAllowedBrowserOrigin(req: Request) {
  const origin = getHeaderValue(req, 'origin');

  if (origin) {
    return isAllowedOrigin(origin);
  }

  const refererOrigin = getRefererOrigin(req);

  if (refererOrigin === null) {
    return false;
  }

  if (refererOrigin) {
    return isAllowedOrigin(refererOrigin);
  }

  // Browsers always send Origin on state-changing requests, so a request with
  // neither header is not the browser client this check exists to protect
  return false;
}

function isValidToken(req: Request) {
  const actualToken = getHeaderValue(req, CSRF_HEADER);
  const expectedToken = req.session.csrfToken;

  if (!actualToken || !expectedToken) {
    return false;
  }

  const actualTokenBuffer = Buffer.from(actualToken);
  const expectedTokenBuffer = Buffer.from(expectedToken);

  return (
    actualTokenBuffer.length === expectedTokenBuffer.length &&
    crypto.timingSafeEqual(actualTokenBuffer, expectedTokenBuffer)
  );
}

export function csrfProtectionMiddleware(
  req: Request,
  _: Response,
  next: NextFunction,
) {
  if (SAFE_METHODS.has(req.method)) {
    next();

    return;
  }

  // CSRF token checks are needed because this API authenticates browser users
  // with cookies/session, which browsers attach automatically to cross-site requests.
  if (!requestHasAllowedBrowserOrigin(req) || !isValidToken(req)) {
    next(new ForbiddenError(ERRORS.CSRF_INVALID, CSRF_ERROR_CODE));

    return;
  }

  next();
}
