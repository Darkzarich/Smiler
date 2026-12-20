import request from 'supertest';
import { UserModel } from '@models/User';
import { ERRORS } from '@errors';
import { signUpRequest } from '@test-utils/request-auth';
import { generateRandomUser } from '@test-data-generators';

describe('PUT /users/:id/follow', () => {
  it('Should return status 401 and an expected message if user is not signed in', async () => {
    const response = await request(global.app).put('/api/users/1234/follow');

    expect(response.body.error.message).toBe(ERRORS.UNAUTHORIZED);
    expect(response.status).toBe(401);
  });

  it('Should return status 404 and an expected message when user is not found', async () => {
    const { sessionCookie, csrfToken } = await signUpRequest(global.app);

    const otherUser = await UserModel.create(generateRandomUser());

    await UserModel.deleteOne({ _id: otherUser._id });

    const response = await request(global.app)
      .put(`/api/users/6766ab495b84f675bbbbfdcd/follow`)
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    expect(response.body.error.message).toBe(ERRORS.USER_NOT_FOUND);
    expect(response.status).toBe(404);
  });

  it('Should return status 403 and an expected message when user tries to follow their own', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const response = await request(global.app)
      .put(`/api/users/${currentUser._id}/follow`)
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    expect(response.status).toBe(403);
    expect(response.body.error.message).toBe(ERRORS.USER_CANT_FOLLOW_OWN);
  });

  it('Should return status 403 and an expected message when user tries to follow a user that they have already followed', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const otherUser = await UserModel.create(generateRandomUser());

    await UserModel.findByIdAndUpdate(currentUser._id, {
      $push: { usersFollowed: otherUser.id },
    });

    const response = await request(global.app)
      .put(`/api/users/${otherUser.id}/follow`)
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    expect(response.status).toBe(403);
    expect(response.body.error.message).toBe(
      ERRORS.USER_CANT_FOLLOW_ALREADY_FOLLOWED,
    );
  });

  it('Should return status 403 and an expected message when user tries to follow their own with an uppercase id', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const response = await request(global.app)
      .put(`/api/users/${currentUser._id.toUpperCase()}/follow`)
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    const updatedUser = await UserModel.findById(currentUser._id)
      .select('usersFollowed followersAmount')
      .lean();

    expect(response.status).toBe(403);
    expect(response.body.error.message).toBe(ERRORS.USER_CANT_FOLLOW_OWN);
    expect(updatedUser!.usersFollowed).toHaveLength(0);
    expect(updatedUser!.followersAmount).toBe(currentUser.followersAmount);
  });

  it('Should add followed user to usersFollowed field of the current user in the database', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const otherUser = await UserModel.create(generateRandomUser());

    const response = await request(global.app)
      .put(`/api/users/${otherUser.id}/follow`)
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    const updatedUser = await UserModel.findOne(
      { _id: currentUser._id },
      { usersFollowed: 1 },
    ).lean();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
    expect(updatedUser!.usersFollowed.map((el) => el.toString())).toEqual([
      otherUser.id,
    ]);
  });

  it('Should accept an uppercase id and store the canonical followed user id', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const otherUser = await UserModel.create(generateRandomUser());

    const response = await request(global.app)
      .put(`/api/users/${otherUser.id.toUpperCase()}/follow`)
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    const updatedUser = await UserModel.findOne(
      { _id: currentUser._id },
      { usersFollowed: 1 },
    ).lean();

    expect(response.status).toBe(200);
    expect(updatedUser!.usersFollowed.map((el) => el.toString())).toEqual([
      otherUser.id,
    ]);
  });

  it('Should reject a second follow that differs only in id case and not inflate followers', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const otherUser = await UserModel.create(generateRandomUser());

    await request(global.app)
      .put(`/api/users/${otherUser.id}/follow`)
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    const response = await request(global.app)
      .put(`/api/users/${otherUser.id.toUpperCase()}/follow`)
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

    expect(response.status).toBe(403);
    expect(response.body.error.message).toBe(
      ERRORS.USER_CANT_FOLLOW_ALREADY_FOLLOWED,
    );
    expect(updatedUser!.usersFollowed).toHaveLength(1);
    expect(updatedOtherUser!.followersAmount).toBe(
      otherUser.followersAmount + 1,
    );
  });

  it('Should record one follow and increment followers once when requests race', async () => {
    const { sessionCookie, csrfToken, currentUser } = await signUpRequest(
      global.app,
    );

    const otherUser = await UserModel.create(generateRandomUser());
    const url = `/api/users/${otherUser.id}/follow`;

    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(global.app)
          .put(url)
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
            ERRORS.USER_CANT_FOLLOW_ALREADY_FOLLOWED,
        ),
    ).toBe(true);
    expect(updatedUser!.usersFollowed).toHaveLength(1);
    expect(updatedOtherUser!.followersAmount).toBe(
      otherUser.followersAmount + 1,
    );
  });

  it("Should increase user's followersAmount after being followed", async () => {
    const { sessionCookie, csrfToken } = await signUpRequest(global.app);

    const otherUser = await UserModel.create(generateRandomUser());

    await request(global.app)
      .put(`/api/users/${otherUser.id}/follow`)
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    const updatedOtherUser = await UserModel.findOne(
      { _id: otherUser.id },
      { followersAmount: 1 },
    ).lean();

    expect(updatedOtherUser!.followersAmount).toBe(
      otherUser.followersAmount + 1,
    );
  });
});
