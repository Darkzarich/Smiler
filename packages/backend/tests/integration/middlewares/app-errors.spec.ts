import { MemoryStore } from 'express-session';
import request from 'supertest';
import Config from '@config/index';
import { ERRORS } from '@errors';
import { csrfRequest } from '@test-utils/request-auth';

describe('Application-level errors', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('Returns a JSON 400 for malformed JSON', async () => {
    await request(global.app)
      .post('/api/auth/signin')
      .type('json')
      .send('{"password": invalid}')
      .expect(400)
      .expect({
        error: { code: 'BadRequest', message: ERRORS.INVALID_REQUEST_DATA },
      });
  });

  it('Returns a JSON 413 when the JSON body exceeds the parser limit', async () => {
    await request(global.app)
      .post('/api/auth/signin')
      .send({ password: 'a'.repeat(101 * 1024) })
      .expect(413)
      .expect({
        error: {
          code: 'ContentTooLarge',
          message: 'The request body is too large',
        },
      });
  });

  it('Returns a JSON 413 when the form exceeds the parameter limit', async () => {
    await request(global.app)
      .post('/api/auth/signin')
      .type('form')
      .send(Array(1001).fill('field=value').join('&'))
      .expect(413)
      .expect({
        error: {
          code: 'ContentTooLarge',
          message: 'The request body is too large',
        },
      });
  });

  it('Returns a JSON 415 with a generic message for unsupported encodings', async () => {
    await request(global.app)
      .post('/api/auth/signin')
      .type('json')
      .set('Content-Encoding', 'unsupported')
      .send('{}')
      .expect(415)
      .expect({
        error: { code: 'RequestError', message: 'Unsupported Media Type' },
      });
  });

  it('Returns a JSON 403 when CORS rejects an origin in production', async () => {
    jest.replaceProperty(Config, 'IS_PRODUCTION', true);

    await request(global.app)
      .get('/api/auth/current')
      .set('Origin', 'https://other.example')
      .set('X-Request-Id', 'cors-rejection')
      .expect(403)
      .expect('X-Request-Id', 'cors-rejection')
      .expect({
        error: { code: 'Forbidden', message: 'Not allowed by CORS' },
      });
  });

  it('Returns a generic JSON 500 when reading a session fails', async () => {
    const { csrfCookie } = await csrfRequest(global.app);
    jest
      .spyOn(MemoryStore.prototype, 'get')
      .mockImplementation((_id, callback) => {
        callback(new Error('Session store unavailable'));
      });

    await request(global.app)
      .get('/api/auth/current')
      .set('Cookie', csrfCookie)
      .expect(500)
      .expect({
        error: {
          code: 'InternalServerError',
          message:
            'Something went wrong on the server. Please try again later.',
        },
      });
  });
});
