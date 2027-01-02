import Config from '@config/index';

export function isAllowedOrigin(origin: string) {
  return (
    origin === Config.FRONT_ORIGIN_LOCAL ||
    origin === Config.FRONT_ORIGIN_REMOTE ||
    (Config.NODE_ENV === 'development' &&
      origin === `http://localhost:${Config.PORT}`)
  );
}
