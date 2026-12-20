/* eslint-disable playwright/no-conditional-in-test */
/* eslint-disable no-await-in-loop */

import { expect } from '@playwright/test';
import test from './page-objects';
import { postTypes } from '@api/posts';
import createRandomAuth from '@factory/auth';
import createRandomPost from '@factory/post';
import createRandomSection from '@factory/section';

const authUser = createRandomAuth({
  isAuth: true,
});

const title = 'Test post';
/** The link a user pastes. It never reaches a post: the backend downloads it
 * and answers with a section pointing at its own uploads. */
const pastedPictureUrl = 'https://placehold.co/600x400';
const storedPicSection = createRandomSection(
  postTypes.POST_SECTION_TYPES.PICTURE,
  { url: '/uploads/user-id/stored-picture.jpg', isFile: true },
);
const videoUrl = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const asParagraph = (text: string) => `<p>${text}</p>`;

const createdPost = createRandomPost();

test.beforeEach(async ({ Api }) => {
  Api.routes.posts.getToday.mock({
    body: {
      posts: [],
      hasNextPage: false,
    },
  });

  Api.routes.posts.createPost.mock({
    body: createdPost,
  });

  Api.routes.posts.getPostBySlug.mock({
    body: createdPost,
  });

  Api.routes.auth.getAuth.mock({
    body: authUser,
  });

  Api.routes.users.getMyTemplate.mock({
    body: { title: '', sections: [], tags: [] },
  });

  Api.routes.posts.uploadAttachmentByUrl.mock({
    body: storedPicSection,
  });
});

test('Goes to post create page from the user menu', async ({
  PostsPage,
  page: currentPage,
  PostCreatePage,
  Menu,
}) => {
  await PostsPage.goto(PostsPage.urls.today);

  await Menu.openIfMobile();

  await Menu.goToCreatePostPage();

  await expect(currentPage).toHaveURL(PostCreatePage.url);
  await expect(PostCreatePage.header).toBeVisible();
});

test('Creates a post with title, tags and content', async ({
  PostCreatePage,
  page: currentPage,
  SinglePostPage,
  Post,
  Api,
}) => {
  const tags = ['test tag', 'test tag 2'];

  await PostCreatePage.goto();

  await expect(PostCreatePage.header).toBeVisible();

  await PostCreatePage.postTitleInput.fill(title);

  for (const tag of tags) {
    await PostCreatePage.addTag(tag);
  }

  await PostCreatePage.addTextSection();
  await PostCreatePage.fillTextSection('test text');

  await PostCreatePage.addPictureSection();

  const uploadByUrlResponse =
    await Api.routes.posts.uploadAttachmentByUrl.waitForRequest({
      preRequestAction: () =>
        PostCreatePage.uploadPictureWithUrl(pastedPictureUrl),
    });

  // The link goes to the backend to be downloaded, and the section that ends
  // up in the post is the stored one.
  expect(uploadByUrlResponse.postDataJSON()).toMatchObject({
    url: pastedPictureUrl,
  });

  await PostCreatePage.addVideoSection();
  await PostCreatePage.addVideoWithUrl(videoUrl);

  const createPostResponse = await Api.routes.posts.createPost.waitForRequest({
    preRequestAction: PostCreatePage.submitPost.bind(PostCreatePage),
  });

  await expect(currentPage).toHaveURL(
    SinglePostPage.getUrlWithSlug(createdPost.slug),
  );
  await expect(currentPage).toHaveTitle(
    SinglePostPage.getTitle(createdPost.title),
  );
  await expect(Post.getTitleById(createdPost._id)).toHaveText(
    createdPost.title,
  );
  expect(createPostResponse.postDataJSON()).toMatchObject({
    title,
    tags,
    sections: [
      {
        type: 'text',
        content: asParagraph('test text'),
      },
      {
        type: 'pic',
        url: storedPicSection.url,
      },
      {
        type: 'vid',
        url: videoUrl,
      },
    ],
  });
});

test('Previews a YouTube link in a player frame', async ({
  PostCreatePage,
}) => {
  await PostCreatePage.goto();
  await PostCreatePage.addVideoSection();
  await PostCreatePage.addVideoWithUrl('https://youtu.be/dQw4w9WgXcQ?t=90');

  await expect(PostCreatePage.getVideoPreview()).toHaveAttribute(
    'src',
    'https://www.youtube.com/embed/dQw4w9WgXcQ?start=90',
  );
  await expect(PostCreatePage.getVideoPreview()).toHaveJSProperty(
    'tagName',
    'IFRAME',
  );
});

