import crypto from 'node:crypto';
import request from 'supertest';
import { ERRORS } from '@errors';
import { UserModel } from '@models/User';
import { SESSION_COOKIE_NAME } from '@constants/index';
import { CURRENT_HASH_PARAMS } from '@utils/password';
import {
  csrfRequest,
  findSessionCookie,
  getCookieValue,
} from '@test-utils/request-auth';

describe('POST api/auth/signup', () => {
  function generateSignUpCredentials() {
    return {
      email: 'test-user@test.com',
      password: '123456',
      confirm: '123456',
      login: 'test123',
    };
  }

  async function signUp(data: Record<string, unknown>) {
    const { csrfCookie, csrfToken } = await csrfRequest(global.app);

    return request(global.app)
      .post('/api/auth/signup')
      .set('Cookie', csrfCookie)
      .set('X-CSRF-Token', csrfToken)
      .send(data);
  }

  it('Returns status 422 and an expected message for not filled all fields (only email)', async () => {
    const response = await signUp({
      email: 'test-user@test.com',
    });

    expect(response.status).toBe(422);
    expect(response.body.error.message).toBe(ERRORS.AUTH_FIELDS_REQUIRED);
  });

  it('Returns status 422 and an expected message for not filled all fields (only password)', async () => {
    const response = await signUp({
      password: '123456',
    });

    expect(response.status).toBe(422);
    expect(response.body.error.message).toBe(ERRORS.AUTH_FIELDS_REQUIRED);
  });

  it('Returns status 422 and an expected message for not filled all fields (only login)', async () => {
    const response = await signUp({
      login: 'test',
    });

    expect(response.status).toBe(422);
    expect(response.body.error.message).toBe(ERRORS.AUTH_FIELDS_REQUIRED);
  });

  it('Returns status 422 and an expected message for not filled all fields (only confirm)', async () => {
    const response = await signUp({
      confirm: '123456',
    });

    expect(response.status).toBe(422);
    expect(response.body.error.message).toBe(ERRORS.AUTH_FIELDS_REQUIRED);
  });

  it('Returns status 422 and an expected message for login length less than 3', async () => {
    const response = await signUp({
      ...generateSignUpCredentials(),
      login: 'te',
    });

    expect(response.status).toBe(422);
    expect(response.body.error.message).toBe(ERRORS.AUTH_LOGIN_WRONG_LENGTH);
  });

  it('Returns status 422 and an expected message for login length more than 15', async () => {
    const response = await signUp({
      ...generateSignUpCredentials(),
      login: 'test-test-test-test',
    });

    expect(response.status).toBe(422);
    expect(response.body.error.message).toBe(ERRORS.AUTH_LOGIN_WRONG_LENGTH);
  });

  it('Returns status 422 and an expected message for password length less than 6', async () => {
    const response = await signUp({
      ...generateSignUpCredentials(),
      password: '12345',
    });

    expect(response.status).toBe(422);
    expect(response.body.error.message).toBe(ERRORS.AUTH_PASSWORD_TOO_SHORT);
  });

  it('Returns status 422 and an expected message if password and confirm not equal', async () => {
    const response = await signUp({
      ...generateSignUpCredentials(),
      confirm: 'wrong-pass',
    });

    expect(response.status).toBe(422);
    expect(response.body.error.message).toBe(ERRORS.AUTH_PASSWORDS_NOT_EQUAL);
  });

  it('Returns status 422 and an expected message for email not valid', async () => {
    const response = await signUp({
      ...generateSignUpCredentials(),
      email: 'current-user@gmail',
    });

    expect(response.status).toBe(422);
    expect(response.body.error.message).toBe(ERRORS.AUTH_INVALID_EMAIL);
  });

  it('Creates a user document in the database with hashed password and salt', async () => {
    const credentials = generateSignUpCredentials();

    const response = await signUp(credentials);

    const user = await UserModel.findOne({ _id: response.body._id }).lean();

    const hash = crypto
      .pbkdf2Sync(
        credentials.password,
        user!.salt,
        CURRENT_HASH_PARAMS.iterations,
        CURRENT_HASH_PARAMS.keyLength,
        CURRENT_HASH_PARAMS.digest,
      )
      .toString('hex');

    expect(user).toMatchObject({
      login: credentials.login,
      email: credentials.email,
      hash,
      salt: expect.any(String),
      hashParams: expect.objectContaining(CURRENT_HASH_PARAMS),
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((user as any).password).not.toBeDefined();
  });

  it('Stores the last login date of the newly created user', async () => {
    const before = Date.now();

    const response = await signUp(generateSignUpCredentials());

    const user = await UserModel.findOne({ _id: response.body._id }).lean();

    expect(user!.lastLoginAt).toBeInstanceOf(Date);
    expect(user!.lastLoginAt!.getTime()).toBeGreaterThanOrEqual(before);
    expect(user!.lastLoginAt!.getTime()).toBeLessThanOrEqual(Date.now());
  });

  it('Returns status 409 and an expected message if user already exists', async () => {
    await UserModel.syncIndexes();

    const credentials = generateSignUpCredentials();

    await signUp(credentials);

    const response = await signUp(credentials);

    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe(ERRORS.AUTH_EMAIL_ALREADY_EXISTS);
    expect(response.body.error.details).toEqual([
      { path: 'email', message: ERRORS.AUTH_EMAIL_ALREADY_EXISTS },
    ]);
  });

  it('Returns status 409 naming the login field if only the login is taken', async () => {
    await UserModel.syncIndexes();

    const credentials = generateSignUpCredentials();

    await signUp(credentials);

    const response = await signUp({
      ...credentials,
      email: 'another-user@test.com',
    });

    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe(ERRORS.AUTH_LOGIN_ALREADY_EXISTS);
    expect(response.body.error.details).toEqual([
      { path: 'login', message: ERRORS.AUTH_LOGIN_ALREADY_EXISTS },
    ]);
  });

  it('Returns status 200 and isAuth=true with the user data after successful sign up', async () => {
    const credentials = generateSignUpCredentials();

    const response = await signUp(credentials);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      isAuth: true,
      _id: expect.any(String),
      login: credentials.login,
      avatar: '',
      email: credentials.email,
      tagsFollowed: [],
      tagsIgnored: [],
      followersAmount: 0,
      rating: 0,
      autoplayVideos: true,
    });
  });

  it('Regenerates the session and sets the custom session cookie', async () => {
    const { csrfCookie, csrfToken } = await csrfRequest(global.app);

    const response = await request(global.app)
      .post('/api/auth/signup')
      .set('Cookie', csrfCookie)
      .set('X-CSRF-Token', csrfToken)
      .send(generateSignUpCredentials());

    const sessionCookie = findSessionCookie(response.headers['set-cookie']);

    expect(sessionCookie).toBeDefined();
    expect(sessionCookie).toContain(`${SESSION_COOKIE_NAME}=`);
    expect(getCookieValue(sessionCookie!)).not.toBe(getCookieValue(csrfCookie));
  });
});
