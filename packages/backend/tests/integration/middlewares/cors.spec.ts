import request from 'supertest';
import Config from '@config/index';
import {
  BROWSER_ORIGIN,
  REMOTE_BROWSER_ORIGIN,
  withoutBrowserOrigin,
} from '@test-utils/browser-origin';

describe.each(['development', 'production', 'test'] as const)(
  'CORS in %s',
  (mode) => {
    beforeEach(() => {
      jest.replaceProperty(Config, 'NODE_ENV', mode);
      jest.replaceProperty(Config, 'IS_PRODUCTION', mode === 'production');
      jest.replaceProperty(Config, 'PORT', 3000);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it.each([BROWSER_ORIGIN, REMOTE_BROWSER_ORIGIN])(
      'Allows credentialed requests from %s',
      async (origin) => {
        await request(global.app)
          .get('/api/auth/current')
          .set('Origin', origin)
          .expect(200)
          .expect('Access-Control-Allow-Origin', origin)
          .expect('Access-Control-Allow-Credentials', 'true')
          .expect('Vary', /\bOrigin\b/);
      },
    );

    it('Allows a preflight from a configured origin', async () => {
      await request(global.app)
        .options('/api/auth/signin')
        .set('Origin', REMOTE_BROWSER_ORIGIN)
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'content-type,x-csrf-token')
        .expect(204)
        .expect('Access-Control-Allow-Origin', REMOTE_BROWSER_ORIGIN)
        .expect('Access-Control-Allow-Credentials', 'true')
        .expect('Access-Control-Allow-Headers', /\bx-csrf-token\b/);
    });

    it.each([
      'https://unlisted.example',
      `${REMOTE_BROWSER_ORIGIN}.example`,
      'null',
    ])(
      'Rejects a preflight from %s without granting CORS access',
      async (origin) => {
        const response = await request(global.app)
          .options('/api/auth/signin')
          .set('Origin', origin)
          .set('Access-Control-Request-Method', 'POST')
          .expect(403)
          .expect({
            error: { code: 'Forbidden', message: 'Not allowed by CORS' },
          });

        expect(response.headers).not.toHaveProperty(
          'access-control-allow-origin',
        );
        expect(response.headers).not.toHaveProperty(
          'access-control-allow-credentials',
        );
      },
    );

    it('Accepts requests without an Origin header', async () => {
      const response = await withoutBrowserOrigin(
        request(global.app).get('/api/auth/current'),
      ).expect(200);

      expect(response.headers).not.toHaveProperty(
        'access-control-allow-origin',
      );
    });

    it('Allows the backend localhost origin implicitly only in development', async () => {
      await request(global.app)
        .get('/api/auth/current')
        .set('Origin', `http://localhost:${Config.PORT}`)
        .expect(mode === 'development' ? 200 : 403);
    });
  },
);