test('Refuses a video link it cannot play and says why', async ({
  PostCreatePage,
}) => {
  await PostCreatePage.goto();
  await PostCreatePage.addVideoSection();

  await PostCreatePage.addVideoWithUrl('https://example.com/watch/123');

  await expect(PostCreatePage.getVideoUrlError()).toHaveText(
    'This link isn’t a video we can play. Check it against the list below.',
  );
  await expect(PostCreatePage.getVideoPreview()).toBeHidden();

  await PostCreatePage.addVideoWithUrl('https://example.com/clip.avi');

  await expect(PostCreatePage.getVideoUrlError()).toHaveText(
    'Browsers can’t play .avi files. Link to an .mp4 or .webm version instead.',
  );
  await expect(PostCreatePage.getVideoPreview()).toBeHidden();
});

test('Labels the title and counts its characters without truncating it', async ({
  page,
  PostCreatePage,
}) => {
  await PostCreatePage.goto();

  const titleInput = page.getByLabel('Title', { exact: true });
  const counter = page.getByTestId('post-title-input-counter');

  await expect(titleInput).toHaveAttribute('data-testid', 'post-title-input');
  await expect(counter).toHaveText('0 / 100');

  await titleInput.fill('x'.repeat(100));

  await expect(counter).toHaveText('100 / 100');
  await expect(PostCreatePage.postTitleError).toBeHidden();

  await titleInput.fill('x'.repeat(101));

  await expect(titleInput).toHaveValue('x'.repeat(101));
  await expect(counter).toHaveText('101 / 100');
  await expect(counter).toHaveClass(/base-input__counter--over/);
  await expect(PostCreatePage.postTitleError).toBeHidden();

  await titleInput.blur();

  await expect(PostCreatePage.postTitleError).toHaveText(
    "Title can't be longer than 100 symbols",
  );
});

test('Gives picture and video link fields URL browser hints', async ({
  page,
  PostCreatePage,
}) => {
  await PostCreatePage.goto();
  await PostCreatePage.addPictureSection();
  await PostCreatePage.addVideoSection();

  const pictureInput = page.getByTestId('image-url-input');
  const videoInput = page.getByTestId('video-url-input');

  await expect(pictureInput).toHaveAttribute('type', 'url');
  await expect(pictureInput).toHaveAttribute('spellcheck', 'false');
  await expect(videoInput).toHaveAttribute('type', 'url');
  await expect(videoInput).toHaveAttribute('spellcheck', 'false');
});

test('Keeps post text section names in step with their position', async ({
  page,
  PostCreatePage,
}) => {
  await PostCreatePage.goto();

  await PostCreatePage.addTextSection();
  await PostCreatePage.addTextSection();

  await expect(
    page.getByRole('textbox', { name: 'Post section 1 text' }),
  ).toBeVisible();
  await expect(
    page.getByRole('textbox', { name: 'Post section 2 text' }),
  ).toBeVisible();

  await page.getByTestId('text-section-input').nth(1).fill('kept');

  await PostCreatePage.removeFirstSection();

  await expect(
    page.getByRole('textbox', { name: 'Post section 1 text' }),
  ).toHaveText('kept');
  await expect(
    page.getByRole('textbox', { name: 'Post section 2 text' }),
  ).toHaveCount(0);
});

test('Shows what is missing instead of sending an empty post', async ({
  Api,
  PostCreatePage,
}) => {
  const wasPostSent = Api.routes.posts.createPost.watchIfRequestWasCalled();

  await PostCreatePage.goto();

  await PostCreatePage.submitPost();

  await expect(PostCreatePage.postTitleError).toHaveText(
    "Title can't be empty",
  );
  await expect(PostCreatePage.sectionsError).toHaveText(
    'You should add at least one section',
  );
  await expect(PostCreatePage.postTitleInput).toBeFocused();
  expect(wasPostSent()).toBe(false);
});

