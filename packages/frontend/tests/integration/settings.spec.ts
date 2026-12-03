import { expect } from '@playwright/test';
import test from './page-objects';
import createRandomAuth from '@factory/auth';
import createRandomProfile from '@factory/profile';

const testUser = createRandomAuth({
  isAuth: true,
});

const author1 = createRandomProfile();
const author2 = createRandomProfile();

const authors = [author1, author2];
const tags = ['tag1', 'tag2', 'tag3'];
const ignoredTags = ['ignored1', 'ignored2'];

test.beforeEach(async ({ Api }) => {
  Api.routes.auth.getAuth.mock({
    body: testUser,
  });

  Api.routes.users.getCurrentUserSettings.mock({
    body: {
      authors,
      tags,
      tagsIgnored: ignoredTags,
      bio: '',
      avatar: '',
      autoplayVideos: true,
    },
  });

  Api.routes.users.updateUserProfile.mock({
    body: {
      ok: true,
      autoplayVideos: true,
    },
  });
});

test("Asks a visitor to sign in instead of opening Settings, on top of today's posts", async ({
  Api,
  page: currentPage,
  SettingsPage,
  PostsPage,
  AuthPrompt,
}) => {
  Api.routes.auth.getAuth.mock({
    body: createRandomAuth({
      isAuth: false,
    }),
  });

  await SettingsPage.goto();

  await expect(AuthPrompt.title).toHaveText('Sign in to open your settings');
  await expect(currentPage).toHaveURL(PostsPage.urls.today);
  await expect(currentPage).toHaveTitle(PostsPage.titles.today);
});

test('Open settings page, shows expected authors and tags the user is following', async ({
  Api,
  SettingsPage,
}) => {
  await Api.routes.users.getCurrentUserSettings.waitForRequest({
    preRequestAction: async () => {
      await SettingsPage.goto();
    },
  });

  for (const author of authors) {
    // eslint-disable-next-line no-await-in-loop
    await expect(SettingsPage.getAuthorById(author._id)).toContainText(
      author.login,
    );
  }

  for (const tag of tags) {
    // eslint-disable-next-line no-await-in-loop
    await expect(SettingsPage.getTagByText(tag)).toContainText(tag);
  }

  await expect(SettingsPage.noSubscriptionsBlock).toBeHidden();
  await expect(SettingsPage.page).toHaveURL(SettingsPage.url);
  await expect(SettingsPage.page).toHaveTitle(SettingsPage.title);
});

test('Shows empty list of authors and tags if the user is not following any', async ({
  Api,
  SettingsPage,
}) => {
  Api.routes.users.getCurrentUserSettings.mock({
    body: {
      authors: [],
      tags: [],
      tagsIgnored: [],
      bio: '',
      avatar: '',
      autoplayVideos: true,
    },
  });

  await SettingsPage.goto();

  await expect(SettingsPage.noSubscriptionsBlock).toBeVisible();
});

test('Unfollows an author, removes that author from the list of following', async ({
  Api,
  SettingsPage,
  NotificationList,
}) => {
  Api.routes.users.unfollowUser.mock({
    body: {
      ok: true,
    },
  });

  await SettingsPage.goto();

  await Api.routes.users.unfollowUser.waitForRequest({
    preRequestAction: async () => {
      await SettingsPage.unfollowAuthor(author1._id);
    },
  });

  await expect(SettingsPage.getAuthorById(author1._id)).toBeHidden();
  await expect(NotificationList.root).toHaveText(
    'This author was successfully unfollowed!',
  );
});

test('Unfollows a tag, removes that tag from the list of following', async ({
  Api,
  SettingsPage,
  NotificationList,
}) => {
  Api.routes.tags.unfollow.mock({
    body: {
      ok: true,
    },
  });

  await SettingsPage.goto();

  await Api.routes.tags.unfollow.waitForRequest({
    preRequestAction: async () => {
      await SettingsPage.unfollowTag(tags[0]);
    },
  });

  await expect(SettingsPage.getTagByText(tags[0])).toBeHidden();
  await expect(NotificationList.root).toHaveText(
    'This tag was successfully unfollowed!',
  );
});

