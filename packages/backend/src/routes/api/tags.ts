import { follow, ignore, unfollow, unignore } from '@controllers/tags';
import { createApiRouter } from '@libs/api-router';
import { apiRateLimiter } from '@middlewares/rate-limiter';
import { okResponseSchema } from '@validators/common';
import { tagParamsSchema } from '@validators/tags';

const api = createApiRouter({
  prefix: '/tags',
  tag: 'Tags',
  tagDescription: 'Following feed tags and ignoring unwanted posts',
});

api.put({
  path: '/:tag/follow',
  summary: 'Follow a tag',
  description: 'Posts carrying the tag start appearing in `GET /posts/feed`.',
  auth: true,
  rateLimiter: apiRateLimiter,
  request: { params: tagParamsSchema },
  responses: {
    200: { description: 'The tag is now followed', schema: okResponseSchema },
  },
  handler: follow,
});

api.delete({
  path: '/:tag/follow',
  summary: 'Unfollow a tag',
  auth: true,
  rateLimiter: apiRateLimiter,
  request: { params: tagParamsSchema },
  responses: {
    200: {
      description: 'The tag is no longer followed',
      schema: okResponseSchema,
    },
  },
  handler: unfollow,
});

api.put({
  path: '/:tag/ignore',
  summary: 'Ignore a tag',
  description: 'Posts carrying the tag are hidden from every post page.',
  auth: true,
  rateLimiter: apiRateLimiter,
  request: { params: tagParamsSchema },
  responses: {
    200: { description: 'The tag is now ignored', schema: okResponseSchema },
  },
  handler: ignore,
});

api.delete({
  path: '/:tag/ignore',
  summary: 'Unignore a tag',
  auth: true,
  rateLimiter: apiRateLimiter,
  request: { params: tagParamsSchema },
  responses: {
    200: {
      description: 'The tag is no longer ignored',
      schema: okResponseSchema,
    },
  },
  handler: unignore,
});

export default api.router;
