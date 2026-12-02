import { expect } from '@playwright/test';
import test from './page-objects';
import createRandomAuth from '@factory/auth';
import createRandomPost from '@factory/post';

const ignoredTag = 'news';
const firstIgnoredPost = createRandomPost({ tags: [ignoredTag] });
const secondIgnoredPost = createRandomPost({ tags: [ignoredTag, 'tech'] });
const visiblePost = createRandomPost({ tags: ['tech'] });
const posts = [firstIgnoredPost, visiblePost, secondIgnoredPost];

test.beforeEach(async ({ Api }) => {
  Api.routes.auth.getAuth.mock({
    body: createRandomAuth({
      isAuth: true,
      tagsFollowed: [ignoredTag],
      tagsIgnored: [],
    }),
  });
  Api.routes.posts.getToday.mock({
    body: { posts, hasNextPage: false },
  });
  Api.routes.comments.getComments.mock({ body: { comments: [] } });
  Api.routes.posts.getMyVotes.mock({ body: {} });
  Api.routes.tags.ignore.mock({ body: { ok: true } });
  Api.routes.tags.unignore.mock({ body: { ok: true } });
  Api.routes.users.getCurrentUserSettings.mock({
    body: {
      authors: [],
      tags: [ignoredTag],
      tagsIgnored: [ignoredTag],
      bio: '',
      avatar: '',
      autoplayVideos: true,
    },
  });
});

test('Ignore hides matching posts and unignore restores them after SPA navigation', async ({
  Api,
  PostsPage,
  Post,
  Menu,
  SettingsPage,
  NotificationList,
  page,
}) => {
  await PostsPage.goto(PostsPage.urls.today);
  await expect(Post.getTitleById(firstIgnoredPost._id)).toBeVisible();
  Api.routes.posts.getToday.mock({
    body: { posts: [visiblePost], hasNextPage: false },
  });

  const ignoreRequest = await Api.routes.tags.ignore.waitForRequest({
    preRequestAction: Post.ignoreTag.bind(
      Post,
      firstIgnoredPost._id,
      ignoredTag,
    ),
  });

  expect(ignoreRequest.method()).toBe('PUT');
  await expect(Post.getTitleById(firstIgnoredPost._id)).toBeHidden();
  await expect(Post.getTitleById(secondIgnoredPost._id)).toBeHidden();
  await expect(Post.getTitleById(visiblePost._id)).toBeVisible();
  await expect(NotificationList.root).toContainText(
    "You're now ignoring this tag!",
  );

  await Menu.openIfMobile();
  await page.getByRole('link', { name: 'Settings', exact: true }).click();

  await expect(page).toHaveURL(SettingsPage.url);
  await expect(SettingsPage.getTagByText(ignoredTag)).toBeVisible();
  await expect(SettingsPage.getIgnoredTagByText(ignoredTag)).toBeVisible();

  const unignoreRequest = await Api.routes.tags.unignore.waitForRequest({
    preRequestAction: SettingsPage.unignoreTag.bind(SettingsPage, ignoredTag),
  });

  expect(unignoreRequest.method()).toBe('DELETE');
  await expect(SettingsPage.getIgnoredTagByText(ignoredTag)).toBeHidden();
  await expect(SettingsPage.getTagByText(ignoredTag)).toBeVisible();
  await expect(NotificationList.root).toContainText(
    'This tag was successfully unignored!',
  );
  Api.routes.posts.getToday.mock({
    body: { posts, hasNextPage: false },
  });

  await Api.routes.posts.getToday.waitForRequest({
    preRequestAction: () => page.locator('.header__home-link').click(),
  });

  await expect(Post.getTitleById(firstIgnoredPost._id)).toBeVisible();
  await expect(Post.getTitleById(secondIgnoredPost._id)).toBeVisible();

  await Post.clickTag(firstIgnoredPost._id, ignoredTag);
  await expect(Post.getIgnoreTagBtn()).toBeVisible();
  await expect(Post.getUnignoreTagBtn()).toBeHidden();
});

