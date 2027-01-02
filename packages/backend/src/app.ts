import { join } from 'path';
import type { Server } from 'node:http';
import express from 'express';
import helmet from 'helmet';
import Config from '@config/index';
import { connectDB } from '@libs/db';
import { logger } from '@libs/logger';
import { getRedisClient } from '@libs/redis';
import morganMiddleware from '@middlewares/morgan';
import corsMiddleware from '@middlewares/cors';
import { errorHandler } from '@middlewares/error-handler';
import sessionMiddleware from '@middlewares/session';
import router from '@routes/index';
import { requestIdMiddleware } from '@middlewares/request-id';
import { BASE_UPLOAD_FOLDER } from '@constants/index';

export async function startApp() {
  logger.info('app_starting');

  let server: Server | undefined;

  await connectDB();

  // The rate limiter loads its scripts into Redis as soon as it is imported, so
  // a Redis that is unreachable has to stop the boot here: left to the first
  // request, the limiter would fail open for the life of the worker.
  const redis = Config.IS_JEST ? undefined : await getRedisClient();

  const app = express();

  // Add basic security headers
  app.use(
    helmet({
      crossOriginResourcePolicy: {
        policy: 'same-site',
      },
    }),
  );

  // Add unique request id
  app.use(requestIdMiddleware());

  app.use(corsMiddleware);

  // Parse JSON and URL-encoded data
  app.use(express.urlencoded({ extended: false }));
  app.use(express.json({}));

  app.set('trust proxy', Config.TRUST_PROXY);

  app.use(sessionMiddleware(redis));

  // Add logger for requests
  app.use(morganMiddleware);

  app.use(router);

  // TODO: make it conditional, make static only for dev
  // Set files folder
  app.use(
    BASE_UPLOAD_FOLDER,
    express.static(join(process.cwd(), BASE_UPLOAD_FOLDER), {
      dotfiles: 'deny',
      index: false,
      setHeaders(res) {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'");
        res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      },
    }),
  );

  app.use(errorHandler);

  if (!Config.IS_JEST) {
    server = app.listen(Config.PORT, () => {
      logger.info('app_listening', { port: Config.PORT });
    });
  }

  logger.info('app_started', {
    mode: Config.IS_PRODUCTION ? 'production' : 'development',
    logLevel: Config.LOG_LEVEL,
  });

  return { app, server };
}