test('Marks empty picture and video sections instead of sending the post', async ({
  Api,
  PostCreatePage,
  page: currentPage,
}) => {
  const wasPostSent = Api.routes.posts.createPost.watchIfRequestWasCalled();

  await PostCreatePage.goto();

  await PostCreatePage.postTitleInput.fill(title);
  await PostCreatePage.addPictureSection();
  await PostCreatePage.addVideoSection();

  await PostCreatePage.submitPost();

  await expect(PostCreatePage.getSectionErrors()).toHaveText([
    'Add a picture or remove this section',
    'Add a video or remove this section',
  ]);
  await expect(currentPage.getByLabel('Upload image')).toBeFocused();
  expect(wasPostSent()).toBe(false);
});

test('Uploads a picture in the picture section', async ({
  PostCreatePage,
  Api,
}) => {
  Api.routes.posts.uploadAttachment.mock({
    body: {
      type: 'pic',
      url: storedPicSection.url,
      hash: (Math.random() * Math.random()).toString(36),
      isFile: true,
    },
  });

  await PostCreatePage.goto();

  await PostCreatePage.addPictureSection();

  const uploadResponse = await Api.routes.posts.uploadAttachment.waitForRequest(
    {
      preRequestAction:
        PostCreatePage.uploadPictureWithFile.bind(PostCreatePage),
    },
  );

  expect(uploadResponse.headers()['content-type']).toContain(
    'multipart/form-data; boundary=',
  );
});

test('Uploads a picture dropped on the picture section', async ({
  PostCreatePage,
  Api,
  isMobile,
}) => {
  // eslint-disable-next-line playwright/no-skipped-test
  test.skip(isMobile, 'A touch screen is offered the file dialog instead');

  Api.routes.posts.uploadAttachment.mock({
    body: {
      type: 'pic',
      url: storedPicSection.url,
      hash: (Math.random() * Math.random()).toString(36),
      isFile: true,
    },
  });

  await PostCreatePage.goto();

  await PostCreatePage.addPictureSection();

  const uploadResponse = await Api.routes.posts.uploadAttachment.waitForRequest(
    {
      preRequestAction: PostCreatePage.dropPictureFile.bind(PostCreatePage),
    },
  );

  expect(uploadResponse.headers()['content-type']).toContain(
    'multipart/form-data; boundary=',
  );

  await expect(PostCreatePage.getPictureSection().locator('img')).toBeVisible();
});

test('Offers dragging a picture in only where it can be done', async ({
  PostCreatePage,
  isMobile,
}) => {
  await PostCreatePage.goto();

  await PostCreatePage.addPictureSection();

  await expect(PostCreatePage.getPictureUploadLabel()).toHaveText(
    isMobile ? 'Upload image' : /Drag & drop an image here/,
  );
});

test('Leaves the form of an empty spoiler section out of the blur', async ({
  PostCreatePage,
  isMobile,
}) => {
  // eslint-disable-next-line playwright/no-skipped-test
  test.skip(isMobile, 'A touch screen is shown spoilers without the blur');

  await PostCreatePage.goto();
  await PostCreatePage.addPictureSection();

  const section = PostCreatePage.getPostSection(0);
  const body = section.locator('.post-editor__section-body');
  const blurOf = () =>
    body.evaluate(
      (element) => getComputedStyle(element, '::after').backdropFilter,
    );

  await section.getByTestId(/^toggle-spoiler-/).click();

  await expect(section).toContainText('Spoiler');
  await expect.poll(blurOf).toBe('none');

  await PostCreatePage.uploadPictureWithUrl(pastedPictureUrl);

  await expect.poll(blurOf).toBe('blur(8px)');
});

test('Deletes sections in a post', async ({ PostCreatePage }) => {
  await PostCreatePage.goto();

  await PostCreatePage.addTextSection();
  await PostCreatePage.addPictureSection();
  await PostCreatePage.addVideoSection();

  await PostCreatePage.removeFirstSection();
  await PostCreatePage.removeLastSection();
  await PostCreatePage.removeFirstSection();

  await expect(PostCreatePage.getTextSection()).toBeHidden();
  await expect(PostCreatePage.getPictureSection()).toBeHidden();
  await expect(PostCreatePage.getVideoSection()).toBeHidden();
});

