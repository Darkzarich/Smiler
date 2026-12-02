import request from 'supertest';
import { PostModel } from '@models/Post';
import { UserModel } from '@models/User';
import { signUpRequest } from '@test-utils/request-auth';
import { generateRandomPost, generateRandomUser } from '@test-data-generators';

const listRequests: [string, (authorLogin: string) => string][] = [
  ['all posts', () => '/api/posts/categories/all'],
  ['today', () => '/api/posts/categories/today'],
  ['blowing', () => '/api/posts/categories/blowing'],
  ['recent', () => '/api/posts/categories/recent'],
  ['top this week', () => '/api/posts/categories/top-this-week'],
  ['the personal feed', () => '/api/posts/feed'],
  [
    'an author profile',
    (authorLogin) => `/api/posts?author=${encodeURIComponent(authorLogin)}`,
  ],
];

async function createPosts(tagsIgnored = ['ignored']) {
  const auth = await signUpRequest(global.app);
  const author = await UserModel.create(generateRandomUser());
  const common = {
    author: author._id,
    rating: 50,
    createdAt: new Date(),
  };

  const [ignoredPost, visiblePost] = await PostModel.insertMany([
    generateRandomPost({ ...common, tags: ['ignored', 'kept'] }),
    generateRandomPost({ ...common, tags: ['kept'] }),
  ]);

  await UserModel.findByIdAndUpdate(auth.currentUser._id, {
    $set: {
      tagsIgnored,
      tagsFollowed: ['ignored', 'kept'],
      usersFollowed: [author._id],
    },
  });

  return { ...auth, author, ignoredPost, visiblePost };
}

describe('Ignored tags in post lists', () => {
  it.each(listRequests)(
    'Should hide posts with any ignored tag from %s',
    async (_name, toPath) => {
      const { sessionCookie, csrfToken, author, visiblePost } =
        await createPosts();

      const response = await request(global.app)
        .get(toPath(author.login))
        .set('Cookie', sessionCookie)
        .set('X-CSRF-Token', csrfToken);

      expect(response.status).toBe(200);
      expect(
        response.body.posts.map((post: { _id: string }) => post._id),
      ).toEqual([visiblePost._id.toString()]);
    },
  );

  it('Should preserve the searched tag filter while excluding ignored tags', async () => {
    const { sessionCookie, csrfToken, author, visiblePost } =
      await createPosts();

    await PostModel.create(
      generateRandomPost({
        author: author._id,
        rating: 50,
        createdAt: new Date(),
        tags: ['other'],
      }),
    );

    const response = await request(global.app)
      .get('/api/posts?tags[]=kept')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    expect(response.status).toBe(200);
    expect(
      response.body.posts.map((post: { _id: string }) => post._id),
    ).toEqual([visiblePost._id.toString()]);
  });

  it('Should apply ignored tags before pagination and lookahead', async () => {
    const { sessionCookie, csrfToken, author, ignoredPost, visiblePost } =
      await createPosts();

    await PostModel.findByIdAndUpdate(ignoredPost._id, { rating: 100 });
    await PostModel.create(
      generateRandomPost({
        author: author._id,
        rating: 90,
        createdAt: new Date(),
        tags: ['ignored'],
      }),
    );

    const response = await request(global.app)
      .get('/api/posts/categories/all?limit=1')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    expect(response.status).toBe(200);
    expect(
      response.body.posts.map((post: { _id: string }) => post._id),
    ).toEqual([visiblePost._id.toString()]);
    expect(response.body.hasNextPage).toBe(false);
  });

  it('Should not apply another user ignored tags to anonymous requests', async () => {
    const { ignoredPost, visiblePost } = await createPosts();

    const response = await request(global.app).get('/api/posts/categories/all');

    expect(response.status).toBe(200);
    expect(response.body.posts).toHaveLength(2);
    expect(
      response.body.posts.map((post: { _id: string }) => post._id),
    ).toEqual(
      expect.arrayContaining([
        ignoredPost._id.toString(),
        visiblePost._id.toString(),
      ]),
    );
  });

  it('Should leave lists unfiltered when the user has no ignored tags', async () => {
    const { sessionCookie, csrfToken, ignoredPost, visiblePost } =
      await createPosts([]);

    const response = await request(global.app)
      .get('/api/posts/categories/all')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken);

    expect(response.status).toBe(200);
    expect(response.body.posts).toHaveLength(2);
    expect(
      response.body.posts.map((post: { _id: string }) => post._id),
    ).toEqual(
      expect.arrayContaining([
        ignoredPost._id.toString(),
        visiblePost._id.toString(),
      ]),
    );
  });
});
