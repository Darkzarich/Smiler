import { expect, type Locator, type Page } from '@playwright/test';
import AbstractComponent from './AbstractComponent';
import ConfirmModal from './ConfirmModal';

export default class Comments extends AbstractComponent {
  readonly newCommentForm: Locator;
  readonly newCommentFormEditor: Locator;
  readonly newCommentFormInput: Locator;
  readonly showMoreButton: Locator;
  readonly loadError: Locator;
  readonly loadRetryButton: Locator;
  readonly moreError: Locator;
  readonly moreRetryButton: Locator;

  constructor(page: Page) {
    super(page);

    this.newCommentForm = page.getByTestId('new-comment-form');
    this.newCommentFormEditor = page.getByTestId('new-comment-form-editor');
    this.newCommentFormInput = page.getByTestId(
      'new-comment-form-editor-input',
    );
    this.showMoreButton = page.getByTestId('comments-show-more');
    this.loadError = page.getByTestId('comments-load-error');
    this.loadRetryButton = page.getByTestId('comments-retry');
    this.moreError = page.getByTestId('comments-more-error');
    this.moreRetryButton = page.getByTestId('comments-more-retry');
  }

  getCommentRatingById(commentId = '') {
    return this.page.getByTestId(`comment-${commentId}-rating`);
  }

  getCommentById(commentId = '') {
    return this.page.getByTestId(`comment-${commentId}-body`);
  }

  /** The comment itself, without its replies */
  getCommentCardById(commentId = '') {
    return this.page.locator('.comment-item__content', {
      has: this.getCommentById(commentId),
    });
  }

  getCommentDateById(commentId = '') {
    return this.page.getByTestId(`comment-${commentId}-date`);
  }

  getCommentReplyTogglerById(commentId = '') {
    return this.page.getByTestId(`comment-${commentId}-toggle-reply`);
  }

  getUpvoteBtnById(commentId = '') {
    return this.page.getByTestId(`comment-${commentId}-upvote`);
  }

  getDownvoteBtnById(commentId = '') {
    return this.page.getByTestId(`comment-${commentId}-downvote`);
  }

  getEditBtnById(commentId = '') {
    return this.page.getByTestId(`comment-${commentId}-edit`);
  }

  getDeleteBtnById(commentId = '') {
    return this.page.getByTestId(`comment-${commentId}-delete`);
  }

  getDeleteConfirmModalById(commentId = '') {
    return new ConfirmModal(
      this.page,
      `confirm-delete-comment-${commentId}-modal`,
    );
  }

  getCommentReplyInput() {
    return this.page.getByTestId('comment-reply-input');
  }

  getCommentEditInput() {
    return this.page.getByTestId('comment-edit-input');
  }

  async getIsCommentByIdUpvoted(commentId = '') {
    return (
      (await this.getUpvoteBtnById(commentId).getAttribute('aria-pressed')) ===
      'true'
    );
  }

  async getIsCommentByIdDownvoted(commentId = '') {
    return (
      (await this.getDownvoteBtnById(commentId).getAttribute(
        'aria-pressed',
      )) === 'true'
    );
  }

  getRepliesToggleById(commentId = '') {
    return this.page.getByTestId(`comment-${commentId}-replies-toggle`);
  }

  getReplyToById(commentId = '') {
    return this.page.getByTestId(`comment-${commentId}-reply-to`);
  }

  async toggleRepliesById(commentId = '') {
    await this.getRepliesToggleById(commentId).click();
  }

  /** Opens every collapsed thread, including the ones that only appear once
   * their parent's thread is open */
  async expandAllReplies() {
    const collapsed = this.page.locator(
      '[data-testid$="-replies-toggle"][aria-expanded="false"]',
    );
    const comments = this.page.locator('.comment-item');

    await expect(comments.first()).toBeVisible();

    while ((await collapsed.count()) > 0) {
      const before = await comments.count();
      const toggle = collapsed.first();
      const testId = await toggle.getAttribute('data-testid');

      await toggle.click();
      await expect(this.page.getByTestId(testId!)).toHaveAttribute(
        'aria-expanded',
        'true',
      );
      // The next level of toggles only exists once its comments have rendered
      await expect.poll(() => comments.count()).toBeGreaterThan(before);
    }
  }

  async showMore() {
    await this.showMoreButton.click();
  }

  async submitNewComment() {
    await this.page.getByTestId('new-comment-button').click();
  }

  async clickCommentReplyTogglerById(commentId = '') {
    await this.getCommentReplyTogglerById(commentId).click();
  }

  async fillCommentReplyInput(text = '') {
    await this.getCommentReplyInput().fill(text);
  }

  async submitCommentReply() {
    await this.page.getByTestId('comment-reply-submit-btn').click();
  }

  async submitEditedComment() {
    await this.page.getByTestId('comment-edit-submit-btn').click();
  }

  async closeCommentReplyForm() {
    await this.page.getByTestId('comment-reply-close-btn').click();
  }

  async upvoteCommentById(commentId = '') {
    await this.getUpvoteBtnById(commentId).click();
  }

  async downvoteCommentById(commentId = '') {
    await this.getDownvoteBtnById(commentId).click();
  }

  /** Presses the bin and confirms in the dialog it opens */
  async deleteCommentById(commentId = '') {
    await this.getDeleteBtnById(commentId).click();
    await this.getDeleteConfirmModalById(commentId).confirm();
  }

  async toggleCommentEditById(commentId = '') {
    await this.getEditBtnById(commentId).click();
  }
}
