import { expect } from '@playwright/test';
import test from './page-objects';
import createRandomAuth from '@factory/auth';
import createRandomComment from '@factory/comment';
import createRandomPost from '@factory/post';
import createRandomProfile from '@factory/profile';

test.beforeEach(async ({ Api }) => {
  Api.routes.auth.getAuth.mock({
    body: createRandomAuth(),
  });
});

test('Shows Try again instead of an empty feed when the first page fails', async ({
  Api,
  PostsPage,
  Post,
  page,
}) => {
  const loadedPost = createRandomPost();
  const offsets: string[] = [];
  let shouldFail = true;

  await page.route(Api.routes.posts.getToday.getURLRegExp(), async (route) => {
    offsets.push(
      new URL(route.request().url()).searchParams.get('offset') ?? '',
    );

    if (shouldFail) {
      await route.fulfill({ status: 500, json: {} });

      return;
    }

    await route.fulfill({
      json: { posts: [loadedPost], hasNextPage: false },
    });
  });

  await PostsPage.goto(PostsPage.urls.today);

  await expect(Post.getPostsError()).toBeVisible();
  await expect(Post.getNoContentText()).toBeHidden();

  shouldFail = false;
  await Post.getPostsRetryButton().click();

  await expect(Post.getTitleById(loadedPost._id)).toBeVisible();
  await expect(Post.getPostsError()).toBeHidden();
  expect(offsets).toEqual(['0', '0']);
});

test('Stops infinite scroll after a failed page and retries the same offset', async ({
  Api,
  PostsPage,
  Post,
  page,
}) => {
  const firstPage = Array.from({ length: 15 }, () => createRandomPost());
  const secondPagePost = createRandomPost();
  const offsets: string[] = [];
  let failNextPage = true;

  await page.route(Api.routes.posts.getToday.getURLRegExp(), async (route) => {
    const offset =
      new URL(route.request().url()).searchParams.get('offset') ?? '';
    offsets.push(offset);

    if (offset === '0') {
      await route.fulfill({
        json: { posts: firstPage, hasNextPage: true },
      });

      return;
    }

    if (failNextPage) {
      await route.fulfill({ status: 500, json: {} });

      return;
    }

    await route.fulfill({
      json: { posts: [secondPagePost], hasNextPage: false },
    });
  });

  await PostsPage.goto(PostsPage.urls.today);
  await expect(Post.getListedPosts()).toHaveCount(15);

  await Post.scrollToListEnd();
  await expect(Post.getPostsError()).toBeVisible();
  await expect(Post.getListedPosts()).toHaveCount(15);
  await expect(Post.getNoContentText()).toBeHidden();

  // Give the old retry loop several 200ms intervals to fire again.
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        setTimeout(resolve, 600);
      }),
  );
  expect(offsets).toEqual(['0', '15']);

  failNextPage = false;
  await Post.getPostsRetryButton().click();

  await expect(Post.getTitleById(secondPagePost._id)).toBeVisible();
  await expect(Post.getPostsError()).toBeHidden();
  expect(offsets).toEqual(['0', '15', '15']);
});

test('Clears old search results while the next search loads and offers retry after it fails', async ({
  Api,
  SearchPage,
  Post,
  page,
}) => {
  const oldPost = createRandomPost();
  const newPost = createRandomPost();
  const moonOffsets: string[] = [];
  let releaseMoon = () => {};
  const moonReleased = new Promise<void>((resolve) => {
    releaseMoon = resolve;
  });
  let failMoon = true;

  await page.route(Api.routes.posts.getPosts.getURLRegExp(), async (route) => {
    const params = new URL(route.request().url()).searchParams;

    if (params.get('title') === 'moon') {
      moonOffsets.push(params.get('offset') ?? '');
      await moonReleased;

      if (failMoon) {
        await route.fulfill({ status: 500, json: {} });

        return;
      }

      await route.fulfill({
        json: { posts: [newPost], hasNextPage: false },
      });

      return;
    }

    await route.fulfill({
      json: { posts: [oldPost], hasNextPage: false },
    });
  });

  await SearchPage.goto('title=test');
  await expect(Post.getTitleById(oldPost._id)).toBeVisible();

  const moonRequest = page.waitForRequest((request) => {
    return (
      Api.routes.posts.getPosts.getURLRegExp().test(request.url()) &&
      new URL(request.url()).searchParams.get('title') === 'moon'
    );
  });

  await SearchPage.searchInput.fill('moon');
  await SearchPage.submitSearch();
  await moonRequest;

  await expect(Post.getTitleById(oldPost._id)).toBeHidden();

  releaseMoon();
  await expect(Post.getPostsError()).toBeVisible();
  await expect(Post.getNoContentText()).toBeHidden();
  await expect(Post.getTitleById(oldPost._id)).toBeHidden();

  failMoon = false;
  await Post.getPostsRetryButton().click();

  await expect(Post.getTitleById(newPost._id)).toBeVisible();
  await expect(Post.getPostsError()).toBeHidden();
  expect(moonOffsets).toEqual(['0', '0']);
});