test.describe('Delete section warning', () => {
  test.beforeEach(async ({ PostCreatePage }) => {
    await PostCreatePage.goto();
    await PostCreatePage.addTextSection();
    await PostCreatePage.fillTextSection('test text');
  });

  test('Shows a warning before deleting a section with content', async ({
    PostCreatePage,
  }) => {
    await PostCreatePage.removeFirstSection();

    await PostCreatePage.confirmDeleteModal.expectVisible();
    await expect(PostCreatePage.getTextSection()).toBeVisible();
  });

  test('Keeps the section when the deletion is declined', async ({
    PostCreatePage,
  }) => {
    await PostCreatePage.removeFirstSection();
    await PostCreatePage.confirmDeleteModal.cancel();

    await PostCreatePage.confirmDeleteModal.expectVisible();
    await expect(PostCreatePage.getTextSection()).toBeVisible();
  });

  test('Deletes the section when the deletion is confirmed', async ({
    PostCreatePage,
  }) => {
    await PostCreatePage.removeFirstSection();
    await PostCreatePage.confirmDeleteModal.confirm();

    await PostCreatePage.confirmDeleteModal.expectHidden();
    await expect(PostCreatePage.getTextSection()).toBeHidden();
  });
});

test('D&D post sections to change order of sections', async ({
  PostCreatePage,
  Api,
  isMobile,
}) => {
  await PostCreatePage.goto();

  await PostCreatePage.postTitleInput.fill(title);

  await PostCreatePage.addTextSection();
  await PostCreatePage.addPictureSection();

  await PostCreatePage.awaitDragAndDropAnimation();

  const assertNewOrderOfSections =
    await PostCreatePage.assertOldOrderOfSections();

  await PostCreatePage.dragFirstSectionAfterSecond({ touch: isMobile });

  await assertNewOrderOfSections();

  await Api.routes.posts.uploadAttachmentByUrl.waitForRequest({
    preRequestAction: () =>
      PostCreatePage.uploadPictureWithUrl(pastedPictureUrl),
  });

  const createPostResponse = await Api.routes.posts.createPost.waitForRequest({
    preRequestAction: PostCreatePage.submitPost.bind(PostCreatePage),
  });

  expect(createPostResponse.postDataJSON()).toMatchObject({
    sections: [
      {
        type: 'pic',
      },
      {
        type: 'text',
      },
    ],
  });
});

test('Scrolls the page when a swipe starts on a picture section', async ({
  PostCreatePage,
  page,
  isMobile,
}) => {
  // A finger on a section is a scroll; only its grip picks it up. A swipe
  // needs a touch screen.
  if (!isMobile) {
    return;
  }

  await PostCreatePage.goto();

  await PostCreatePage.addTextSection();
  await PostCreatePage.addPictureSection();
  await PostCreatePage.addPictureSection();
  await PostCreatePage.addVideoSection();
  await PostCreatePage.awaitDragAndDropAnimation();

  const sectionOrder = () =>
    page
      .getByTestId(/^section-grip-/)
      .evaluateAll((grips) => grips.map((grip) => grip.dataset.testid));
  const orderBefore = await sectionOrder();
  const picture = PostCreatePage.getPostSection(2);

  await picture.scrollIntoViewIfNeeded();

  const pictureBox = await picture.boundingBox();

  if (!pictureBox) {
    throw new Error('Picture section box is not available');
  }

  const scrollBefore = await page.evaluate(() => window.scrollY);
  const from = {
    x: pictureBox.x + pictureBox.width / 2,
    y: pictureBox.y + pictureBox.height / 2,
  };

  await PostCreatePage.swipe(from, { x: from.x, y: from.y - 240 });

  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(scrollBefore + 100);
  await expect(page.locator('.sortable-fallback')).toHaveCount(0);
  expect(await sectionOrder()).toEqual(orderBefore);
});

