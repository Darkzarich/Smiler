import type { Request } from 'express';
import { UserModel } from '@models/User';

export async function getIgnoredTags(
  req: Pick<Request, 'session'>,
): Promise<string[]> {
  const { userId } = req.session;

  if (!userId) {
    return [];
  }

  const user = await UserModel.findById(userId).select('tagsIgnored').lean();

  return user?.tagsIgnored ?? [];
}