test('Retries a failed search page at the same offset', async ({
  Api,
  SearchPage,
  Post,
  page,
}) => {
  const firstPage = Array.from({ length: 15 }, () => createRandomPost());
  const secondPagePost = createRandomPost();
  const offsets: string[] = [];
  let failNextPage = true;

  await page.route(Api.routes.posts.getPosts.getURLRegExp(), async (route) => {
    const offset =
      new URL(route.request().url()).searchParams.get('offset') ?? '';
    offsets.push(offset);

    if (offset === '0') {
      await route.fulfill({
        json: { posts: firstPage, hasNextPage: true },
      });

      return;
    }

    if (failNextPage) {
      await route.fulfill({ status: 500, json: {} });

      return;
    }

    await route.fulfill({
      json: { posts: [secondPagePost], hasNextPage: false },
    });
  });

  await SearchPage.goto('title=test');
  await expect(Post.getListedPosts()).toHaveCount(15);

  await Post.scrollToListEnd();
  await expect(Post.getPostsError()).toBeVisible();
  await expect(Post.getListedPosts()).toHaveCount(15);

  failNextPage = false;
  await Post.getPostsRetryButton().click();

  await expect(Post.getTitleById(secondPagePost._id)).toBeVisible();
  await expect(Post.getPostsError()).toBeHidden();
  expect(offsets).toEqual(['0', '15', '15']);
});

test('Shows Try again instead of an empty profile list when the author posts fail', async ({
  Api,
  ProfilePage,
  Post,
  page,
}) => {
  const author = createRandomProfile();
  const authorPost = createRandomPost({
    author: {
      _id: author._id,
      login: author.login,
      avatar: author.avatar,
    },
  });
  let shouldFail = true;

  await Api.routes.users.getUserProfile.mock({ body: author });
  await page.route(Api.routes.posts.getPosts.getURLRegExp(), async (route) => {
    if (shouldFail) {
      await route.fulfill({ status: 500, json: {} });

      return;
    }

    await route.fulfill({
      json: { posts: [authorPost], hasNextPage: false },
    });
  });

  await ProfilePage.goto(author.login);

  await expect(ProfilePage.login).toContainText(author.login);
  await expect(Post.getPostsError()).toBeVisible();
  await expect(Post.getNoContentText()).toBeHidden();

  shouldFail = false;
  await Post.getPostsRetryButton().click();

  await expect(Post.getTitleById(authorPost._id)).toBeVisible();
  await expect(Post.getPostsError()).toBeHidden();
});