test('Back from an ignored open post refetches instead of restoring its old snapshot', async ({
  Api,
  PostsPage,
  SinglePostPage,
  Post,
  page,
}) => {
  Api.routes.posts.getPostBySlug.mock({ body: firstIgnoredPost });
  await PostsPage.goto(PostsPage.urls.today);
  await Post.openPostById(firstIgnoredPost._id);
  await expect(page).toHaveURL(
    SinglePostPage.getUrlWithSlug(firstIgnoredPost.slug),
  );

  await Api.routes.tags.ignore.waitForRequest({
    preRequestAction: Post.ignoreTag.bind(
      Post,
      firstIgnoredPost._id,
      ignoredTag,
    ),
  });
  Api.routes.posts.getToday.mock({
    body: { posts: [visiblePost], hasNextPage: false },
  });

  await page.goBack();

  await expect(page).toHaveURL(PostsPage.urls.today);
  await expect(Post.getTitleById(firstIgnoredPost._id)).toBeHidden();
  await expect(Post.getTitleById(visiblePost._id)).toBeVisible();
});

test('Ignoring a tag invalidates a different cached search snapshot', async ({
  Api,
  SearchPage,
  Post,
  page,
}) => {
  let isIgnored = false;

  await page.route(Api.routes.posts.getPosts.getURLRegExp(), async (route) => {
    const title = new URL(route.request().url()).searchParams.get('title');

    await route.fulfill({
      json:
        title === 'first'
          ? {
              posts: isIgnored
                ? [visiblePost]
                : [firstIgnoredPost, visiblePost],
              hasNextPage: false,
            }
          : {
              posts: [secondIgnoredPost, visiblePost],
              hasNextPage: false,
            },
    });
  });

  await SearchPage.goto('title=first');
  await expect(Post.getTitleById(firstIgnoredPost._id)).toBeVisible();

  await SearchPage.searchInput.fill('second');
  await Api.routes.posts.getPosts.waitForRequest({
    preRequestAction: SearchPage.submitSearch.bind(SearchPage),
  });
  await expect(Post.getTitleById(secondIgnoredPost._id)).toBeVisible();

  await Api.routes.tags.ignore.waitForRequest({
    preRequestAction: Post.ignoreTag.bind(
      Post,
      secondIgnoredPost._id,
      ignoredTag,
    ),
  });
  isIgnored = true;

  await page.goBack();

  await expect(page).toHaveURL(/title=first/);
  await expect(Post.getTitleById(firstIgnoredPost._id)).toBeHidden();
  await expect(Post.getTitleById(visiblePost._id)).toBeVisible();
});

test('Account reconciliation: sidebar sign-in refetches a loaded list with the account’s ignored tags', async ({
  Api,
  PostsPage,
  Post,
  AuthForm,
  page,
}) => {
  Api.routes.auth.getAuth.mock({ body: createRandomAuth() });
  await page.setViewportSize({ width: 800, height: 900 });
  await PostsPage.goto(PostsPage.urls.today);
  await expect(Post.getTitleById(firstIgnoredPost._id)).toBeVisible();
  await expect(AuthForm.SignInForm).toBeVisible();

  Api.routes.auth.signIn.mock({
    body: createRandomAuth({
      isAuth: true,
      tagsIgnored: [ignoredTag],
    }),
  });
  Api.routes.posts.getToday.mock({
    body: { posts: [visiblePost], hasNextPage: false },
  });

  await AuthForm.signInEmail.fill('reader@example.com');
  await AuthForm.signInPassword.fill('password');
  await Api.routes.auth.signIn.waitForRequest({
    preRequestAction: AuthForm.clickSignInBtn.bind(AuthForm),
  });

  await expect(Post.getTitleById(firstIgnoredPost._id)).toBeHidden();
  await expect(Post.getTitleById(secondIgnoredPost._id)).toBeHidden();
  await expect(Post.getTitleById(visiblePost._id)).toBeVisible();
});