test('Shows current bio and avatar', async ({ Api, SettingsPage }) => {
  Api.routes.users.getCurrentUserSettings.mock({
    body: {
      authors: [],
      tags: [],
      tagsIgnored: [],
      bio: 'test bio',
      avatar: '/uploads/user-id/stored-avatar.jpg',
    },
  });

  await SettingsPage.goto();

  await expect(SettingsPage.bioInput).toHaveValue('test bio');
  // The stored avatar is shown, not put back in the input: the input asks for
  // a link to download from, which is not what got saved.
  await expect(SettingsPage.avatarPreview).toHaveAttribute(
    'src',
    /\/uploads\/user-id\/stored-avatar\.jpg$/,
  );
  await expect(SettingsPage.avatarInput).toHaveValue('');
});

test('Labels the bio and avatar fields and gives them browser hints', async ({
  page,
  SettingsPage,
}) => {
  await SettingsPage.goto();

  const bioInput = page.getByLabel('Bio', { exact: true });
  const avatarInput = page.getByLabel('Avatar link', { exact: true });

  await expect(bioInput).toHaveAttribute(
    'data-testid',
    'user-settings-bio-input',
  );
  await expect(bioInput).toHaveAttribute(
    'placeholder',
    'Tell readers about yourself',
  );
  await expect(SettingsPage.bioCounter).toHaveText('0 / 300');

  await bioInput.fill('abc');

  await expect(SettingsPage.bioCounter).toHaveText('3 / 300');
  await expect(avatarInput).toHaveAttribute(
    'data-testid',
    'user-settings-avatar-input',
  );
  await expect(avatarInput).toHaveAttribute('type', 'url');
  await expect(avatarInput).toHaveAttribute('spellcheck', 'false');
});

test('Turns video autoplay off from the settings page', async ({
  Api,
  SettingsPage,
  NotificationList,
  page,
}) => {
  Api.routes.users.updateUserProfile.mock({
    body: { autoplayVideos: false },
  });

  await SettingsPage.goto();

  const autoplay = page.getByTestId('user-settings-autoplay');

  await expect(autoplay).toHaveAttribute('aria-checked', 'true');

  const update = await Api.routes.users.updateUserProfile.waitForRequest({
    preRequestAction: autoplay.click.bind(autoplay),
  });

  expect(update.postDataJSON()).toMatchObject({ autoplayVideos: false });
  await expect(autoplay).toHaveAttribute('aria-checked', 'false');
  await expect(NotificationList.root).toHaveText(
    'Videos will wait for a press.',
  );
  expect(
    await page.evaluate(() => localStorage.getItem('app-autoplay-videos')),
  ).toBe('false');
});

test('Keeps the stored choice when the server refuses the switch', async ({
  Api,
  SettingsPage,
  page,
}) => {
  Api.routes.users.updateUserProfile.mock({
    status: 422,
    body: { error: { message: 'Autoplay must be on or off' } },
  });

  await SettingsPage.goto();

  const autoplay = page.getByTestId('user-settings-autoplay');

  await autoplay.click();

  await expect(autoplay).toHaveAttribute('aria-checked', 'true');
});

test("Edits current user's bio with expected request body", async ({
  Api,
  SettingsPage,
  NotificationList,
}) => {
  await SettingsPage.goto();

  await SettingsPage.bioInput.fill('New bio');

  const editResponse = await Api.routes.users.updateUserProfile.waitForRequest({
    preRequestAction: SettingsPage.submitBio.bind(SettingsPage),
  });

  expect(editResponse.postDataJSON()).toMatchObject({ bio: 'New bio' });
  await expect(NotificationList.root).toHaveText(
    'Your bio has been successfully updated!',
  );
});

test('Sends the link to download the avatar from, and shows what was stored', async ({
  Api,
  SettingsPage,
  NotificationList,
}) => {
  Api.routes.users.updateMyAvatar.mock({
    body: { avatar: '/uploads/user-id/downloaded-avatar.jpg' },
  });

  await SettingsPage.goto();

  await SettingsPage.avatarInput.fill(SettingsPage.avatarPlaceholderUrl);

  const editResponse = await Api.routes.users.updateMyAvatar.waitForRequest({
    preRequestAction: SettingsPage.submitAvatar.bind(SettingsPage),
  });

  expect(editResponse.postDataJSON()).toMatchObject({
    url: SettingsPage.avatarPlaceholderUrl,
  });
  await expect(NotificationList.root).toHaveText(
    'Your avatar has been successfully updated!',
  );
  await expect(SettingsPage.avatarPreview).toHaveAttribute(
    'src',
    /\/uploads\/user-id\/downloaded-avatar\.jpg$/,
  );
  await expect(SettingsPage.avatarInput).toHaveValue('');
});

