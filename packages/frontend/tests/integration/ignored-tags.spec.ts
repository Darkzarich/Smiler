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
  Api.routes.posts.getPostBySlug.mock({ body: firstIgnoredPost });
  Api.routes.comments.getComments.mock({ body: { comments: [] } });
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

  await Api.routes.posts.getToday.waitForRequest({
    preRequestAction: () => page.locator('.header__home-link').click(),
  });

  await expect(Post.getTitleById(firstIgnoredPost._id)).toBeVisible();
  await expect(Post.getTitleById(secondIgnoredPost._id)).toBeVisible();

  await Post.clickTag(firstIgnoredPost._id, ignoredTag);
  await expect(Post.getIgnoreTagBtn()).toBeVisible();
  await expect(Post.getUnignoreTagBtn()).toBeHidden();
});

test('Ignoring a tag on an open post shows the existing not-found state', async ({
  Api,
  SinglePostPage,
  Post,
  NotFoundPage,
}) => {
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