test('Account reconciliation: pending ignore hides every pre-ignored tag without another PUT', async ({
  Api,
  PostsPage,
  Post,
  AuthPrompt,
  page,
}) => {
  const additionalIgnoredPost = createRandomPost({ tags: ['cats'] });
  const ignoreRequests: string[] = [];

  page.on('request', (request) => {
    if (
      request.method() === 'PUT' &&
      /\/api\/tags\/news\/ignore$/.test(request.url())
    ) {
      ignoreRequests.push(request.url());
    }
  });
  Api.routes.auth.getAuth.mock({ body: createRandomAuth() });
  Api.routes.posts.getToday.mock({
    body: {
      posts: [...posts, additionalIgnoredPost],
      hasNextPage: false,
    },
  });
  await PostsPage.goto(PostsPage.urls.today);

  await Post.ignoreTag(firstIgnoredPost._id, ignoredTag);
  await expect(AuthPrompt.title).toHaveText('Sign in to ignore this tag');

  Api.routes.auth.signIn.mock({
    body: createRandomAuth({
      isAuth: true,
      tagsIgnored: [ignoredTag, 'cats'],
    }),
  });
  Api.routes.posts.getToday.mock({
    body: { posts: [visiblePost], hasNextPage: false },
  });
  await AuthPrompt.signIn();

  await expect(AuthPrompt.panel).toBeHidden();
  await expect(Post.getTitleById(firstIgnoredPost._id)).toBeHidden();
  await expect(Post.getTitleById(secondIgnoredPost._id)).toBeHidden();
  await expect(Post.getTitleById(additionalIgnoredPost._id)).toBeHidden();
  await expect(Post.getTitleById(visiblePost._id)).toBeVisible();
  expect(ignoreRequests).toHaveLength(0);
});

test('Account reconciliation: direct-post sign-in hides a post the account already ignores', async ({
  Api,
  SinglePostPage,
  Post,
  AuthPrompt,
  NotFoundPage,
}) => {
  Api.routes.auth.getAuth.mock({ body: createRandomAuth() });
  Api.routes.posts.getPostBySlug.mock({ body: firstIgnoredPost });
  await SinglePostPage.goto(firstIgnoredPost.slug);
  await expect(Post.getTitleById(firstIgnoredPost._id)).toBeVisible();

  await Post.followTag(firstIgnoredPost._id, ignoredTag);
  await expect(AuthPrompt.title).toHaveText('Sign in to follow this tag');
  Api.routes.auth.signIn.mock({
    body: createRandomAuth({
      isAuth: true,
      tagsFollowed: [ignoredTag],
      tagsIgnored: [ignoredTag],
    }),
  });
  await AuthPrompt.signIn();

  await expect(NotFoundPage.root).toBeVisible();
  await expect(Post.getTitleById(firstIgnoredPost._id)).toBeHidden();
});

test('Ignoring a tag on an open post shows the existing not-found state', async ({
  Api,
  SinglePostPage,
  Post,
  NotFoundPage,
}) => {
  Api.routes.posts.getPostBySlug.mock({ body: firstIgnoredPost });
  await SinglePostPage.goto(firstIgnoredPost.slug);

  await Api.routes.tags.ignore.waitForRequest({
    preRequestAction: Post.ignoreTag.bind(
      Post,
      firstIgnoredPost._id,
      ignoredTag,
    ),
  });

  await expect(NotFoundPage.root).toBeVisible();
  await expect(Post.getTitleById(firstIgnoredPost._id)).toBeHidden();
});