test('Asks for a link instead of sending an empty one', async ({
  Api,
  SettingsPage,
}) => {
  await SettingsPage.goto();

  const wasAvatarSent =
    Api.routes.users.updateMyAvatar.watchIfRequestWasCalled();

  await SettingsPage.submitAvatar();

  await expect(SettingsPage.avatarError).toHaveText(
    'Paste a link to a picture first',
  );
  await expect(SettingsPage.avatarInput).toBeFocused();
  expect(wasAvatarSent()).toBe(false);
});

test('Opens a followed author’s profile from Settings', async ({
  Api,
  SettingsPage,
  page: currentPage,
}) => {
  Api.routes.users.getUserProfile.mock({ body: author1 });
  Api.routes.posts.getPosts.mock({
    body: { posts: [], hasNextPage: false },
  });

  await SettingsPage.goto();

  await expect(SettingsPage.getAuthorLinkById(author1._id)).toHaveAttribute(
    'href',
    `/user/@${author1.login}`,
  );

  await SettingsPage.getAuthorLinkById(author1._id).click();

  await expect(currentPage).toHaveURL(`/user/@${author1.login}`);
});

test('Uploads an avatar file, and shows the copy the backend stored', async ({
  Api,
  SettingsPage,
  NotificationList,
}) => {
  Api.routes.users.uploadMyAvatar.mock({
    body: { avatar: '/uploads/user-id/uploaded-avatar.jpg' },
  });

  await SettingsPage.goto();

  const uploadRequest = await Api.routes.users.uploadMyAvatar.waitForRequest({
    preRequestAction: SettingsPage.uploadAvatarFile.bind(SettingsPage),
  });

  expect(uploadRequest.method()).toBe('POST');
  expect(uploadRequest.headers()['content-type']).toContain(
    'multipart/form-data',
  );
  await expect(NotificationList.root).toHaveText(
    'Your avatar has been successfully updated!',
  );
  await expect(SettingsPage.avatarPreview).toHaveAttribute(
    'src',
    /\/uploads\/user-id\/uploaded-avatar\.jpg$/,
  );
  // The link field stays the way in for a pasted url, and is not what was used
  await expect(SettingsPage.avatarInput).toHaveValue('');
});

test("Removes current user's avatar", async ({
  Api,
  SettingsPage,
  NotificationList,
}) => {
  Api.routes.users.getCurrentUserSettings.mock({
    body: {
      authors: [],
      tags: [],
      tagsIgnored: [],
      bio: '',
      avatar: '/uploads/user-id/stored-avatar.jpg',
    },
  });

  Api.routes.users.deleteMyAvatar.mock({
    body: {
      ok: true,
    },
  });

  await SettingsPage.goto();

  await Api.routes.users.deleteMyAvatar.waitForRequest({
    preRequestAction: SettingsPage.removeAvatar.bind(SettingsPage),
  });

  await expect(NotificationList.root).toHaveText(
    'Your avatar has been removed.',
  );
  await expect(SettingsPage.avatarRemoveBtn).toBeHidden();
});

test('If typed more than 300 symbols in bio shows validation error and blocks submit', async ({
  SettingsPage,
}) => {
  const longText = 't'.repeat(301);

  await SettingsPage.goto();

  await SettingsPage.bioInput.fill(longText);

  await expect(SettingsPage.bioInput).toHaveValue(longText);
  await expect(SettingsPage.bioError).toHaveText('Bio is too long');
  await expect(SettingsPage.bioCounter).toHaveText('301 / 300');
  await expect(SettingsPage.bioCounter).toHaveClass(
    /base-textarea__counter--over/,
  );
  await expect(SettingsPage.bioSubmitBtn).toBeDisabled();
});
