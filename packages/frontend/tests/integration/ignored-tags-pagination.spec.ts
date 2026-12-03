import { expect } from '@playwright/test';
import test from './page-objects';
import createRandomAuth from '@factory/auth';
import createRandomPost from '@factory/post';

const ignoredTag = 'news';
const ignoredPost = createRandomPost({ tags: [ignoredTag] });
const lateIgnoredPost = createRandomPost({ tags: [ignoredTag] });
const lastVisiblePost = createRandomPost({ tags: ['tech'] });
const initialPage = [
  ignoredPost,
  ...Array.from({ length: 14 }, () => createRandomPost({ tags: ['tech'] })),
];
const refreshedPage = Array.from({ length: 15 }, () =>
  createRandomPost({ tags: ['tech'] }),
);

test.beforeEach(async ({ Api, page }) => {
  Api.routes.auth.getAuth.mock({
    body: createRandomAuth({ isAuth: true, tagsIgnored: [] }),
  });
  Api.routes.posts.getMyVotes.mock({ body: {} });
  Api.routes.tags.ignore.mock({ body: { ok: true } });
  await page.setViewportSize({ width: 800, height: 900 });
});

test('Pagination reconciliation: ignore restarts offset loading and drops a late next page', async ({
  Api,
  PostsPage,
  Post,
  CurrentUser,
  page,
}) => {
  const offsets: string[] = [];
  let isIgnored = false;
  let nextPageCalls = 0;
  let releaseLatePage = () => {};
  let markLatePageRequested = () => {};
  let markLatePageHandled = () => {};
  const latePageRequested = new Promise<void>((resolve) => {
    markLatePageRequested = resolve;
  });
  const latePageReleased = new Promise<void>((resolve) => {
    releaseLatePage = resolve;
  });
  const latePageHandled = new Promise<void>((resolve) => {
    markLatePageHandled = resolve;
  });

  await page.route(Api.routes.posts.getToday.getURLRegExp(), async (route) => {
    const offset =
      new URL(route.request().url()).searchParams.get('offset') ?? '0';
    offsets.push(offset);

    if (offset === '0') {
      await route.fulfill({
        json: {
          posts: isIgnored ? refreshedPage : initialPage,
          hasNextPage: true,
        },
      });

      return;
    }

    nextPageCalls = nextPageCalls + 1;

    if (nextPageCalls === 1) {
      markLatePageRequested();
      await latePageReleased;
      await route
        .fulfill({
          json: { posts: [lateIgnoredPost], hasNextPage: true },
        })
        .catch(() => {});
      markLatePageHandled();

      return;
    }

    await route.fulfill({
      json: { posts: [lastVisiblePost], hasNextPage: false },
    });
  });

  await PostsPage.goto(PostsPage.urls.today);
  await expect(CurrentUser.login).toBeVisible();
  await expect(Post.getTitleById(ignoredPost._id)).toBeVisible();

  await Post.scrollToListEnd();
  await latePageRequested;
  const firstPageRequests = offsets.filter((offset) => offset === '0').length;

  await Api.routes.tags.ignore.waitForRequest({
    preRequestAction: Post.ignoreTag.bind(Post, ignoredPost._id, ignoredTag),
  });
  isIgnored = true;

  try {
    await expect
      .poll(() => offsets.filter((offset) => offset === '0').length)
      .toBe(firstPageRequests + 1);
  } finally {
    releaseLatePage();
    await latePageHandled;
  }

  await expect(Post.getTitleById(lateIgnoredPost._id)).toBeHidden();
  await expect(Post.getTitleById(refreshedPage[0]._id)).toBeVisible();

  await Post.scrollToListEnd();
  await expect(Post.getTitleById(lastVisiblePost._id)).toBeVisible();
  await expect(Post.getTitleById(lateIgnoredPost._id)).toBeHidden();
});

test('Pagination reconciliation: ignore resets a cursor and supersedes its deferred request', async ({
  Api,
  PostsPage,
  Post,
  CurrentUser,
  page,
}) => {
  const cursors: string[] = [];
  let isIgnored = false;
  let releaseLatePage = () => {};
  let markLatePageRequested = () => {};
  let markLatePageHandled = () => {};
  const latePageRequested = new Promise<void>((resolve) => {
    markLatePageRequested = resolve;
  });
  const latePageReleased = new Promise<void>((resolve) => {
    releaseLatePage = resolve;
  });
  const latePageHandled = new Promise<void>((resolve) => {
    markLatePageHandled = resolve;
  });

  await page.route(Api.routes.posts.getRecent.getURLRegExp(), async (route) => {
    const cursor =
      new URL(route.request().url()).searchParams.get('cursor') ?? '';
    cursors.push(cursor);

    if (cursor === '') {
      await route.fulfill({
        json: {
          posts: isIgnored ? refreshedPage : initialPage,
          hasNextPage: true,
          nextCursor: isIgnored ? 'fresh' : 'stale',
        },
      });

      return;
    }

    if (cursor === 'stale') {
      markLatePageRequested();
      await latePageReleased;
      await route
        .fulfill({
          json: {
            posts: [lateIgnoredPost],
            hasNextPage: true,
            nextCursor: 'stale-next',
          },
        })
        .catch(() => {});
      markLatePageHandled();

      return;
    }

    await route.fulfill({
      json: {
        posts: cursor === 'fresh' ? [lastVisiblePost] : [],
        hasNextPage: false,
        nextCursor: null,
      },
    });
  });

  await PostsPage.goto(PostsPage.urls.new);
  await expect(CurrentUser.login).toBeVisible();
  await expect(Post.getTitleById(ignoredPost._id)).toBeVisible();

  await Post.scrollToListEnd();
  await latePageRequested;
  const firstPageRequests = cursors.filter((cursor) => cursor === '').length;

  await Api.routes.tags.ignore.waitForRequest({
    preRequestAction: Post.ignoreTag.bind(Post, ignoredPost._id, ignoredTag),
  });
  isIgnored = true;

  try {
    await expect
      .poll(() => cursors.filter((cursor) => cursor === '').length)
      .toBe(firstPageRequests + 1);
  } finally {
    releaseLatePage();
    await latePageHandled;
  }

  await expect(Post.getTitleById(lateIgnoredPost._id)).toBeHidden();
  await expect(Post.getTitleById(refreshedPage[0]._id)).toBeVisible();

  await Post.scrollToListEnd();
  await expect(Post.getTitleById(lastVisiblePost._id)).toBeVisible();
  await expect(Post.getTitleById(lateIgnoredPost._id)).toBeHidden();
  expect(cursors).toContain('fresh');
  expect(cursors).not.toContain('stale-next');
});
