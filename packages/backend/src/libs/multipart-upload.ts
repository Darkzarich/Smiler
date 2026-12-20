import { Transform, type Writable } from 'node:stream';
import type { Request } from 'express';
import multer from 'multer';
import { POST_MAX_UPLOAD_IMAGE_SIZE } from '@constants/index';
import { ContentTooLargeError, ValidationError, ERRORS } from '@errors';

/** Room for the multipart boundary and part headers on top of the picture. */
const MULTIPART_OVERHEAD = 64 * 1024;

export const UPLOAD_MAX_REQUEST_BODY_SIZE =
  POST_MAX_UPLOAD_IMAGE_SIZE + MULTIPART_OVERHEAD;

export const UPLOAD_LIMITS = {
  parts: 2,
  fields: 0,
  fieldSize: 1024,
  files: 1,
  fileSize: POST_MAX_UPLOAD_IMAGE_SIZE,
} as const;

type UploadStreamHandler = (req: Request, busboy: Writable) => void;

type UploadMulterOptions = multer.Options & {
  streamHandler: UploadStreamHandler;
};

/** Rejects an upload whose declared size is already over the cap, before the
 * controller queries the database or multer reads the body. */
export function assertUploadRequestSize(req: Request) {
  const contentLength = req.headers['content-length'];

  if (
    contentLength !== undefined &&
    Number(contentLength) > UPLOAD_MAX_REQUEST_BODY_SIZE
  ) {
    throw new ContentTooLargeError(ERRORS.UPLOAD_REQUEST_TOO_LARGE);
  }
}

/** Counts bytes as multer reads them, so a chunked upload cannot bypass the
 * cap by omitting Content-Length. */
function limitUploadRequestBody(req: Request, busboy: Writable) {
  let received = 0;
  const limiter = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      received += chunk.length;

      if (received > UPLOAD_MAX_REQUEST_BODY_SIZE) {
        callback(new ContentTooLargeError(ERRORS.UPLOAD_REQUEST_TOO_LARGE));

        return;
      }

      callback(null, chunk);
    },
  });

  limiter.on('error', (error) => {
    req.unpipe(limiter);
    limiter.unpipe(busboy);
    busboy.destroy(error);
  });

  req.pipe(limiter).pipe(busboy);
}

export function createUploadMulter(options: multer.Options) {
  const uploadOptions: UploadMulterOptions = {
    ...options,
    limits: UPLOAD_LIMITS,
    streamHandler: limitUploadRequestBody,
  };

  return multer(uploadOptions);
}

export function mapUploadError(error: unknown): Error {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return new ContentTooLargeError(
        ERRORS.POST_MAX_UPLOAD_IMAGE_SIZE_EXCEEDED,
      );
    }

    return new ValidationError(ERRORS.POST_INVALID_ATTACHMENT_FORM);
  }

  return error instanceof Error ? error : new Error(String(error));
}