test('A visitor signs in through the prompt and completes a pending ignore', async ({
  Api,
  PostsPage,
  Post,
  AuthPrompt,
}) => {
  Api.routes.auth.getAuth.mock({ body: createRandomAuth() });
  await PostsPage.goto(PostsPage.urls.today);

  await Post.ignoreTag(firstIgnoredPost._id, ignoredTag);

  await expect(AuthPrompt.title).toHaveText('Sign in to ignore this tag');
  await Api.routes.auth.signIn.mock({
    body: createRandomAuth({
      isAuth: true,
      tagsFollowed: [],
      tagsIgnored: [],
    }),
  });
  Api.routes.posts.getToday.mock({
    body: { posts: [visiblePost], hasNextPage: false },
  });

  await Api.routes.tags.ignore.waitForRequest({
    preRequestAction: AuthPrompt.signIn.bind(AuthPrompt),
  });

  await expect(Post.getTitleById(firstIgnoredPost._id)).toBeHidden();
  await expect(Post.getTitleById(secondIgnoredPost._id)).toBeHidden();
  await expect(Post.getTitleById(visiblePost._id)).toBeVisible();
});

test('A failed ignore keeps every post visible and reports the error', async ({
  Api,
  PostsPage,
  Post,
  NotificationList,
}) => {
  Api.routes.tags.ignore.mock({
    status: 500,
    body: { error: { message: 'Could not ignore this tag' } },
  });
  await PostsPage.goto(PostsPage.urls.today);

  await Api.routes.tags.ignore.waitForRequest({
    preRequestAction: Post.ignoreTag.bind(
      Post,
      firstIgnoredPost._id,
      ignoredTag,
    ),
  });

  await expect(NotificationList.root).toContainText(
    'Could not ignore this tag',
  );
  await expect(NotificationList.root).not.toContainText(
    "You're now ignoring this tag!",
  );
  await expect(Post.getTitleById(firstIgnoredPost._id)).toBeVisible();
  await expect(Post.getTitleById(secondIgnoredPost._id)).toBeVisible();
});

test('A failed unignore keeps the ignored tag in Settings and reports the error', async ({
  Api,
  SettingsPage,
  NotificationList,
}) => {
  Api.routes.tags.unignore.mock({
    status: 500,
    body: { error: { message: 'Could not unignore this tag' } },
  });
  await SettingsPage.goto();

  await Api.routes.tags.unignore.waitForRequest({
    preRequestAction: SettingsPage.unignoreTag.bind(SettingsPage, ignoredTag),
  });

  await expect(NotificationList.root).toContainText(
    'Could not unignore this tag',
  );
  await expect(NotificationList.root).not.toContainText(
    'This tag was successfully unignored!',
  );
  await expect(SettingsPage.getIgnoredTagByText(ignoredTag)).toBeVisible();
});

test('A failed unignore from the post menu preserves ignored state and hides success', async ({
  Api,
  PostsPage,
  Post,
  NotificationList,
}) => {
  Api.routes.auth.getAuth.mock({
    body: createRandomAuth({
      isAuth: true,
      tagsIgnored: [ignoredTag],
    }),
  });
  Api.routes.tags.unignore.mock({
    status: 500,
    body: { error: { message: 'Could not unignore from the menu' } },
  });
  await PostsPage.goto(PostsPage.urls.today);
  await expect(Post.getTitleById(firstIgnoredPost._id)).toBeVisible();

  await Api.routes.tags.unignore.waitForRequest({
    preRequestAction: Post.unignoreTag.bind(
      Post,
      firstIgnoredPost._id,
      ignoredTag,
    ),
  });

  await expect(NotificationList.root).toContainText(
    'Could not unignore from the menu',
  );
  await expect(NotificationList.root).not.toContainText(
    'This tag was successfully unignored!',
  );

  await Post.clickTag(firstIgnoredPost._id, ignoredTag);
  await expect(Post.getUnignoreTagBtn()).toBeVisible();
  await expect(Post.getIgnoreTagBtn()).toBeHidden();
});
