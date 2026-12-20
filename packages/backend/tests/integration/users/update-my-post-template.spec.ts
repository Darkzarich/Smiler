import request from 'supertest';
import { pick } from 'lodash';
import { signUpRequest } from '@test-utils/request-auth';
import { UserModel } from '@models/User';
import { generateRandomPost } from '@test-data-generators';
import { ERRORS } from '@errors';
import {
  POST_SECTIONS_MAX,
  POST_TITLE_MAX_LENGTH,
  POST_MAX_TAGS,
  POST_MAX_TAG_LEN,
} from '@constants/index';

const post = generateRandomPost();

const requiredPostFields = pick(post, ['title', 'sections']);

describe('PUT /users/me/template', () => {
  it('Should return status 401 and an expected message if user is not signed in', async () => {
    const response = await request(global.app).put('/api/users/me/template');

    expect(response.body.error.message).toBe(ERRORS.UNAUTHORIZED);
    expect(response.status).toBe(401);
  });

  it('Should return status 422 and an expected message if title is too long', async () => {
    const { sessionCookie, csrfToken } = await signUpRequest(global.app);

    const response = await request(global.app)
      .put('/api/users/me/template')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({
        ...requiredPostFields,
        title: 'a'.repeat(POST_TITLE_MAX_LENGTH + 1),
      });

    expect(response.body.error.message).toBe(
      ERRORS.POST_TITLE_MAX_LENGTH_EXCEEDED,
    );
    expect(response.status).toBe(422);
  });

  it('Should accept an empty title', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const response = await request(global.app)
      .put('/api/users/me/template')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ title: '', sections: [], tags: [] });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      title: '',
      sections: [],
      tags: [],
    });

    const userFromDb = await UserModel.findById(currentUser._id).lean();

    expect(userFromDb!.template.title).toBe('');
  });

  it('Should accept a picture section with an empty url', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const section = { type: 'pic', url: '', hash: 'abc1' };

    const response = await request(global.app)
      .put('/api/users/me/template')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ sections: [section] });

    expect(response.status).toBe(200);
    expect(response.body.sections).toEqual([section]);

    const userFromDb = await UserModel.findById(currentUser._id).lean();

    expect(userFromDb!.template.sections).toEqual([section]);
  });

  it('Should accept a picture section with no url', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const response = await request(global.app)
      .put('/api/users/me/template')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ sections: [{ type: 'pic', hash: 'abc1' }] });

    expect(response.status).toBe(200);
    expect(response.body.sections).toEqual([
      { type: 'pic', url: '', hash: 'abc1' },
    ]);

    const userFromDb = await UserModel.findById(currentUser._id).lean();

    expect(userFromDb!.template.sections).toEqual([
      { type: 'pic', url: '', hash: 'abc1' },
    ]);
  });

  it('Should accept a video section with an empty url', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const section = { type: 'vid', url: '', hash: 'vid1' };

    const response = await request(global.app)
      .put('/api/users/me/template')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ sections: [section] });

    expect(response.status).toBe(200);
    expect(response.body.sections).toEqual([section]);

    const userFromDb = await UserModel.findById(currentUser._id).lean();

    expect(userFromDb!.template.sections).toEqual([section]);
  });

  it('Should accept a video section with no url', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const response = await request(global.app)
      .put('/api/users/me/template')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ sections: [{ type: 'vid', hash: 'vid1' }] });

    expect(response.status).toBe(200);
    expect(response.body.sections).toEqual([
      { type: 'vid', url: '', hash: 'vid1' },
    ]);

    const userFromDb = await UserModel.findById(currentUser._id).lean();

    expect(userFromDb!.template.sections).toEqual([
      { type: 'vid', url: '', hash: 'vid1' },
    ]);
  });

  it('Should accept an empty text section', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const section = { type: 'text', content: '', hash: 'txt1' };

    const response = await request(global.app)
      .put('/api/users/me/template')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ sections: [section] });

    expect(response.status).toBe(200);
    expect(response.body.sections).toEqual([section]);

    const userFromDb = await UserModel.findById(currentUser._id).lean();

    expect(userFromDb!.template.sections).toEqual([section]);
  });

  it('Should return status 422 and an expected message if picture section url is not an URL', async () => {
    const { sessionCookie, csrfToken } = await signUpRequest(global.app);

    const response = await request(global.app)
      .put('/api/users/me/template')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ sections: [{ type: 'pic', url: 'test' }] });

    expect(response.body.error.message).toBe(
      ERRORS.POST_PIC_SECTION_URL_INVALID,
    );
    expect(response.status).toBe(422);
  });

  it('Should return status 422 and an expected message if video section url is not an URL', async () => {
    const { sessionCookie, csrfToken } = await signUpRequest(global.app);

    const response = await request(global.app)
      .put('/api/users/me/template')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ sections: [{ type: 'vid', url: 'test' }] });

    expect(response.body.error.message).toBe(
      ERRORS.POST_VIDEO_SECTION_URL_INVALID,
    );
    expect(response.status).toBe(422);
  });

  it('Should return status 422 and an expected message if too many tags', async () => {
    const { sessionCookie, csrfToken } = await signUpRequest(global.app);

    const response = await request(global.app)
      .put('/api/users/me/template')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({
        ...requiredPostFields,
        tags: Array(POST_MAX_TAGS + 1).fill(post.tags[0]),
      });

    expect(response.body.error.message).toBe(ERRORS.POST_MAX_TAGS_EXCEEDED);
    expect(response.status).toBe(422);
  });

  it('Should return status 422 and an expected message if too long tag', async () => {
    const { sessionCookie, csrfToken } = await signUpRequest(global.app);

    const response = await request(global.app)
      .put('/api/users/me/template')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({
        ...requiredPostFields,
        tags: ['a'.repeat(POST_MAX_TAG_LEN + 1)],
      });

    expect(response.body.error.message).toBe(ERRORS.POST_TAG_MAX_LEN_EXCEEDED);
    expect(response.status).toBe(422);
  });

  it('Should return status 422 and an expected message if too many sections', async () => {
    const { sessionCookie, csrfToken } = await signUpRequest(global.app);

    const response = await request(global.app)
      .put('/api/users/me/template')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({
        ...requiredPostFields,
        sections: Array(POST_SECTIONS_MAX + 1).fill(
          requiredPostFields.sections[0],
        ),
      });

    expect(response.body.error.message).toBe(ERRORS.POST_SECTIONS_MAX_EXCEEDED);
    expect(response.status).toBe(422);
  });

  it('Should return status 200 and the updated template after a successful update', async () => {
    const { sessionCookie, csrfToken } = await signUpRequest(global.app);

    const response = await request(global.app)
      .put('/api/users/me/template')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({
        ...requiredPostFields,
        tags: post.tags,
      });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      title: requiredPostFields.title,
      tags: post.tags,
      sections: requiredPostFields.sections.map((section) => ({
        ...section,
        hash: expect.any(String),
      })),
      updatedAt: expect.any(String),
    });
  });

  it('Should stamp the template with the time of the save', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const before = Date.now();

    const response = await request(global.app)
      .put('/api/users/me/template')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send(requiredPostFields);

    const userFromDb = await UserModel.findById(currentUser._id).lean();
    const savedAt = userFromDb!.template.updatedAt!.getTime();

    expect(savedAt).toBeGreaterThanOrEqual(before);
    expect(savedAt).toBeLessThanOrEqual(Date.now());
    expect(response.body.updatedAt).toBe(
      userFromDb!.template.updatedAt!.toISOString(),
    );
  });

  it('Should stamp the template even when the save changes nothing', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const savedAt = new Date('2026-09-13T10:00:00.000Z');

    await UserModel.updateOne(
      { _id: currentUser._id },
      { $set: { 'template.updatedAt': savedAt } },
    );

    await request(global.app)
      .put('/api/users/me/template')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({});

    const userFromDb = await UserModel.findById(currentUser._id).lean();

    expect(userFromDb!.template.updatedAt!.getTime()).toBeGreaterThan(
      savedAt.getTime(),
    );
  });

  it('Should update title in user.template in the database', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const template = {
      title: 'new title',
    };

    await request(global.app)
      .put('/api/users/me/template')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send(template);

    const userFromDb = await UserModel.findById(currentUser._id).lean();

    expect(userFromDb!.template.title).toBe(template.title);
  });

  it('Should update tags in user.template in the database', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const template = {
      tags: ['new tag'],
    };

    await request(global.app)
      .put('/api/users/me/template')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send(template);

    const userFromDb = await UserModel.findById(currentUser._id).lean();

    expect(userFromDb!.template.tags).toEqual(['new tag']);
  });

  it('Should update sections in user.template in the database', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const template = {
      sections: [
        {
          type: 'text',
          content: 'new section',
        },
      ],
    };

    await request(global.app)
      .put('/api/users/me/template')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send(template);

    const userFromDb = await UserModel.findById(currentUser._id).lean();

    expect(userFromDb!.template.sections).toEqual(
      template.sections.map((section) => ({
        ...section,
        hash: expect.any(String),
      })),
    );
  });

  it('Should update all: title, tags and sections in user.template in the database', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const template = {
      title: 'new title',
      tags: ['new tag'],
      sections: [
        {
          type: 'text',
          content: 'new section',
        },
      ],
    };

    await request(global.app)
      .put('/api/users/me/template')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send(template);

    const userFromDb = await UserModel.findById(currentUser._id).lean();

    expect(userFromDb!.template).toEqual({
      ...template,
      tags: ['new tag'],
      sections: template.sections.map((section) => ({
        ...section,
        hash: expect.any(String),
      })),
      updatedAt: expect.any(Date),
    });
  });
});
