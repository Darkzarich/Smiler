import request from 'supertest';
import { ERRORS } from '@errors';
import { SESSION_COOKIE_NAME } from '@constants/index';
import { findSessionCookie, signUpRequest } from '@test-utils/request-auth';
import { CSRF_ERROR_CODE } from '@middlewares/csrf';
import {
  BROWSER_ORIGIN,
  withoutBrowserOrigin,
} from '@test-utils/browser-origin';

describe('CSRF protection', () => {
  it('Returns a CSRF token and session cookie', async () => {
    const response = await request(global.app).get('/api/auth/csrf');

    expect(response.status).toBe(200);
    expect(response.body.csrfToken).toEqual(expect.any(String));
    expect(findSessionCookie(response.headers['set-cookie'])).toContain(
      `${SESSION_COOKIE_NAME}=`,
    );
  });

  it('Rejects an authenticated write request without a CSRF token', async () => {
    const { sessionCookie } = await signUpRequest(global.app);

    const response = await request(global.app)
      .post('/api/posts')
      .set('Cookie', sessionCookie);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe(CSRF_ERROR_CODE);
    expect(response.body.error.message).toBe(ERRORS.CSRF_INVALID);
  });

  it('Rejects an authenticated write request with an invalid CSRF token', async () => {
    const { sessionCookie } = await signUpRequest(global.app);

    const response = await request(global.app)
      .post('/api/posts')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', 'invalid-token');

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe(CSRF_ERROR_CODE);
    expect(response.body.error.message).toBe(ERRORS.CSRF_INVALID);
  });

  it('Rejects a valid CSRF token with a disallowed Referer and no Origin', async () => {
    const { sessionCookie, csrfToken } = await signUpRequest(global.app);

    const response = await withoutBrowserOrigin(
      request(global.app).post('/api/posts'),
    )
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('Referer', 'https://unlisted.example/post/create');

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe(CSRF_ERROR_CODE);
    expect(response.body.error.message).toBe(ERRORS.CSRF_INVALID);
  });

  it('Rejects a valid CSRF token sent with neither Origin nor Referer', async () => {
    const { sessionCookie, csrfToken } = await signUpRequest(global.app);

    const response = await withoutBrowserOrigin(
      request(global.app).post('/api/posts'),
    )
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe(CSRF_ERROR_CODE);
    expect(response.body.error.message).toBe(ERRORS.CSRF_INVALID);
  });

  it('Allows an authenticated write request with a valid token and an allowed Referer', async () => {
    const { sessionCookie, csrfToken } = await signUpRequest(global.app);

    const response = await withoutBrowserOrigin(
      request(global.app).post('/api/posts'),
    )
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('Referer', `${BROWSER_ORIGIN}/post/create`);

    expect(response.status).toBe(422);
    expect(response.body.error.message).toBe(ERRORS.POST_TITLE_REQUIRED);
  });

  it('Allows an authenticated write request with a valid token and allowed origin', async () => {
    const { sessionCookie, csrfToken } = await signUpRequest(global.app);

    const response = await request(global.app)
      .post('/api/posts')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('Origin', BROWSER_ORIGIN);

    expect(response.status).toBe(422);
    expect(response.body.error.message).toBe(ERRORS.POST_TITLE_REQUIRED);
  });

  it('Does not require a CSRF token for safe methods', async () => {
    const { sessionCookie, currentUser } = await signUpRequest(global.app);

    const response = await request(global.app)
      .get('/api/auth/current')
      .set('Cookie', sessionCookie);

    expect(response.status).toBe(200);
    expect(response.body._id).toBe(currentUser._id);
  });

  it.each(['/api/auth/signin/', '/api/auth/SIGNIN', '/api/auth/SignIn/'])(
    'Rejects sign-in at %s without a CSRF token',
    async (path) => {
      await signUpRequest(global.app);

      const response = await request(global.app).post(path).send({
        email: 'test-user@test.com',
        password: '123456',
      });

      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe(CSRF_ERROR_CODE);
      expect(response.body.error.message).toBe(ERRORS.CSRF_INVALID);
    },
  );

  it.each(['/api/auth/signup/', '/api/auth/SIGNUP', '/api/auth/SignUp/'])(
    'Rejects sign-up at %s without a CSRF token',
    async (path) => {
      const response = await request(global.app).post(path).send({
        login: 'newUser',
        email: 'new-user@test.com',
        password: '123456',
        confirm: '123456',
      });

      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe(CSRF_ERROR_CODE);
      expect(response.body.error.message).toBe(ERRORS.CSRF_INVALID);
    },
  );
});
