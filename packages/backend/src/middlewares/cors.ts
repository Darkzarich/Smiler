import cors from 'cors';
import { ForbiddenError } from '@errors';
import { logger } from '@libs/logger';
import Config from '@config/index';
import { isAllowedOrigin } from '@utils/allowed-origins';

export default cors({
  credentials: true,
  origin(origin, callback) {
    if (
      origin === undefined ||
      isAllowedOrigin(origin) ||
      !Config.IS_PRODUCTION
    ) {
      callback(null, true);
    } else {
      logger.warn('cors_origin_rejected', { origin });
      callback(new ForbiddenError('Not allowed by CORS'));
    }
  },
});
