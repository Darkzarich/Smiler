import { type Locator, type Page } from '@playwright/test';
import AbstractPage from './AbstractPage';

export default class SettingsPage extends AbstractPage {
  readonly url = '/user/settings';

  readonly avatarInput: Locator;
  readonly avatarUploadInput: Locator;
  readonly avatarError: Locator;
  readonly avatarSubmitBtn: Locator;
  readonly avatarRemoveBtn: Locator;
  readonly avatarPreview: Locator;
  readonly bioInput: Locator;
  readonly bioError: Locator;
  readonly bioCounter: Locator;
  readonly bioSubmitBtn: Locator;
  readonly noSubscriptionsBlock: Locator;

  readonly title = AbstractPage.formatTitle('Settings');

  readonly avatarPlaceholderUrl = 'https://placehold.co/128x128';

  constructor(page: Page) {
    super(page);

    this.avatarInput = page.getByTestId('user-settings-avatar-input');
    this.avatarUploadInput = page.getByLabel('Upload image');
    this.avatarError = page.getByTestId('user-settings-avatar-input-error');
    this.avatarSubmitBtn = page.getByTestId('user-settings-avatar-submit');
    this.avatarRemoveBtn = page.getByTestId('user-settings-avatar-remove');
    this.avatarPreview = page.locator('.user-settings__current-avatar img');
    this.bioInput = page.getByTestId('user-settings-bio-input');
    this.bioError = page.getByTestId('user-settings-bio-input-error');
    this.bioCounter = page.getByTestId('user-settings-bio-input-counter');
    this.bioSubmitBtn = page.getByTestId('user-settings-bio-submit');

    this.noSubscriptionsBlock = page.getByTestId(
      'user-settings-no-subscriptions',
    );
  }

  async goto() {
    await this.page.goto(this.url);
  }

  getAuthorById(id = '') {
    return this.page.getByTestId(`user-settings-author-${id}`);
  }

  getAuthorLinkById(id = '') {
    return this.page.getByTestId(`user-settings-author-${id}-link`);
  }

  getTagByText(tag = '') {
    return this.page.getByTestId(`user-settings-tags-${tag}`);
  }

  getIgnoredTagByText(tag = '') {
    return this.page.getByTestId(`user-settings-ignored-tags-${tag}`);
  }

  async unfollowAuthor(id = '') {
    await this.page.getByTestId(`user-settings-author-${id}-unfollow`).click();
  }

  async unfollowTag(tag = '') {
    await this.page.getByTestId(`user-settings-tag-${tag}-unfollow`).click();
  }

  async unignoreTag(tag = '') {
    await this.page
      .getByTestId(`user-settings-ignored-tag-${tag}-unignore`)
      .click();
  }

  async submitBio() {
    await this.bioSubmitBtn.click();
  }

  async submitAvatar() {
    await this.avatarSubmitBtn.click();
  }

  /** Choosing a file uploads it straight away — the Upload button is for a
   * pasted link only. */
  async uploadAvatarFile() {
    await this.avatarUploadInput.setInputFiles({
      name: 'avatar.png',
      buffer: Buffer.from('test', 'utf-8'),
      mimeType: 'image/png',
    });
  }

  async removeAvatar() {
    await this.avatarRemoveBtn.click();
  }
}
