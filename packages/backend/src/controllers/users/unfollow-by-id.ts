import type { Request } from 'express';
import { Types } from 'mongoose';
import { UserModel } from '@models/User';
import { ForbiddenError, NotFoundError, ERRORS } from '@errors';
import { sendSuccess } from '@utils/response-utils';
import type { ApiResponse } from '@libs/api-router';
import type { okResponseSchema } from '@validators/common';
import type { UserIdParams } from '@validators/users';

export async function unfollowById(
  req: Request<UserIdParams>,
  res: ApiResponse<typeof okResponseSchema>,
) {
  const { id } = req.params;
  const { userId } = req.session;
  const targetId = new Types.ObjectId(id);

  if (targetId.equals(userId)) {
    throw new ForbiddenError(ERRORS.USER_CANT_UNFOLLOW_OWN);
  }

  const [userUnfollowing, userUnfollowed] = await Promise.all([
    UserModel.findById(userId).select('usersFollowed').lean(),
    UserModel.findById(targetId).lean(),
  ]);

  if (!userUnfollowed || !userUnfollowing) {
    throw new NotFoundError(ERRORS.USER_NOT_FOUND);
  }

  if (
    !userUnfollowing.usersFollowed.some(
      (el) => el.toString() === targetId.toString(),
    )
  ) {
    throw new ForbiddenError(ERRORS.USER_CANT_UNFOLLOW_NOT_FOLLOWED);
  }

  const { modifiedCount } = await UserModel.updateOne(
    { _id: userId, usersFollowed: targetId },
    {
      $pull: {
        usersFollowed: targetId,
      },
    },
  );

  if (modifiedCount === 0) {
    throw new ForbiddenError(ERRORS.USER_CANT_UNFOLLOW_NOT_FOLLOWED);
  }

  await UserModel.updateOne(
    { _id: targetId },
    {
      $inc: {
        followersAmount: -1,
      },
    },
  );

  sendSuccess(res);
}
