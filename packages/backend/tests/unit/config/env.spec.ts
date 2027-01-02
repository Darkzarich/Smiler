import { EnvValidationError, parseEnv } from '@config/env';

const validEnv = {
  NODE_ENV: 'development',
  DB_URL: 'mongodb://localhost:27017/smiler?authSource=admin',
  SESSION_SECRET: 'no-secret',
} satisfies NodeJS.ProcessEnv;

describe('env validation', () => {
  it('fills every optional variable with a default', () => {
    const config = parseEnv(validEnv);

    expect(config).toMatchObject({
      PORT: 3000,
      IS_PRODUCTION: false,
      IS_JEST: false,
      ENABLE_DOCS: false,
      LOG_LEVEL: 'debug',
      LOG_FORMAT: 'pretty',
      REDIS_URL: 'redis://localhost:6379',
      RATE_LIMIT_ENABLED: true,
      RATE_LIMIT_API_MAX: 100,
    });
  });

  it.each([undefined, '', '  '])(
    'uses production defaults when NODE_ENV is %p',
    (NODE_ENV) => {
      expect(() => parseEnv({ ...validEnv, NODE_ENV })).toThrow(
        /SESSION_SECRET/,
      );

      expect(
        parseEnv({
          ...validEnv,
          NODE_ENV,
          SESSION_SECRET: 'a-real-secret',
        }),
      ).toMatchObject({
        NODE_ENV: 'production',
        IS_PRODUCTION: true,
        LOG_LEVEL: 'info',
        LOG_FORMAT: 'json',
        FRONT_ORIGIN_LOCAL: undefined,
      });
    },
  );

  it('allows Swagger docs only with an explicit development opt-in', () => {
    const docsEnv = {
      ...validEnv,
      ENABLE_DOCS: 'true',
      SESSION_SECRET: 'a-real-secret',
    };

    expect(parseEnv(docsEnv)).toHaveProperty('ENABLE_DOCS', true);
    expect(parseEnv({ ...docsEnv, NODE_ENV: 'production' })).toHaveProperty(
      'ENABLE_DOCS',
      false,
    );
    expect(parseEnv({ ...docsEnv, NODE_ENV: 'test' })).toHaveProperty(
      'ENABLE_DOCS',
      false,
    );
    expect(() => parseEnv({ ...docsEnv, ENABLE_DOCS: 'yes' })).toThrow(
      /ENABLE_DOCS/,
    );
  });

  it('uses the local frontend port as an implicit origin only in development', () => {
    const portEnv = {
      ...validEnv,
      FRONTEND_PORT: '8081',
      SESSION_SECRET: 'a-real-secret',
    };

    expect(parseEnv(portEnv).FRONT_ORIGIN_LOCAL).toBe('http://localhost:8081');
    expect(
      parseEnv({ ...portEnv, NODE_ENV: 'production' }).FRONT_ORIGIN_LOCAL,
    ).toBeUndefined();
    expect(
      parseEnv({ ...portEnv, NODE_ENV: 'test' }).FRONT_ORIGIN_LOCAL,
    ).toBeUndefined();
  });

  it('treats a key with an empty value as unset', () => {
    const config = parseEnv({
      ...validEnv,
      FRONT_ORIGIN_REMOTE: '',
      RATE_LIMIT_API_MAX: '  ',
    });

    expect(config.FRONT_ORIGIN_REMOTE).toBeUndefined();
    expect(config.RATE_LIMIT_API_MAX).toBe(100);
  });

  it('coerces numeric variables and rejects ones that are not numbers', () => {
    expect(parseEnv({ ...validEnv, BACKEND_PORT: '4000' }).PORT).toBe(4000);

    expect(() => parseEnv({ ...validEnv, RATE_LIMIT_API_MAX: 'lots' })).toThrow(
      /RATE_LIMIT_API_MAX/,
    );
  });

  it('rejects a boolean flag that is neither true nor false', () => {
    expect(
      parseEnv({ ...validEnv, RATE_LIMIT_ENABLED: 'false' }),
    ).toHaveProperty('RATE_LIMIT_ENABLED', false);

    expect(() => parseEnv({ ...validEnv, RATE_LIMIT_ENABLED: 'no' })).toThrow(
      /RATE_LIMIT_ENABLED/,
    );
  });

  it('does not trust proxy headers unless configured', () => {
    expect(parseEnv(validEnv).TRUST_PROXY).toBe(false);
    expect(
      parseEnv({
        ...validEnv,
        NODE_ENV: 'production',
        SESSION_SECRET: 'a-real-secret',
      }).TRUST_PROXY,
    ).toBe(false);
    expect(parseEnv({ ...validEnv, TRUST_PROXY: 'false' }).TRUST_PROXY).toBe(
      false,
    );
  });

  it('accepts a positive hop count for proxy trust', () => {
    expect(parseEnv({ ...validEnv, TRUST_PROXY: '1' }).TRUST_PROXY).toBe(1);
    expect(parseEnv({ ...validEnv, TRUST_PROXY: '2' }).TRUST_PROXY).toBe(2);

    expect(() => parseEnv({ ...validEnv, TRUST_PROXY: '0' })).toThrow(
      /TRUST_PROXY/,
    );
    expect(() => parseEnv({ ...validEnv, TRUST_PROXY: '-1' })).toThrow(
      /TRUST_PROXY/,
    );
  });

  it('accepts a list of proxy IP addresses and CIDR blocks', () => {
    expect(
      parseEnv({
        ...validEnv,
        TRUST_PROXY: ' 127.0.0.1 , 10.0.0.0/8 , 2001:db8::/32 ',
      }).TRUST_PROXY,
    ).toBe('127.0.0.1,10.0.0.0/8,2001:db8::/32');
  });

  it.each([
    'true',
    'all',
    '1.5',
    '10.0.0.0/33',
    '2001:db8::/129',
    '10.0.0.0/0',
    'not-an-ip',
    '10.0.0.0/8,',
  ])('rejects an invalid TRUST_PROXY value: %s', (value) => {
    expect(() => parseEnv({ ...validEnv, TRUST_PROXY: value })).toThrow(
      /TRUST_PROXY/,
    );
  });

  it('strips a trailing slash from an origin so it matches the Origin header', () => {
    const config = parseEnv({
      ...validEnv,
      FRONT_ORIGIN_LOCAL: 'http://localhost:8080/',
    });

    expect(config.FRONT_ORIGIN_LOCAL).toBe('http://localhost:8080');
  });

  it('rejects an origin that is not a URL', () => {
    expect(() =>
      parseEnv({ ...validEnv, FRONT_ORIGIN_REMOTE: 'domain.example.com' }),
    ).toThrow(/FRONT_ORIGIN_REMOTE/);
  });

  it('rejects a Redis url that is not one', () => {
    expect(() =>
      parseEnv({ ...validEnv, REDIS_URL: 'localhost:6379' }),
    ).toThrow(/REDIS_URL/);
  });

  it('builds a connection string from the database name when DB_URL is unset', () => {
    const config = parseEnv({
      NODE_ENV: 'development',
      DB_PORT: '27019',
      MONGO_INITDB_DATABASE: 'smiler',
    });

    expect(config.DB_URL).toBe(
      'mongodb://localhost:27019/smiler?authSource=admin',
    );
  });

  it('rejects an environment with nothing to connect to the database with', () => {
    expect(() => parseEnv({ NODE_ENV: 'development' })).toThrow(/DB_URL/);
  });

  it('rejects the placeholder session secret in production', () => {
    expect(() => parseEnv({ ...validEnv, NODE_ENV: 'production' })).toThrow(
      /SESSION_SECRET/,
    );

    expect(
      parseEnv({
        ...validEnv,
        NODE_ENV: 'production',
        SESSION_SECRET: 'a-real-secret',
      }).IS_PRODUCTION,
    ).toBe(true);
  });

  it('reports every problem at once', () => {
    let message = '';

    try {
      parseEnv({ NODE_ENV: 'staging', RATE_LIMIT_VOTE_MAX: '-1' });
    } catch (error) {
      expect(error).toBeInstanceOf(EnvValidationError);
      message = (error as Error).message;
    }

    expect(message).toContain('NODE_ENV');
    expect(message).toContain('RATE_LIMIT_VOTE_MAX');
    expect(message).toContain('DB_URL');
  });
});