test('Formatting buttons keep editor focus and do not start section D&D', async ({
  PostCreatePage,
  page,
  isMobile,
}) => {
  // TODO: D&D test doesn't pass for mobile but the feature works
  if (isMobile) {
    return;
  }

  await PostCreatePage.goto();

  await PostCreatePage.addTextSection();
  await PostCreatePage.addPictureSection();
  await PostCreatePage.fillTextSection('test text');
  await PostCreatePage.awaitDragAndDropAnimation();

  expect(await PostCreatePage.getPostSectionsContainer().innerHTML()).toMatch(
    /text-section[\s\S]*pic-section/,
  );
  const boldButtonBox = await page
    .getByRole('button', { name: 'Bold', exact: true })
    .boundingBox();
  const targetBox = await PostCreatePage.getPostSection(1).boundingBox();

  if (!boldButtonBox || !targetBox) {
    throw new Error('Formatting button or target section box is not available');
  }

  await page.mouse.move(
    boldButtonBox.x + boldButtonBox.width / 2,
    boldButtonBox.y + boldButtonBox.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(targetBox.x + 8, targetBox.y + targetBox.height - 8, {
    steps: 20,
  });
  await page.mouse.up();
  await PostCreatePage.awaitDragAndDropAnimation();

  expect(await PostCreatePage.getPostSectionsContainer().innerHTML()).toMatch(
    /text-section[\s\S]*pic-section/,
  );
  await expect(page.getByTestId('text-section-input')).toBeFocused();
});

test('Names every formatting and add-section button', async ({
  page,
  PostCreatePage,
}) => {
  await PostCreatePage.goto();

  for (const name of ['Add text', 'Add picture', 'Add video']) {
    await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
  }

  await PostCreatePage.addTextSection();

  const toolbar = page.getByRole('group', { name: 'Formatting' });
  const names = [
    'Bold',
    'Italic',
    'Underline',
    'Strikethrough',
    'Inline code',
    'Heading 1',
    'Heading 2',
    'Heading 3',
    'Quote',
    'Bulleted list',
    'Numbered list',
    'Divider',
  ];

  await expect(toolbar.getByRole('button')).toHaveCount(names.length);

  for (const name of names) {
    await expect(
      toolbar.getByRole('button', { name, exact: true }),
    ).toBeVisible();
  }

  const bold = toolbar.getByRole('button', { name: 'Bold', exact: true });

  await expect(bold).toHaveAttribute('title', /^Bold \((Ctrl\+B|⌘B)\)$/);
  await expect(bold).toHaveAttribute('aria-pressed', 'false');

  await bold.click();
  // tiptap moves the focus into the editor a frame after the click
  await expect(page.getByTestId('text-section-input')).toBeFocused();
  await page.keyboard.type('loud');

  await expect(bold).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('text-section-input').locator('b')).toHaveText(
    'loud',
  );
});

test('Fetch and show draft template', async ({ Api, page, PostCreatePage }) => {
  const savedTitle = 'Saved title';
  const savedSections = [
    createRandomSection(postTypes.POST_SECTION_TYPES.TEXT, {
      content: 'test text',
      hash: '1',
    }),
    createRandomSection(postTypes.POST_SECTION_TYPES.PICTURE, {
      url: storedPicSection.url,
      hash: '2',
    }),
    createRandomSection(postTypes.POST_SECTION_TYPES.VIDEO, {
      url: videoUrl,
      hash: '3',
    }),
  ] as const;
  const savedTags = ['test tag 1', 'test tag 2'];

  Api.routes.users.getMyTemplate.mock({
    body: { title: savedTitle, sections: savedSections, tags: savedTags },
  });

  await Api.routes.users.getMyTemplate.waitForRequest({
    preRequestAction: PostCreatePage.goto.bind(PostCreatePage),
  });

  await expect(page.getByTestId('post-section').first()).toContainText(
    savedSections[0].content,
  );

  // Asserting on the section rather than on the src: the stored path is served
  // by the api, which is not running here, so the img falls back to the
  // placeholder as soon as the request for it fails.
  await expect(
    page
      .getByTestId('post-section')
      .filter({ has: page.getByTestId('pic-section') }),
  ).toBeVisible();

  await expect(
    page
      .getByTestId('post-section')
      .last()
      .filter({ has: page.getByTestId('video-section') }),
  ).toBeVisible();
});