test('Clears the previous profile posts while switching profiles and retries a failed new list', async ({
  Api,
  ProfilePage,
  Post,
  page,
}) => {
  const me = createRandomAuth({ isAuth: true });
  const other = createRandomProfile();
  const myProfile = createRandomProfile({
    _id: me._id,
    login: me.login,
    avatar: me.avatar,
  });
  const otherPost = createRandomPost({
    author: {
      _id: other._id,
      login: other.login,
      avatar: other.avatar,
    },
  });
  const myPost = createRandomPost({
    author: {
      _id: me._id,
      login: me.login,
      avatar: me.avatar,
    },
  });
  let releaseMyPosts = () => {};
  const myPostsReleased = new Promise<void>((resolve) => {
    releaseMyPosts = resolve;
  });
  let failMyPosts = true;

  await Api.routes.auth.getAuth.mock({ body: me });

  await page.route(
    Api.routes.users.getUserProfile.getURLRegExp(),
    async (route) => {
      const login = decodeURIComponent(
        new URL(route.request().url()).pathname.split('/').pop() ?? '',
      );

      await route.fulfill({
        json: login === me.login ? myProfile : other,
      });
    },
  );

  await page.route(Api.routes.posts.getPosts.getURLRegExp(), async (route) => {
    const author = new URL(route.request().url()).searchParams.get('author');

    if (author === other.login) {
      await route.fulfill({
        json: { posts: [otherPost], hasNextPage: false },
      });

      return;
    }

    await myPostsReleased;

    if (failMyPosts) {
      await route.fulfill({ status: 500, json: {} });

      return;
    }

    await route.fulfill({
      json: { posts: [myPost], hasNextPage: false },
    });
  });

  await ProfilePage.goto(other.login);
  await expect(Post.getTitleById(otherPost._id)).toBeVisible();

  await page.locator('header').getByRole('img', { name: 'avatar' }).click();

  await expect(page).toHaveURL(ProfilePage.getUrlWithLogin(me.login));
  await expect(ProfilePage.login).toContainText(me.login);
  await expect(Post.getTitleById(otherPost._id)).toBeHidden();

  releaseMyPosts();
  await expect(Post.getPostsError()).toBeVisible();
  await expect(Post.getTitleById(otherPost._id)).toBeHidden();
  await expect(Post.getNoContentText()).toBeHidden();

  failMyPosts = false;
  await Post.getPostsRetryButton().click();

  await expect(Post.getTitleById(myPost._id)).toBeVisible();
  await expect(Post.getPostsError()).toBeHidden();
});

test('Shows Try again instead of an empty comment section when comments fail', async ({
  Api,
  SinglePostPage,
  Comments,
  page,
}) => {
  const signedIn = createRandomAuth({ isAuth: true });
  const post = createRandomPost();
  const existingComment = createRandomComment();
  let shouldFail = true;

  await Api.routes.auth.getAuth.mock({ body: signedIn });
  await Api.routes.posts.getPostBySlug.mock({ body: post });
  await page.route(
    Api.routes.comments.getComments.getURLRegExp(),
    async (route) => {
      if (shouldFail) {
        await route.fulfill({ status: 500, json: {} });

        return;
      }

      await route.fulfill({
        json: { comments: [existingComment], hasNextPage: false },
      });
    },
  );

  await SinglePostPage.goto(post.slug);

  await expect(Comments.loadError).toBeVisible();
  await expect(
    page.getByText('It’s quiet here — be the first to leave a comment!'),
  ).toBeHidden();

  shouldFail = false;
  await Comments.loadRetryButton.click();

  await expect(Comments.getCommentById(existingComment._id)).toBeVisible();
  await expect(Comments.loadError).toBeHidden();
});

test('Retries the same comment page after Show more comments fails', async ({
  Api,
  SinglePostPage,
  Comments,
  page,
}) => {
  const signedIn = createRandomAuth({ isAuth: true });
  const post = createRandomPost();
  const firstPage = Array.from({ length: 10 }, () => createRandomComment());
  const nextComment = createRandomComment();
  const offsets: string[] = [];
  let shouldFail = true;

  await Api.routes.auth.getAuth.mock({ body: signedIn });
  await Api.routes.posts.getPostBySlug.mock({ body: post });
  await page.route(
    Api.routes.comments.getComments.getURLRegExp(),
    async (route) => {
      const offset =
        new URL(route.request().url()).searchParams.get('offset') ?? '';
      offsets.push(offset);

      if (offset === '0') {
        await route.fulfill({
          json: { comments: firstPage, hasNextPage: true },
        });

        return;
      }

      if (shouldFail) {
        await route.fulfill({ status: 500, json: {} });

        return;
      }

      await route.fulfill({
        json: { comments: [nextComment], hasNextPage: false },
      });
    },
  );

  await SinglePostPage.goto(post.slug);
  await expect(Comments.getCommentById(firstPage[0]!._id)).toBeVisible();

  await Comments.showMore();

  await expect(Comments.moreError).toBeVisible();
  await expect(Comments.getCommentById(firstPage[0]!._id)).toBeVisible();
  await expect(Comments.showMoreButton).toBeHidden();

  shouldFail = false;
  await Comments.moreRetryButton.click();

  await expect(Comments.getCommentById(nextComment._id)).toBeVisible();
  await expect(Comments.moreError).toBeHidden();
  expect(offsets).toEqual(['0', '10', '10']);
});
