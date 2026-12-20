import request from 'supertest';
import { UserModel } from '@models/User';
import { generateRandomUser } from '@test-data-generators';
import { signUpRequest } from '@test-utils/request-auth';
import { ERRORS } from '@errors';

describe('DELETE /users/:id/follow', () => {
  it('Should return status 401 and an expected message if user is not signed in', async () => {
    const response = await request(global.app).delete('/api/users/1234/follow');

    expect(response.body.error.message).toBe(ERRORS.UNAUTHORIZED);
    expect(response.status).toBe(401);
  });

  it('Should return status 404 and an expected message when user is not found', async () => {
    const { sessionCookie, csrfToken } = await signUpRequest(global.app);

    const otherUser = await UserModel.create(generateRandomUser());

    await UserModel.deleteOne({ _id: otherUser._id });

    const response = await request(global.app)
      .delete(`/api/users/${otherUser.id}/follow`)
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    expect(response.body.error.message).toBe(ERRORS.USER_NOT_FOUND);
    expect(response.status).toBe(404);
  });

  it('Should return status 403 and an expected message when user tries to unfollow their own', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const response = await request(global.app)
      .delete(`/api/users/${currentUser._id}/follow`)
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    expect(response.status).toBe(403);
    expect(response.body.error.message).toBe(ERRORS.USER_CANT_UNFOLLOW_OWN);
  });

  it('Should return status 403 and an expected message when user tries to unfollow a user that they have not yet followed', async () => {
    const { sessionCookie, csrfToken } = await signUpRequest(global.app);

    const otherUser = await UserModel.create(generateRandomUser());

    const response = await request(global.app)
      .delete(`/api/users/${otherUser.id}/follow`)
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    expect(response.status).toBe(403);
    expect(response.body.error.message).toBe(
      ERRORS.USER_CANT_UNFOLLOW_NOT_FOLLOWED,
    );
  });

  it('Should return status 403 and an expected message when user tries to unfollow their own with an uppercase id', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const response = await request(global.app)
      .delete(`/api/users/${currentUser._id.toUpperCase()}/follow`)
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    expect(response.status).toBe(403);
    expect(response.body.error.message).toBe(ERRORS.USER_CANT_UNFOLLOW_OWN);
  });

  it('Should remove unfollowed user from usersFollowed field of the current user in the database', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const otherUser = await UserModel.create(generateRandomUser());

    await UserModel.findByIdAndUpdate(currentUser._id, {
      $push: { usersFollowed: otherUser.id },
    });

    const response = await request(global.app)
      .delete(`/api/users/${otherUser.id}/follow`)
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    const updatedUser = await UserModel.findOne(
      { _id: currentUser._id },
      { usersFollowed: 1 },
    ).lean();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
    expect(updatedUser!.usersFollowed).toHaveLength(0);
  });

  it('Should accept an uppercase id when unfollowing a followed user', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const otherUser = await UserModel.create(generateRandomUser());

    await request(global.app)
      .put(`/api/users/${otherUser.id}/follow`)
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    const response = await request(global.app)
      .delete(`/api/users/${otherUser.id.toUpperCase()}/follow`)
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    const updatedUser = await UserModel.findOne(
      { _id: currentUser._id },
      { usersFollowed: 1 },
    ).lean();
    const updatedOtherUser = await UserModel.findOne(
      { _id: otherUser._id },
      { followersAmount: 1 },
    ).lean();

    expect(response.status).toBe(200);
    expect(updatedUser!.usersFollowed).toHaveLength(0);
    expect(updatedOtherUser!.followersAmount).toBe(otherUser.followersAmount);
  });

  it('Should reject a repeated unfollow that differs only in id case and not decrement followers again', async () => {
    const { sessionCookie, csrfToken } = await signUpRequest(global.app);

    const otherUser = await UserModel.create(generateRandomUser());

    await request(global.app)
      .put(`/api/users/${otherUser.id}/follow`)
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);
    await request(global.app)
      .delete(`/api/users/${otherUser.id.toUpperCase()}/follow`)
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    const response = await request(global.app)
      .delete(`/api/users/${otherUser.id}/follow`)
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    const updatedOtherUser = await UserModel.findOne(
      { _id: otherUser._id },
      { followersAmount: 1 },
    ).lean();

    expect(response.status).toBe(403);
    expect(response.body.error.message).toBe(
      ERRORS.USER_CANT_UNFOLLOW_NOT_FOLLOWED,
    );
    expect(updatedOtherUser!.followersAmount).toBe(otherUser.followersAmount);
  });

  it('Should record one unfollow and decrement followers once when requests race', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const otherUser = await UserModel.create(generateRandomUser());

    await request(global.app)
      .put(`/api/users/${otherUser.id}/follow`)
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    const url = `/api/users/${otherUser.id}/follow`;

    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(global.app)
          .delete(url)
          .set('Cookie', sessionCookie)
          .set('X-CSRF-Token', csrfToken),
      ),
    );

    const updatedUser = await UserModel.findOne(
      { _id: currentUser._id },
      { usersFollowed: 1 },
    ).lean();
    const updatedOtherUser = await UserModel.findOne(
      { _id: otherUser._id },
      { followersAmount: 1 },
    ).lean();

    expect(responses.map((response) => response.status).sort()).toEqual([
      200, 403, 403, 403, 403,
    ]);
    expect(
      responses
        .filter((response) => response.status === 403)
        .every(
          (response) =>
            response.body.error.message ===
            ERRORS.USER_CANT_UNFOLLOW_NOT_FOLLOWED,
        ),
    ).toBe(true);
    expect(updatedUser!.usersFollowed).toHaveLength(0);
    expect(updatedOtherUser!.followersAmount).toBe(otherUser.followersAmount);
  });

  it("Should decrease user's followersAmount after being unfollowed", async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const otherUser = await UserModel.create(generateRandomUser());

    await UserModel.findByIdAndUpdate(currentUser._id, {
      $push: { usersFollowed: otherUser.id },
    });

    await request(global.app)
      .delete(`/api/users/${otherUser.id}/follow`)
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    const updatedOtherUser = await UserModel.findOne(
      { _id: otherUser.id },
      { followersAmount: 1 },
    ).lean();

    expect(updatedOtherUser!.followersAmount).toBe(
      otherUser.followersAmount - 1,
    );
  });
});