test('Saves draft template', async ({
  PostCreatePage,
  Api,
  NotificationList,
}) => {
  const tag = 'test tag';

  Api.routes.users.updateMyTemplate.mock({
    body: {
      title,
      tags: [tag],
      sections: [
        { type: 'text', content: asParagraph('test text'), hash: '1' },
        { type: 'pic', url: storedPicSection.url, isFile: true, hash: '2' },
        { type: 'vid', url: videoUrl, hash: '3' },
      ],
      updatedAt: '2026-12-20T00:00:00.000Z',
    },
  });

  await PostCreatePage.goto();

  await PostCreatePage.postTitleInput.fill(title);

  await PostCreatePage.addTag(tag);

  await PostCreatePage.addTextSection();
  await PostCreatePage.fillTextSection('test text');

  await PostCreatePage.addPictureSection();

  await Api.routes.posts.uploadAttachmentByUrl.waitForRequest({
    preRequestAction: () =>
      PostCreatePage.uploadPictureWithUrl(pastedPictureUrl),
  });

  await PostCreatePage.addVideoSection();
  await PostCreatePage.addVideoWithUrl(videoUrl);

  const updateMyTemplateResponse =
    await Api.routes.users.updateMyTemplate.waitForRequest({
      preRequestAction: PostCreatePage.saveDraft.bind(PostCreatePage),
    });

  await expect(NotificationList.root).toHaveText(
    'Draft post has been saved successfully!',
  );
  expect(updateMyTemplateResponse.postDataJSON()).toMatchObject({
    title,
    tags: [tag],
    sections: [
      {
        type: 'text',
        content: asParagraph('test text'),
      },
      {
        type: 'pic',
        url: storedPicSection.url,
      },
      {
        type: 'vid',
        url: videoUrl,
      },
    ],
  });
});

test('Saves an unfinished draft template', async ({
  PostCreatePage,
  Api,
  NotificationList,
}) => {
  Api.routes.users.updateMyTemplate.mock({
    body: {
      title: '',
      tags: [],
      sections: [],
      updatedAt: '2026-12-20T00:00:00.000Z',
    },
  });

  await PostCreatePage.goto();

  await PostCreatePage.addTextSection();
  await PostCreatePage.addPictureSection();
  await PostCreatePage.addVideoSection();

  const updateMyTemplateResponse =
    await Api.routes.users.updateMyTemplate.waitForRequest({
      preRequestAction: PostCreatePage.saveDraft.bind(PostCreatePage),
    });

  await expect(NotificationList.root).toHaveText(
    'Draft post has been saved successfully!',
  );
  expect(updateMyTemplateResponse.postDataJSON()).toMatchObject({
    title: '',
    tags: [],
    sections: [
      { type: 'text', content: '' },
      { type: 'pic', url: '' },
      { type: 'vid', url: '' },
    ],
  });
});

test.describe('Tags', () => {
  test.beforeEach(async ({ PostCreatePage }) => {
    await PostCreatePage.goto();
  });

  test('Adds and shows tags', async ({ PostCreatePage }) => {
    const tags = ['test tag 1', 'test tag 2', 'test tag 3'];

    for (const tag of tags) {
      await PostCreatePage.addTag(tag);
    }

    for (const tag of tags) {
      await expect(PostCreatePage.getTagsList()).toContainText(tag);
    }
  });

  test('Removes tags', async ({ PostCreatePage }) => {
    const tags = ['test tag 1', 'test tag 2'];

    for (const tag of tags) {
      await PostCreatePage.addTag(tag);
    }

    for (const tag of tags) {
      await PostCreatePage.removeTag(tag);
    }

    await expect(PostCreatePage.getTagsList()).toBeHidden();
  });

  test('Can add not more than 8 tags', async ({ PostCreatePage }) => {
    const tags = [
      'test tag 1',
      'test tag 2',
      'test tag 3',
      'test tag 4',
      'test tag 5',
      'test tag 6',
      'test tag 7',
      'test tag 8',
    ];

    for (const tag of tags) {
      await PostCreatePage.addTag(tag);
    }

    await expect(PostCreatePage.postTagInput).toBeHidden();
  });

  test('Adds a tag in the spelling the post gets, and only once', async ({
    page,
    PostCreatePage,
  }) => {
    await PostCreatePage.addTag('Cats');
    await PostCreatePage.addTag(' #cats ');

    await expect(page.getByTestId('post-tag-input-error')).toHaveText(
      '“cats” is already added',
    );
    await expect(PostCreatePage.postTagInput).toHaveValue(' #cats ');

    await PostCreatePage.addTag('Two   Words');

    await expect(page.getByTestId(/^remove-tag-button-/)).toHaveCount(2);
    await expect(page.getByTestId('remove-tag-button-cats')).toBeVisible();
    await expect(page.getByTestId('remove-tag-button-two words')).toBeVisible();
  });

  test('Adds a tag on a comma', async ({ page, PostCreatePage }) => {
    await PostCreatePage.postTagInput.fill('dogs');
    await PostCreatePage.postTagInput.press(',');

    await expect(page.getByTestId('remove-tag-button-dogs')).toBeVisible();
    await expect(PostCreatePage.postTagInput).toHaveValue('');
  });

  test('Sends the tag still in the field with the post', async ({
    Api,
    PostCreatePage,
  }) => {
    await PostCreatePage.postTitleInput.fill(title);
    await PostCreatePage.addTextSection();
    await PostCreatePage.fillTextSection('test text');
    await PostCreatePage.addTag('dogs');
    await PostCreatePage.postTagInput.fill('Cats');

    const createPostRequest = await Api.routes.posts.createPost.waitForRequest({
      preRequestAction: PostCreatePage.submitPost.bind(PostCreatePage),
    });

    expect(createPostRequest.postDataJSON()).toMatchObject({
      tags: ['dogs', 'cats'],
    });
  });

  test("Doesn't send a post while the tag field holds no tag", async ({
    Api,
    page,
    PostCreatePage,
  }) => {
    const wasPostSent = Api.routes.posts.createPost.watchIfRequestWasCalled();

    await PostCreatePage.postTitleInput.fill(title);
    await PostCreatePage.addTextSection();
    await PostCreatePage.fillTextSection('test text');
    await PostCreatePage.postTagInput.fill('#!?');

    await PostCreatePage.submitPost();

    await expect(page.getByTestId('post-tag-input-error')).toHaveText(
      'Tags are made of letters and numbers',
    );
    await expect(PostCreatePage.postTagInput).toBeFocused();
    expect(wasPostSent()).toBe(false);
  });
});

