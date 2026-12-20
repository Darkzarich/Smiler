/* eslint-disable no-await-in-loop */

import { expect, type Locator, type Page } from '@playwright/test';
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

test('Redirects to 404 page if page does not exist', async ({
  page: currentPage,
  NotFoundPage,
}) => {
  await currentPage.goto('100-percent/not/existing/page');

  await expect(currentPage).toHaveURL(NotFoundPage.url);
  await expect(currentPage).toHaveTitle(NotFoundPage.title);
});

test.describe('Header between phone and desktop widths', () => {
  test.beforeEach(async ({ Api }) => {
    Api.routes.auth.getAuth.mock({
      body: createRandomAuth({ isAuth: true }),
    });

    Api.routes.posts.getToday.mock({
      body: { posts: [], hasNextPage: false },
    });
  });

  for (const { width, inlineNav } of [
    { width: 768, inlineNav: false },
    { width: 820, inlineNav: false },
    { width: 900, inlineNav: true },
    { width: 1000, inlineNav: true },
  ]) {
    test(`Fits a ${width}px wide window without wrapping the nav`, async ({
      page,
      PostsPage,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await PostsPage.goto(PostsPage.urls.today);

      const header = page.locator('header');

      await expect(header.getByRole('img', { name: 'avatar' })).toBeVisible();
      await expect(header.getByTestId('mobile-menu')).toBeVisible({
        visible: !inlineNav,
      });
      await expect(header.getByTestId('today-link')).toBeVisible({
        visible: inlineNav,
      });

      const layout = await header.evaluate((el) => ({
        pastRightEdge: [...el.querySelectorAll('*')]
          .filter((child) => child.getBoundingClientRect().right > innerWidth)
          .map((child) => child.outerHTML.slice(0, 80)),
        // A text range gives one rect per line the label takes
        wrappedLinks: [...el.querySelectorAll('nav a')]
          .filter((link) => {
            const range = document.createRange();

            range.selectNodeContents(link);

            return range.getClientRects().length > 1;
          })
          .map((link) => link.textContent?.trim()),
      }));

      expect(layout).toEqual({ pastRightEdge: [], wrappedLinks: [] });
    });
  }
});

test.describe('Sign in from the header', () => {
  test.beforeEach(async ({ Api }) => {
    Api.routes.posts.getToday.mock({
      body: { posts: [], hasNextPage: false },
    });
  });

  test('Opens the sign-in prompt from the phone header', async ({
    page,
    Api,
    PostsPage,
    AuthPrompt,
    isMobile,
  }) => {
    // eslint-disable-next-line playwright/no-skipped-test
    test.skip(!isMobile, 'From 600px up the sidebar has the sign-in form');

    await Api.routes.auth.signIn.mock({
      body: createRandomAuth({ isAuth: true }),
    });

    await PostsPage.goto(PostsPage.urls.today);

    const header = page.locator('header');
    const signInBtn = header.getByTestId('header-sign-in');

    await signInBtn.click();

    await expect(AuthPrompt.title).toHaveText('Sign in');
    await expect(AuthPrompt.panel).not.toContainText('You need an account');
    await expect(AuthPrompt.SignInForm).toBeVisible();
    await expect(
      AuthPrompt.panel.getByTestId('signin-form-header'),
    ).toBeHidden();

    await AuthPrompt.panel.getByTestId('user-form-mode-toggler').click();

    await expect(AuthPrompt.title).toHaveText('Create an account');
    await expect(AuthPrompt.SignUpForm).toBeVisible();
    await expect(
      AuthPrompt.panel.getByTestId('signup-form-header'),
    ).toBeHidden();

    await AuthPrompt.panel.getByTestId('user-form-mode-toggler').click();

    await AuthPrompt.signIn();

    await expect(AuthPrompt.panel).toBeHidden();
    await expect(signInBtn).toBeHidden();
    await expect(header.getByRole('img', { name: 'avatar' })).toBeVisible();
  });

  test('Leaves signing in to the sidebar from 600px up', async ({
    page,
    PostsPage,
  }) => {
    await page.setViewportSize({ width: 600, height: 900 });
    await PostsPage.goto(PostsPage.urls.today);

    await expect(page.getByTestId('signin-form')).toBeVisible();
    await expect(page.getByTestId('signin-form-header')).toHaveText('Sign in');
    await expect(page.getByTestId('header-sign-in')).toBeHidden();
  });
});

test.describe('Page gutter between phone and desktop widths', () => {
  test.beforeEach(async ({ Api }) => {
    Api.routes.posts.getToday.mock({
      body: { posts: [createRandomPost()], hasNextPage: false },
    });
  });

  for (const width of [600, 768, 1024, 1110]) {
    test(`Keeps the page off the edges of a ${width}px wide window`, async ({
      page,
      PostsPage,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await PostsPage.goto(PostsPage.urls.today);
      await expect(page.getByTestId('signin-form')).toBeVisible();

      const gaps = await page
        .locator('main')
        .locator('..')
        .evaluate((row) => {
          const boxes = [...row.querySelectorAll('*')]
            .map((el) => el.getBoundingClientRect())
            .filter((box) => box.width > 0);

          return {
            left: Math.min(...boxes.map((box) => box.left)),
            right:
              document.documentElement.clientWidth -
              Math.max(...boxes.map((box) => box.right)),
          };
        });

      expect(gaps.left).toBeGreaterThanOrEqual(16);
      expect(gaps.right).toBeGreaterThanOrEqual(16);
    });
  }
});

test.describe('One card column on every page', () => {
  const posts = [
    createRandomPost({ rating: 12345 }),
    ...Array.from({ length: 5 }, () => createRandomPost()),
  ];

  const edgesOf = async (locator: Locator) => {
    await expect(locator).toBeVisible();

    return locator.evaluate((el) => {
      const box = el.getBoundingClientRect();

      return { left: Math.round(box.left), right: Math.round(box.right) };
    });
  };

  test.beforeEach(async ({ Api }) => {
    Api.routes.posts.getToday.mock({
      body: { posts, hasNextPage: false },
    });

    Api.routes.posts.getPostBySlug.mock({ body: posts[1] });

    Api.routes.comments.getComments.mock({
      body: { comments: [createRandomComment()], hasNextPage: false },
    });
  });

  for (const width of [768, 1366]) {
    test(`Lines up posts, comments and the 404 page at ${width}px`, async ({
      page,
      PostsPage,
      SinglePostPage,
      NotFoundPage,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await PostsPage.goto(PostsPage.urls.today);

      const column = await edgesOf(page.locator('.post__main').first());

      await SinglePostPage.goto(posts[1].slug);

      expect(await edgesOf(page.locator('.post__main'))).toEqual(column);
      expect(await edgesOf(page.getByTestId('new-comment-form'))).toEqual(
        column,
      );
      expect(
        await edgesOf(page.locator('.comment-item__content').first()),
      ).toEqual(column);

      await page.goto(NotFoundPage.url);

      expect(await edgesOf(page.locator('.not-found'))).toEqual(column);
    });
  }

  test('Keeps a five-digit rating inside the vote column', async ({
    page,
    PostsPage,
  }) => {
    await page.setViewportSize({ width: 600, height: 900 });
    await PostsPage.goto(PostsPage.urls.today);

    const rating = page.getByTestId(`post-${posts[0]._id}-rating`);
    const ratingEdges = await edgesOf(rating);
    const columnEdges = await edgesOf(rating.locator('..'));
    const cardEdges = await edgesOf(page.locator('.post__main').first());

    expect(ratingEdges.left).toBeGreaterThanOrEqual(columnEdges.left);
    expect(ratingEdges.right).toBeLessThanOrEqual(cardEdges.left);
  });

  test('Keeps the sidebar in view down a long page', async ({
    page,
    PostsPage,
  }) => {
    await page.setViewportSize({ width: 1366, height: 860 });
    await PostsPage.goto(PostsPage.urls.today);
    await expect(page.getByTestId('signin-form')).toBeVisible();

    await page.evaluate(() => window.scrollTo(0, 2000));
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(1000);

    await expect(page.getByTestId('signin-form')).toBeInViewport({ ratio: 1 });
  });
});

test.describe('Cards on a phone', () => {
  const post = createRandomPost();

  test.beforeEach(async ({ Api, isMobile }) => {
    // eslint-disable-next-line playwright/no-skipped-test
    test.skip(!isMobile, 'Cards run edge to edge on narrow screens only');

    Api.routes.auth.getAuth.mock({
      body: createRandomAuth({ isAuth: true }),
    });

    Api.routes.posts.getPostBySlug.mock({ body: post });

    Api.routes.comments.getComments.mock({
      body: { comments: [createRandomComment()], hasNextPage: false },
    });
  });

  test('Keeps the post form off the screen edges', async ({
    page,
    PostCreatePage,
  }) => {
    await PostCreatePage.goto();

    const { width } = page.viewportSize()!;

    for (const control of [
      PostCreatePage.postTitleInput,
      PostCreatePage.postTagInput,
      page.getByTestId('create-post-button'),
      page.getByTestId('save-draft-button'),
    ]) {
      await expect(control).toBeVisible();

      const box = (await control.boundingBox())!;

      expect(box.x).toBeGreaterThanOrEqual(16);
      expect(box.x + box.width).toBeLessThanOrEqual(width - 16);
    }
  });

  test('Squares the corners of comments that run edge to edge', async ({
    page,
    SinglePostPage,
  }) => {
    await SinglePostPage.goto(post.slug);

    const comment = page.locator('.comment-item__content').first();

    await expect(comment).toBeVisible();
    await expect(comment).toHaveCSS('border-radius', '0px');
  });
});

test.describe('A notch and the home indicator', () => {
  type Insets = { top: number; bottom: number; left: number; right: number };

  // An iPhone's safe areas, which only Chromium can emulate
  const setSafeAreaInsets = async (page: Page, insets: Insets) => {
    const cdp = await page.context().newCDPSession(page);

    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets });
  };

  test.beforeEach(async ({ Api, isMobile }) => {
    // eslint-disable-next-line playwright/no-skipped-test
    test.skip(!isMobile, 'Only phones have a notch');

    Api.routes.posts.getToday.mock({
      body: { posts: [], hasNextPage: false },
    });
  });

  test('Keeps the header, the bottom sheet and the footer clear of them in portrait', async ({
    page,
    PostsPage,
    AuthPrompt,
  }) => {
    const insets = { top: 47, bottom: 34, left: 0, right: 0 };

    await setSafeAreaInsets(page, insets);
    await PostsPage.goto(PostsPage.urls.today);

    const { height } = page.viewportSize()!;
    const signInBtn = page.getByTestId('header-sign-in');

    await expect(signInBtn).toBeVisible();
    expect((await signInBtn.boundingBox())!.y).toBeGreaterThanOrEqual(
      insets.top,
    );

    const gitHubLink = page.getByRole('link', { name: 'GitHub' });

    await gitHubLink.scrollIntoViewIfNeeded();
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );

    const gitHubBox = (await gitHubLink.boundingBox())!;

    expect(gitHubBox.y + gitHubBox.height).toBeLessThanOrEqual(
      height - insets.bottom,
    );

    await signInBtn.click();
    await expect(AuthPrompt.panel).toBeVisible();

    const lastButton = AuthPrompt.panel.getByRole('button').last();

    await expect(async () => {
      const box = (await lastButton.boundingBox())!;

      expect(box.y + box.height).toBeLessThanOrEqual(height - insets.bottom);
    }).toPass();
  });

  test('Keeps the header and the menu clear of them in landscape', async ({
    page,
    PostsPage,
  }) => {
    const insets = { top: 0, bottom: 21, left: 47, right: 47 };

    await page.setViewportSize({ width: 851, height: 393 });
    await setSafeAreaInsets(page, insets);
    await PostsPage.goto(PostsPage.urls.today);

    const { width } = page.viewportSize()!;
    const menuBtn = page.getByTestId('mobile-menu');

    await expect(menuBtn).toBeVisible();
    expect((await menuBtn.boundingBox())!.x).toBeGreaterThanOrEqual(
      insets.left,
    );

    await menuBtn.click();

    const menu = page.getByTestId('mobile-menu-dialog');

    await expect(menu).toBeVisible();

    // A menu row spans the drawer, so it is the row's content that must clear
    // them. Retried, as the drawer slides in from the left
    await expect(async () => {
      for (const control of [
        menu.getByRole('link').first(),
        menu.getByRole('button', { name: 'Close menu' }),
        menu.getByRole('link', { name: 'Today' }),
      ]) {
        const { left, right } = await control.evaluate((el) => {
          const range = document.createRange();

          range.selectNodeContents(el);

          return range.getBoundingClientRect();
        });

        expect(left).toBeGreaterThanOrEqual(insets.left);
        expect(right).toBeLessThanOrEqual(width - insets.right);
      }
    }).toPass();
  });
});

