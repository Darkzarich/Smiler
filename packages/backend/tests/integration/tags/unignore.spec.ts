import request from 'supertest';
import { POST_MAX_TAG_LEN } from '@constants/index';
import { UserModel } from '@models/User';
import { signUpRequest } from '@test-utils/request-auth';
import { ERRORS } from '@errors';

describe('DELETE /tags/:tag/ignore', () => {
  const tag = 'test-tag';

  it('Should return status 401 and an expected message if user is not signed in', async () => {
    const response = await request(global.app).delete(
      `/api/tags/${tag}/ignore`,
    );

    expect(response.body.error.message).toBe(ERRORS.UNAUTHORIZED);
    expect(response.status).toBe(401);
  });

  it('Should return status 422 and an expected message for a too long tag', async () => {
    const { sessionCookie, csrfToken } = await signUpRequest(global.app);

    const response = await request(global.app)
      .delete(`/api/tags/${'a'.repeat(POST_MAX_TAG_LEN + 1)}/ignore`)
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    expect(response.body.error.message).toBe(ERRORS.POST_TAG_MAX_LEN_EXCEEDED);
    expect(response.status).toBe(422);
  });

  it('Should return status 200 and an expected message for a valid tag', async () => {
    const { sessionCookie, csrfToken } = await signUpRequest(global.app);

    const response = await request(global.app)
      .delete(`/api/tags/${tag}/ignore`)
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
  });

  it('Should remove the tag from the user ignored tags idempotently', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    await UserModel.findByIdAndUpdate(currentUser._id, {
      $push: { tagsIgnored: tag },
    });

    await Promise.all(
      [0, 1].map(() =>
        request(global.app)
          .delete(`/api/tags/${tag}/ignore`)
          .set('Cookie', sessionCookie)
          .set('X-CSRF-Token', csrfToken),
      ),
    );

    const user = await UserModel.findById(currentUser._id);

    expect(user!.toJSON().tagsIgnored).toEqual([]);
  });
});