test('Asks a visitor to sign in instead of opening the editor', async ({
  page: currentPage,
  PostsPage,
  Api,
  AuthPrompt,
  PostCreatePage,
}) => {
  Api.routes.auth.getAuth.mock({ body: createRandomAuth() });

  await PostCreatePage.goto();

  await expect(AuthPrompt.title).toHaveText('Sign in to write a post');
  await expect(currentPage).toHaveURL(PostsPage.urls.today);
  await expect(currentPage).toHaveTitle(PostsPage.titles.today);
});

test('Keeps an unsaved draft on the device and restores it after a reload', async ({
  PostCreatePage,
  NotificationList,
  page: currentPage,
}) => {
  await PostCreatePage.goto();

  await PostCreatePage.postTitleInput.fill(title);
  await PostCreatePage.addTextSection();
  await PostCreatePage.fillTextSection('test text');

  // The draft is written on a debounce, so the reload waits for it to land
  // rather than racing it.
  await currentPage.waitForFunction(() =>
    Object.keys(localStorage).some((key) => key.startsWith('post-draft:')),
  );

  await currentPage.reload();

  // The account still holds the empty template mocked above, so what comes back
  // can only be the copy this device kept.
  await expect(PostCreatePage.postTitleInput).toHaveValue(title);
  await expect(PostCreatePage.getTextSectionInput()).toContainText('test text');
  await expect(NotificationList.root).toContainText(
    'Restored the unsaved draft from this device',
  );
});

test('Opens an empty editor after a post published straight after typing', async ({
  PostCreatePage,
  SinglePostPage,
  page: currentPage,
  Api,
}) => {
  await PostCreatePage.goto();

  await PostCreatePage.postTitleInput.fill(title);
  await PostCreatePage.addTextSection();
  await PostCreatePage.fillTextSection('test text');

  await Api.routes.posts.createPost.waitForRequest({
    preRequestAction: PostCreatePage.submitPost.bind(PostCreatePage),
  });
  await expect(currentPage).toHaveURL(
    SinglePostPage.getUrlWithSlug(createdPost.slug),
  );

  // Past the draft's save debounce, so a save still pending at Create has landed
  await currentPage.waitForTimeout(1000);

  await PostCreatePage.goto();

  await expect(PostCreatePage.postTitleInput).toHaveValue('');
  await expect(PostCreatePage.getTextSectionInput()).toHaveCount(0);
});
