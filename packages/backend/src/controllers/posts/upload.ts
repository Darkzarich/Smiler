import type { Request, NextFunction } from 'express';
import { randomUUID } from 'crypto';
import { join } from 'path';
import { mkdir } from 'fs/promises';
import DiskStorage from '@libs/DiskStorage';
import { createSharp, isAllowedImageMetadata } from '@libs/image';
import {
  assertUploadRequestSize,
  createUploadMulter,
  mapUploadError,
} from '@libs/multipart-upload';
import { UserModel } from '@models/User';
import { POST_SECTION_TYPES } from '@models/Post';
import {
  POST_SECTIONS_MAX,
  POST_MAX_IMAGE_HEIGHT,
  POST_MAX_IMAGE_WIDTH,
  BASE_UPLOAD_FOLDER,
  ALLOWED_PICTURE_MIME_TYPES,
} from '@constants/index';
import {
  ContentTooLargeError,
  ValidationError,
  AppError,
  NotFoundError,
  ERRORS,
} from '@errors';
import { sendSuccess } from '@utils/response-utils';
import { removeFileByPath } from '@utils/remove-file-by-path';
import { nanoid } from 'nanoid';
import type { ApiResponse } from '@libs/api-router';
import type { postPictureSectionSchema } from '@validators/posts';

const ALLOWED_UPLOAD_MIME_TYPES = new Set(ALLOWED_PICTURE_MIME_TYPES);

const postMulter = createUploadMulter({
  storage: new DiskStorage({
    destination(req) {
      return {
        error: null,
        value: join(process.cwd(), BASE_UPLOAD_FOLDER, req.session.userId!),
      };
    },
    filename() {
      return {
        error: null,
        value: `${randomUUID()}.jpg`,
      };
    },
    metadata(_req, _file, metadata) {
      if (!isAllowedImageMetadata(metadata)) {
        return {
          error: new ValidationError(ERRORS.POST_INVALID_ATTACHMENT_EXTENSION),
        };
      }

      return {
        error: null,
      };
    },
    metadataError() {
      return new ValidationError(ERRORS.POST_INVALID_ATTACHMENT_EXTENSION);
    },
    sharp(_req, _file, input) {
      const resizer = createSharp(input)
        .resize(POST_MAX_IMAGE_WIDTH, POST_MAX_IMAGE_HEIGHT, {
          fit: 'inside',
          withoutEnlargement: true,
        })
        .jpeg({
          quality: 60,
          progressive: true,
        });

      return {
        error: null,
        value: resizer,
      };
    },
  }),
  fileFilter: (_, file, callback) => {
    if (!ALLOWED_UPLOAD_MIME_TYPES.has(file.mimetype)) {
      callback(new ValidationError(ERRORS.POST_INVALID_ATTACHMENT_EXTENSION));

      return;
    }

    // Accept the file
    callback(null, true);
  },
}).single('picture'); // frontend form-data name for file

export async function upload(
  req: Request,
  res: ApiResponse<typeof postPictureSectionSchema>,
  next: NextFunction,
) {
  assertUploadRequestSize(req);

  const { userId } = req.session;

  const user = await UserModel.findById(userId).select('template').lean();

  if (!user) {
    throw new NotFoundError(ERRORS.USER_NOT_FOUND);
  }

  if (user.template.sections.length >= POST_SECTIONS_MAX) {
    throw new ContentTooLargeError(ERRORS.POST_SECTIONS_MAX_EXCEEDED);
  }

  const rootFolder = process.cwd();

  // eslint-disable-next-line security/detect-non-literal-fs-filename
  await mkdir(join(rootFolder, BASE_UPLOAD_FOLDER, userId!), {
    recursive: true,
  });

  // Initiate the upload with multer middleware but calling it as a function
  postMulter(req, res, async (error) => {
    if (error) {
      next(mapUploadError(error));

      return;
    }

    if (!req.file) {
      next(new AppError());

      return;
    }

    // Getting the path that looks like "/uploads/username/file.jpg"
    const fileRelativePath = req.file.path.replace(process.cwd(), '');

    const newSection = {
      type: POST_SECTION_TYPES.PICTURE,
      url: fileRelativePath,
      hash: nanoid(4),
      isFile: true,
    } as const;

    try {
      try {
        await UserModel.updateOne(
          { _id: userId },
          {
            $push: { 'template.sections': newSection },
            $set: { 'template.updatedAt': new Date() },
          },
        );
      } catch (updateError) {
        await removeFileByPath(fileRelativePath);

        throw updateError;
      }

      sendSuccess(res, newSection);
    } catch (uploadError) {
      next(uploadError);
    }
  });
}