test.describe('Mobile menu', () => {
  const auth = createRandomAuth({ isAuth: true });

  test.beforeEach(async ({ Api, isMobile }) => {
    // eslint-disable-next-line playwright/no-skipped-test
    test.skip(!isMobile, 'The menu replaces the nav on narrow screens only');

    Api.routes.auth.getAuth.mock({ body: auth });

    Api.routes.posts.getToday.mock({
      body: { posts: [], hasNextPage: false },
    });

    Api.routes.posts.getPosts.mock({
      body: { posts: [], hasNextPage: false },
    });

    Api.routes.users.getUserProfile.mock({
      body: createRandomProfile(),
    });
  });

  test('Closes after a link to a page of the same kind', async ({
    page,
    ProfilePage,
    Menu,
  }) => {
    await ProfilePage.goto('someone-else');
    await Menu.openIfMobile();

    await Menu.mobileMenu.getByTestId('user-login').click();

    await expect(page).toHaveURL(ProfilePage.getUrlWithLogin(auth.login));
    await expect(Menu.mobileMenu).toBeHidden();
  });

  test('Closes after a link to the page already shown', async ({
    PostsPage,
    Menu,
  }) => {
    await PostsPage.goto(PostsPage.urls.today);
    await Menu.openIfMobile();

    await Menu.mobileMenu.getByTestId('today-link').click();

    await expect(Menu.mobileMenu).toBeHidden();
  });

  test('Takes focus while open and closes on Escape', async ({
    page,
    PostsPage,
    Menu,
  }) => {
    await PostsPage.goto(PostsPage.urls.today);
    await Menu.openIfMobile();

    await expect(Menu.mobileMenu).toHaveRole('dialog');

    const closeBtn = Menu.mobileMenu.getByRole('button', {
      name: 'Close menu',
    });

    await expect(closeBtn).toBeFocused();

    const homeLink = Menu.mobileMenu.getByRole('link', { name: 'Home' });

    await page.keyboard.press('Shift+Tab');
    await expect(homeLink).toBeFocused();

    // Shift+Tab from the first control wraps to the last, never behind the menu
    await page.keyboard.press('Shift+Tab');
    await expect(Menu.mobileMenu.locator(':focus')).toHaveCount(1);
    await expect(homeLink).not.toBeFocused();
    await expect(closeBtn).not.toBeFocused();

    await page.keyboard.press('Tab');
    await expect(homeLink).toBeFocused();

    await page.keyboard.press('Escape');

    await expect(Menu.mobileMenu).toBeHidden();
    await expect(Menu.mobileMenuBtn).toBeFocused();
  });

  test('Opens as a drawer from 600px, listing the links in the header order', async ({
    page,
    PostsPage,
    Menu,
  }) => {
    await page.setViewportSize({ width: 820, height: 1180 });
    await PostsPage.goto(PostsPage.urls.today);
    await Menu.openIfMobile();

    await expect(async () => {
      const box = (await Menu.mobileMenu.boundingBox())!;

      expect(box.x).toBe(0);
      expect(box.width).toBeLessThanOrEqual(400);
    }).toPass();

    await expect(
      Menu.mobileMenu.getByRole('navigation').getByRole('link'),
    ).toHaveText([
      'Today',
      'All',
      'Trending',
      'Top this week',
      'New',
      'My feed',
    ]);

    await page
      .getByTestId('mobile-menu-backdrop')
      .click({ position: { x: 700, y: 600 } });

    await expect(Menu.mobileMenu).toBeHidden();
    await expect(Menu.mobileMenuBtn).toBeFocused();
  });
});

test.describe('Notifications', () => {
  test('Shows a notification under the header, leaving the header usable', async ({
    page,
    PostsPage,
    Api,
    isMobile,
  }) => {
    Api.routes.auth.getAuth.mock({
      status: 500,
      body: { error: { message: 'Something went wrong' } },
    });
    Api.routes.posts.getToday.mock({
      body: { posts: [], hasNextPage: false },
    });

    await PostsPage.goto(PostsPage.urls.today);

    const notification = page.getByRole('alert');

    await expect(notification).toHaveText('Something went wrong');

    const headerBottom = await page
      .locator('header')
      .evaluate((el) => el.getBoundingClientRect().bottom);

    await expect(async () => {
      const box = (await notification.boundingBox())!;

      expect(box.y).toBe(headerBottom);
    }).toPass();

    for (const control of [
      page.getByTestId(isMobile ? 'mobile-menu' : 'today-link'),
      page.getByTestId('header-search-button'),
    ]) {
      await control.click({ trial: true, timeout: 2000 });
    }
  });
});
