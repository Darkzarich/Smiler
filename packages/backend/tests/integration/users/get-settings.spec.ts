import request from 'supertest';
import { UserModel } from '@models/User';
import { signUpRequest } from '@test-utils/request-auth';
import { ERRORS } from '@errors';

describe('GET /users/me/settings', () => {
  it('Should return status 401 and an expected message if user is not signed in', async () => {
    const response = await request(global.app).get(`/api/users/me/settings`);

    expect(response.body.error.message).toBe(ERRORS.UNAUTHORIZED);
    expect(response.status).toBe(401);
  });

  it('Should return status 404 and en expected message for not found user', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    await UserModel.deleteOne({ _id: currentUser._id });

    const response = await request(global.app)
      .get('/api/users/me/settings')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    expect(response.body.error.message).toBe(ERRORS.USER_NOT_FOUND);
    expect(response.status).toBe(404);
  });

  it('Returns status 200 and current user settings', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    await UserModel.findByIdAndUpdate(currentUser._id, {
      $push: {
        tagsFollowed: 'test-tag',
        tagsIgnored: 'ignored-tag',
        usersFollowed: currentUser._id,
      },
      $set: { bio: 'test-bio', avatar: 'test-avatar' },
    });

    const response = await request(global.app)
      .get('/api/users/me/settings')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      tags: ['test-tag'],
      tagsIgnored: ['ignored-tag'],
      authors: [
        {
          _id: currentUser._id,
          login: currentUser.login,
          avatar: 'test-avatar',
        },
      ],
      bio: 'test-bio',
      avatar: 'test-avatar',
      autoplayVideos: true,
    });
  });
});
