import express from 'express';
import mongoose from 'mongoose';
import { NotFoundError } from '@errors';
import { asyncControllerErrorHandler } from '@utils/async-controller-error-handler';
import Config from '@config/index';
import { errorHandler } from '@middlewares/error-handler';
import { captureRouteBaseUrl } from '@utils/route-template';
import usersRouter from '@routes/api/users';
import authRouter from '@routes/api/auth';
import postsRouter from '@routes/api/posts';
import commentsRouter from '@routes/api/comments';
import tagsRouter from '@routes/api/tags';

const router = express.Router();

// `captureRouteBaseUrl` goes first in each mount so that the route a request
// matched survives into the logs even when the request never reaches its
// controller — see the note on the helper.
router.use('/users', captureRouteBaseUrl(), usersRouter);
router.use('/auth', captureRouteBaseUrl(), authRouter);
router.use('/posts', captureRouteBaseUrl(), postsRouter);
router.use('/comments', captureRouteBaseUrl(), commentsRouter);
router.use('/tags', captureRouteBaseUrl(), tagsRouter);

// Special endpoints to test global error handling middleware in Jest environment
if (Config.IS_JEST) {
  router.get(
    '/error-endpoint',
    asyncControllerErrorHandler(() => {
      throw new Error('Some error');
    }),
  );

  router.get(
    '/cast-error-endpoint',
    asyncControllerErrorHandler(() => {
      throw new mongoose.Error.CastError('ObjectId', 'not-an-id', '_id');
    }),
  );

  router.get(
    '/duplicate-key-error-endpoint',
    asyncControllerErrorHandler(() => {
      throw Object.assign(
        new Error(
          'E11000 duplicate key error collection: smiler.users index: email_1 dup key: { email: "taken@example.com" }',
        ),
        { name: 'MongoServerError', code: 11000 },
      );
    }),
  );
}

router.all(/(.*)/, (_, __, next) => {
  next(new NotFoundError());
});

router.use(errorHandler);

export default router;
