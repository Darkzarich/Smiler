/* eslint-disable security/detect-non-literal-fs-filename */
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import Sharp from 'sharp';
import path from 'path';
import fs from 'fs/promises';
import { UserModel } from '@models/User';
import { removeFileByPath } from '@utils/remove-file-by-path';
import { createOversizedPng } from '@test-utils/create-oversized-png';
import { signUpRequest } from '@test-utils/request-auth';
import { BROWSER_ORIGIN } from '@test-utils/browser-origin';
import { ERRORS } from '@errors';
import {
  POST_SECTIONS_MAX,
  POST_MAX_UPLOAD_IMAGE_SIZE,
  POST_MAX_IMAGE_WIDTH,
  BASE_UPLOAD_FOLDER,
} from '@constants/index';

const createTestImage = async (extension = Sharp.format.png) =>
  Sharp({
    create: {
      width: 100,
      height: 100,
      channels: 4,
      background: { r: 255, g: 0, b: 0, alpha: 0.5 },
    },
  })
    .toFormat(extension)
    .toBuffer();

const RANDOM_JPG_FILENAME_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/i;

describe('POST /posts/upload', () => {
  const TEST_UPLOAD_DIR = path.join(process.cwd(), BASE_UPLOAD_FOLDER);

  beforeEach(() => {
    jest.mocked(removeFileByPath).mockClear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  async function cleanTestUploadDir(userFolder = '') {
    return fs.rm(path.join(TEST_UPLOAD_DIR, userFolder), {
      recursive: true,
      force: true,
    });
  }

  it('Should return status 401 and an expected message if user is not signed in', async () => {
    const response = await request(global.app).post('/api/posts/upload');

    expect(response.body.error.message).toBe(ERRORS.UNAUTHORIZED);
    expect(response.status).toBe(401);
  });

  it("Should return status 404 and an expected message if didn't find the user", async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    await UserModel.deleteOne({ _id: currentUser._id });

    const response = await request(global.app)
      .post('/api/posts/upload')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    expect(response.body.error.message).toBe(ERRORS.USER_NOT_FOUND);
    expect(response.status).toBe(404);
  });

  it('Should return status 413 and an expected message if the post has too many sections', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    await UserModel.updateOne(
      { _id: currentUser._id },
      {
        $set: {
          template: {
            sections: Array(POST_SECTIONS_MAX).fill({}),
          },
        },
      },
    );

    const response = await request(global.app)
      .post('/api/posts/upload')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    expect(response.body.error.message).toBe(ERRORS.POST_SECTIONS_MAX_EXCEEDED);
    expect(response.status).toBe(413);
  });

  it('Should return status 422 and reject uploading image file with not supported extension', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const testImage = await createTestImage(Sharp.format.exr);

    const response = await request(global.app)
      .post('/api/posts/upload')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .attach('picture', testImage, 'test.exr');

    expect(response.status).toBe(422);
    expect(response.body.error.message).toBe(
      ERRORS.POST_INVALID_ATTACHMENT_EXTENSION,
    );

    await cleanTestUploadDir(currentUser._id);
  });

  it('Should return status 413 and reject uploading too big image file', async () => {
    const largeFile = Buffer.alloc(POST_MAX_UPLOAD_IMAGE_SIZE + 1);

    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const response = await request(global.app)
      .post('/api/posts/upload')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .attach('picture', largeFile, 'test.png');

    expect(response.status).toBe(413);
    expect(response.body.error.message).toBe(
      ERRORS.POST_MAX_UPLOAD_IMAGE_SIZE_EXCEEDED,
    );

    await cleanTestUploadDir(currentUser._id);
  });

  it('Should return status 422 and reject invalid image content before writing a file', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const response = await request(global.app)
      .post('/api/posts/upload')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .attach('picture', Buffer.from('not an image'), 'test.png');

    const uploadPath = path.join(TEST_UPLOAD_DIR, currentUser._id);

    expect(response.status).toBe(422);
    expect(response.body.error.message).toBe(
      ERRORS.POST_INVALID_ATTACHMENT_EXTENSION,
    );
    await expect(fs.readdir(uploadPath)).resolves.toEqual([]);

    await cleanTestUploadDir(currentUser._id);
  });

  it('Should return status 422 and reject an image whose declared dimensions exceed the pixel limit', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const response = await request(global.app)
      .post('/api/posts/upload')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .attach('picture', createOversizedPng(), 'test.png');

    const uploadPath = path.join(TEST_UPLOAD_DIR, currentUser._id);

    expect(response.status).toBe(422);
    expect(response.body.error.message).toBe(
      ERRORS.POST_INVALID_ATTACHMENT_EXTENSION,
    );
    await expect(fs.readdir(uploadPath)).resolves.toEqual([]);

    await cleanTestUploadDir(currentUser._id);
  });

  it.each([
    Sharp.format.png,
    Sharp.format.jpeg,
    { ...Sharp.format.jpeg, id: 'jpg' },
    Sharp.format.gif,
  ])('Should upload valid image file with extension ".$id"', async (format) => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const testImage = await createTestImage(format);

    const response = await request(global.app)
      .post('/api/posts/upload')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .attach('picture', testImage, `test.${format.id}`);

    const uploadPath = path.join(TEST_UPLOAD_DIR, currentUser._id);

    const files = await fs.readdir(uploadPath);

    expect(response.status).toBe(200);
    expect(files.length).toBe(1);
    expect(files[0]).toMatch(RANDOM_JPG_FILENAME_REGEX);
    await expect(fs.access(uploadPath)).resolves.toBeUndefined();

    await cleanTestUploadDir(currentUser._id);
  });

  it('Should resize original uploaded image and keep its shape', async () => {
    // Some gradient svg just to compose and make the image bigger
    const gradientSvg =
      '<svg width="1000" height="1000" version="1.1" xmlns="http://www.w3.org/2000/svg">' +
      '  <defs>' +
      '      <linearGradient id="Gradient2" x1="0" x2="0" y1="0" y2="1">' +
      '        <stop offset="0%" stop-color="green" stop-opacity="60"/>' +
      '        <stop offset="100%" stop-color="blue" stop-opacity="0"/>' +
      '      </linearGradient>' +
      '  </defs>' +
      '<rect x="0" y="0" width="1000" height="1000" fill="url(#Gradient2)"/>' +
      '</svg>';

    const buffer = await Sharp({
      create: {
        width: 1000,
        height: 1000,
        channels: 4,
        background: { r: 232, g: 32, b: 111, alpha: 0.8 },
      },
    })
      .composite([{ input: Buffer.from(gradientSvg) }])
      .toFormat(Sharp.format.jpeg)
      .toBuffer();

    const originalFileSize = buffer.byteLength;

    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const uploadPath = path.join(TEST_UPLOAD_DIR, currentUser._id);

    await request(global.app)
      .post('/api/posts/upload')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .attach('picture', buffer, `test.png`);

    const files = await fs.readdir(uploadPath);
    const newFile = await fs.readFile(path.join(uploadPath, files[0]));

    const newImageSize = await Sharp(newFile).metadata();

    expect(originalFileSize).toBeGreaterThan(newFile.byteLength);
    // A square stays a square: `cover` used to crop it to the 360x640 box
    expect(newImageSize.width).toBe(POST_MAX_IMAGE_WIDTH);
    expect(newImageSize.height).toBe(POST_MAX_IMAGE_WIDTH);

    await cleanTestUploadDir(currentUser._id);
  });

  it('Should add the returned file section to the template and stamp it', async () => {
    const testImage = await createTestImage(Sharp.format.jpeg);

    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const uploadPath = path.join(TEST_UPLOAD_DIR, currentUser._id);
    const uploadStartedAt = Date.now();

    const response = await request(global.app)
      .post('/api/posts/upload')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .attach('picture', testImage, 'test.png');

    const files = await fs.readdir(uploadPath);

    const user = await UserModel.findById(currentUser._id)
      .select({ template: 1 })
      .lean();

    const section = {
      hash: expect.any(String),
      type: 'pic',
      url: `${BASE_UPLOAD_FOLDER}/${currentUser._id}/${files[0]}`,
      isFile: true,
    };

    expect(response.status).toBe(200);
    expect(response.body).toEqual(section);
    expect(user!.template.sections).toEqual([section]);

    await cleanTestUploadDir(currentUser._id);

    expect(user!.template.updatedAt?.getTime()).toBeGreaterThanOrEqual(
      uploadStartedAt,
    );
  });

  it('Should return status 500 and remove the uploaded file if saving the template section fails', async () => {
    const testImage = await createTestImage(Sharp.format.jpeg);

    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const uploadPath = path.join(TEST_UPLOAD_DIR, currentUser._id);
    const updateOneSpy = jest
      .spyOn(UserModel, 'updateOne')
      .mockRejectedValueOnce(new Error('DB unavailable'));
    jest.mocked(removeFileByPath).mockImplementationOnce(async (filePath) => {
      await fs.unlink(path.join(process.cwd(), filePath.replace(/^\//, '')));
    });

    const response = await request(global.app)
      .post('/api/posts/upload')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .attach('picture', testImage, 'test.png');

    expect(response.status).toBe(500);
    expect(updateOneSpy).toHaveBeenCalledTimes(1);
    expect(removeFileByPath).toHaveBeenCalledTimes(1);
    const [removedPath] = jest.mocked(removeFileByPath).mock.calls[0];
    expect(
      removedPath.startsWith(`${BASE_UPLOAD_FOLDER}/${currentUser._id}/`),
    ).toBe(true);
    expect(path.basename(removedPath)).toMatch(RANDOM_JPG_FILENAME_REGEX);
    await expect(fs.readdir(uploadPath)).resolves.toEqual([]);

    await cleanTestUploadDir(currentUser._id);
  });

  it('Should return status 422 and reject an unexpected text field', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );
    const testImage = await createTestImage(Sharp.format.png);

    const response = await request(global.app)
      .post('/api/posts/upload')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .attach('picture', testImage, 'test.png')
      .field('unexpected', 'value');

    const uploadPath = path.join(TEST_UPLOAD_DIR, currentUser._id);
    const user = await UserModel.findById(currentUser._id)
      .select({ template: 1 })
      .lean();

    expect(response.status).toBe(422);
    expect(user!.template.sections).toEqual([]);
    await expect(fs.readdir(uploadPath)).resolves.toEqual([]);

    await cleanTestUploadDir(currentUser._id);
  });

  it('Should return status 422 and reject a file under an unexpected field name', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );
    const testImage = await createTestImage(Sharp.format.png);

    const response = await request(global.app)
      .post('/api/posts/upload')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .attach('unexpected', testImage, 'test.png');

    expect(response.status).toBe(422);

    await cleanTestUploadDir(currentUser._id);
  });

  it('Should return status 413 and reject a multipart body over the total request limit', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );
    const testImage = await createTestImage(Sharp.format.png);
    const boundary = '----smiler-upload-limit';
    const preamble = Buffer.alloc(POST_MAX_UPLOAD_IMAGE_SIZE + 128 * 1024, 'a');
    const body = Buffer.concat([
      preamble,
      Buffer.from(
        `\r\n--${boundary}\r\nContent-Disposition: form-data; name="picture"; filename="test.png"\r\nContent-Type: image/png\r\n\r\n`,
      ),
      testImage,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);

    const response = await request(global.app)
      .post('/api/posts/upload')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('Content-Type', `multipart/form-data; boundary=${boundary}`)
      .send(body);

    const user = await UserModel.findById(currentUser._id)
      .select({ template: 1 })
      .lean();

    expect(response.status).toBe(413);
    expect(user!.template.sections).toEqual([]);

    await cleanTestUploadDir(currentUser._id);
  });

  it('Should return status 413 for a chunked multipart body over the total request limit', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );
    const testImage = await createTestImage(Sharp.format.png);
    const boundary = '----smiler-chunked-limit';
    const preamble = Buffer.alloc(POST_MAX_UPLOAD_IMAGE_SIZE + 128 * 1024, 'a');
    const body = Buffer.concat([
      preamble,
      Buffer.from(
        `\r\n--${boundary}\r\nContent-Disposition: form-data; name="picture"; filename="test.png"\r\nContent-Type: image/png\r\n\r\n`,
      ),
      testImage,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);

    const server = global.app.listen(0);
    let statusCode: number | undefined;

    try {
      await new Promise<void>((resolve, reject) => {
        const { port } = server.address() as AddressInfo;
        const req = http.request(
          {
            port,
            method: 'POST',
            path: '/api/posts/upload',
            headers: {
              Cookie: sessionCookie,
              'X-CSRF-Token': csrfToken,
              Origin: BROWSER_ORIGIN,
              'Content-Type': `multipart/form-data; boundary=${boundary}`,
              'Transfer-Encoding': 'chunked',
            },
          },
          (res) => {
            res.resume();
            res.on('end', () => {
              statusCode = res.statusCode;
              resolve();
            });
          },
        );

        req.on('error', reject);
        req.write(body);
        req.end();
      });
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }

    const user = await UserModel.findById(currentUser._id)
      .select({ template: 1 })
      .lean();

    expect(statusCode).toBe(413);
    expect(user!.template.sections).toEqual([]);

    await cleanTestUploadDir(currentUser._id);
  });
});
