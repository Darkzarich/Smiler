/* eslint-disable no-shadow */
/* eslint-disable playwright/no-conditional-in-test */

import { expect } from '@playwright/test';
import test from './page-objects';
import createRandomAuth from '@factory/auth';

test.beforeEach(async ({ Api }) => {
  Api.routes.auth.getAuth.mock({
    body: createRandomAuth(),
  });

  Api.routes.posts.getToday.mock({
    body: {
      posts: [],
      hasNextPage: false,
    },
  });
});

test.describe('Auth state', () => {
  test('Checks auth status on load and shows an expected state', async ({
    Api,
    PostsPage,
    AuthForm,
    Menu,
  }) => {
    await Api.routes.auth.getAuth.waitForRequest({
      preRequestAction: async () => {
        await PostsPage.goto();
      },
    });

    await Menu.openIfMobile();

    await expect(AuthForm.SignInForm).toBeVisible();
  });

  test('Shows auth-ed user menu', async ({
    Api,
    PostsPage,
    CurrentUser,
    Menu,
  }) => {
    const auth = createRandomAuth({
      isAuth: true,
    });

    Api.routes.auth.getAuth.mock({
      body: auth,
    });

    await PostsPage.goto();

    await Menu.openIfMobile();

    await expect(CurrentUser.login).toContainText(auth.login);
    await expect(CurrentUser.rating).toContainText(auth.rating.toString());
    await expect(CurrentUser.followersAmount).toContainText(
      auth.followersAmount.toString(),
    );
    await expect(Menu.createPostBtn).toBeVisible();
  });

  test('Shows not auth-ed state in the user menu on logout', async ({
    Api,
    PostsPage,
    Menu,
    CurrentUser,
    AuthForm,
  }) => {
    Api.routes.auth.getAuth.mock({
      body: createRandomAuth({
        isAuth: true,
      }),
    });

    Api.routes.auth.logout.mock({
      body: {
        ok: true,
      },
    });

    await PostsPage.goto();

    await Menu.openIfMobile();

    await Api.routes.auth.logout.waitForRequest({
      preRequestAction: CurrentUser.clickLogoutBtn.bind(CurrentUser),
    });

    await expect(CurrentUser.login).toBeHidden();
    await expect(CurrentUser.rating).toBeHidden();
    await expect(CurrentUser.followersAmount).toBeHidden();
    await expect(Menu.createPostBtn).toBeHidden();
    await expect(AuthForm.SignUpForm).toBeHidden();
    await expect(AuthForm.SignInForm).toBeVisible();
  });
});

test.describe('Sign In and Sign Up requests', () => {
  test('Gives browsers and password managers the right field hints', async ({
    PostsPage,
    Menu,
    AuthForm,
  }) => {
    await PostsPage.goto();
    await Menu.openIfMobile();

    await expect(AuthForm.signInEmail).toHaveAttribute('type', 'email');
    await expect(AuthForm.signInEmail).toHaveAttribute(
      'autocomplete',
      'username',
    );
    await expect(AuthForm.signInPassword).toHaveAttribute(
      'autocomplete',
      'current-password',
    );

    await AuthForm.toggleAuthFormMode();

    await expect(AuthForm.signUpEmail).toHaveAttribute('type', 'email');
    await expect(AuthForm.signUpEmail).toHaveAttribute('autocomplete', 'email');
    await expect(AuthForm.signUpLogin).toHaveAttribute(
      'autocomplete',
      'username',
    );
    await expect(AuthForm.signUpPassword).toHaveAttribute(
      'autocomplete',
      'new-password',
    );
    await expect(AuthForm.signUpConfirm).toHaveAttribute(
      'autocomplete',
      'new-password',
    );
  });

  test('Fills Sign In form and sends an expected request body', async ({
    Api,
    PostsPage,
    Menu,
    AuthForm,
  }) => {
    await PostsPage.goto();

    const formData = {
      email: 'test@gmail.com',
      password: '123456',
    };

    await Menu.openIfMobile();

    await AuthForm.signInEmail.fill(formData.email);
    await AuthForm.signInPassword.fill(formData.password);

    const authResponse = await Api.routes.auth.signIn.waitForRequest({
      preRequestAction: AuthForm.clickSignInBtn.bind(AuthForm),
    });

    expect(authResponse.postDataJSON()).toEqual(formData);
  });

  test('Fills Sign Up form and sends an expected request body', async ({
    Api,
    PostsPage,
    Menu,
    AuthForm,
  }) => {
    await PostsPage.goto();

    const formData = {
      email: 'test@gmail.com',
      login: 'test',
      password: '123456',
    };

    await Menu.openIfMobile();

    await AuthForm.toggleAuthFormMode();

    await AuthForm.signUpEmail.fill(formData.email);
    await AuthForm.signUpLogin.fill(formData.login);
    await AuthForm.signUpPassword.fill(formData.password);
    await AuthForm.signUpConfirm.fill(formData.password);

    const createUserResponse = await Api.routes.auth.signUp.waitForRequest({
      preRequestAction: AuthForm.clickSignUpBtn.bind(AuthForm),
    });

    expect(createUserResponse.postDataJSON()).toEqual({
      ...formData,
      confirm: formData.password,
    });
  });

  test('Submits the Sign In form on Enter, keeping the credentials out of the URL', async ({
    Api,
    PostsPage,
    Menu,
    AuthForm,
    page,
  }) => {
    await PostsPage.goto();

    const formData = {
      email: 'test@gmail.com',
      password: '123456',
    };

    await Menu.openIfMobile();

    await AuthForm.signInEmail.fill(formData.email);
    await AuthForm.signInPassword.fill(formData.password);

    const authResponse = await Api.routes.auth.signIn.waitForRequest({
      preRequestAction: AuthForm.pressEnterInSignInPassword.bind(AuthForm),
    });

    expect(authResponse.postDataJSON()).toEqual(formData);
    // Submission has to stay handled: a form left to submit natively reloads
    // the page with every field, the password included, in the query string
    expect(page.url()).not.toContain(formData.password);
  });

  test('Submits the Sign Up form on Enter, keeping the credentials out of the URL', async ({
    Api,
    PostsPage,
    Menu,
    AuthForm,
    page,
  }) => {
    await PostsPage.goto();

    const formData = {
      email: 'test@gmail.com',
      login: 'test',
      password: '123456',
    };

    await Menu.openIfMobile();

    await AuthForm.toggleAuthFormMode();

    await AuthForm.signUpEmail.fill(formData.email);
    await AuthForm.signUpLogin.fill(formData.login);
    await AuthForm.signUpPassword.fill(formData.password);
    await AuthForm.signUpConfirm.fill(formData.password);

    const createUserResponse = await Api.routes.auth.signUp.waitForRequest({
      preRequestAction: AuthForm.pressEnterInSignUpConfirm.bind(AuthForm),
    });

    expect(createUserResponse.postDataJSON()).toEqual({
      ...formData,
      confirm: formData.password,
    });
    expect(page.url()).not.toContain(formData.password);
  });
});

test.describe('Sign In validation', () => {
  test.beforeEach(async ({ PostsPage, Menu }) => {
    await PostsPage.goto();
    await Menu.openIfMobile();
  });

  test.afterEach(async ({ AuthForm }) => {
    // A validation error never disables the submit button: pressing it shows what is missing
    await expect(AuthForm.signInSubmitBtn).toBeEnabled();
  });

  test('Shows every error and sends nothing when submitted empty', async ({
    AuthForm,
    Api,
  }) => {
    const wasSignInSent = Api.routes.auth.signIn.watchIfRequestWasCalled();

    await AuthForm.clickSignInBtn();

    await expect(AuthForm.signInEmailError).toHaveText("Email can't be empty");
    await expect(AuthForm.signInPasswordError).toHaveText(
      "Password can't be empty",
    );
    await expect(AuthForm.signInEmail).toBeFocused();
    expect(wasSignInSent()).toBe(false);
  });

  test('Focuses the first field with an error on submit', async ({
    AuthForm,
  }) => {
    await AuthForm.signInEmail.fill('test@example.com');

    await AuthForm.clickSignInBtn();

    await expect(AuthForm.signInEmailError).toBeHidden();
    await expect(AuthForm.signInPassword).toBeFocused();
  });

  test('Shows no validation errors by default', async ({ AuthForm }) => {
    await expect(AuthForm.signInEmailError).toBeHidden();

    await expect(AuthForm.signInPasswordError).toBeHidden();
  });

  test('Errors on not a valid email only after blur', async ({ AuthForm }) => {
    await AuthForm.signInEmail.fill('1234');

    await expect(AuthForm.signInEmailError).toBeHidden();

    await AuthForm.signInEmail.blur();

    await expect(AuthForm.signInEmailError).toContainText('Email is not valid');
  });

  test("Shows the app's invalid-email error when submitted with Enter", async ({
    AuthForm,
  }) => {
    await AuthForm.signInEmail.fill('1234');

    await expect(AuthForm.signInEmailError).toBeHidden();
    await expect(AuthForm.signInEmail).toHaveAttribute('type', 'email');

    await AuthForm.signInEmail.press('Enter');

    await expect(AuthForm.signInEmailError).toContainText('Email is not valid');
  });

  test('Errors on emptied after entering email', async ({ AuthForm }) => {
    await AuthForm.signInEmail.fill('1234');
    await AuthForm.signInEmail.clear();
    await AuthForm.signInEmail.blur();

    await expect(AuthForm.signInEmailError).toContainText(
      "Email can't be empty",
    );
  });

  test('Allows an existing-account password under 6 characters', async ({
    Api,
    AuthForm,
  }) => {
    await AuthForm.signInEmail.fill('test@example.com');
    await AuthForm.signInPassword.fill('1234');

    await expect(AuthForm.signInPasswordError).toBeHidden();

    const request = await Api.routes.auth.signIn.waitForRequest({
      preRequestAction: AuthForm.clickSignInBtn.bind(AuthForm),
    });

    expect(request.postDataJSON()).toEqual({
      email: 'test@example.com',
      password: '1234',
    });
  });

  test('Errors on emptied after entering password', async ({ AuthForm }) => {
    await AuthForm.signInPassword.fill('1234');
    await AuthForm.signInPassword.clear();
    await AuthForm.signInPassword.blur();

    await expect(AuthForm.signInPasswordError).toContainText(
      "Password can't be empty",
    );
  });
});

test.describe('Sign Up validation', () => {
  test.beforeEach(async ({ PostsPage, Menu, AuthForm }) => {
    await PostsPage.goto();
    await Menu.openIfMobile();

    await AuthForm.toggleAuthFormMode();
  });

  test.afterEach(async ({ AuthForm }) => {
    // A validation error never disables the submit button: pressing it shows what is missing
    await expect(AuthForm.signUpSubmitBtn).toBeEnabled();
  });

  test('Shows every error and sends nothing when submitted empty', async ({
    AuthForm,
    Api,
  }) => {
    const wasSignUpSent = Api.routes.auth.signUp.watchIfRequestWasCalled();

    await AuthForm.clickSignUpBtn();

    await expect(AuthForm.signUpEmailError).toHaveText("Email can't be empty");
    await expect(AuthForm.signUpLoginError).toHaveText("Login can't be empty");
    await expect(AuthForm.signUpPasswordError).toHaveText(
      "Password can't be empty",
    );
    await expect(AuthForm.signUpConfirmError).toHaveText('Repeat the password');
    await expect(AuthForm.signUpEmail).toBeFocused();
    expect(wasSignUpSent()).toBe(false);
  });

  test('Focuses the first field with an error on submit', async ({
    AuthForm,
  }) => {
    await AuthForm.signUpEmail.fill('test@example.com');

    await AuthForm.clickSignUpBtn();

    await expect(AuthForm.signUpLogin).toBeFocused();
  });

  test('Shows no validation errors by default', async ({ AuthForm }) => {
    await expect(AuthForm.signUpEmailError).toBeHidden();
    await expect(AuthForm.signUpLoginError).toBeHidden();
    await expect(AuthForm.signUpPasswordError).toBeHidden();
    await expect(AuthForm.signUpConfirmError).toBeHidden();
  });

  test('Errors on not a valid email only after blur', async ({ AuthForm }) => {
    await AuthForm.signUpEmail.fill('1234');

    await expect(AuthForm.signUpEmailError).toBeHidden();

    await AuthForm.signUpEmail.blur();

    await expect(AuthForm.signUpEmailError).toContainText('Email is not valid');
  });

  test('Errors on emptied after entering email', async ({ AuthForm }) => {
    await AuthForm.signUpEmail.fill('1234');
    await AuthForm.signUpEmail.clear();
    await AuthForm.signUpEmail.blur();

    await expect(AuthForm.signUpEmailError).toContainText(
      "Email can't be empty",
    );
  });

  test('Errors if login length is not minimum 3', async ({ AuthForm }) => {
    await AuthForm.signUpLogin.fill('te');
    await AuthForm.signUpLogin.blur();

    await expect(AuthForm.signUpLoginError).toContainText(
      'Login length must be 3-15',
    );
  });

  test('Errors if login length is over 15', async ({ AuthForm }) => {
    await AuthForm.signUpLogin.fill('1234567890123456');
    await AuthForm.signUpLogin.blur();

    await expect(AuthForm.signUpLoginError).toContainText(
      'Login length must be 3-15',
    );
  });

  test('Allows a login of 15 characters', async ({ AuthForm }) => {
    await AuthForm.signUpLogin.fill('123456789012345');
    await AuthForm.signUpLogin.blur();

    await expect(AuthForm.signUpLoginError).toBeHidden();
  });

  test('Errors if password length is not minimum 6', async ({ AuthForm }) => {
    await AuthForm.signUpPassword.fill('1234');
    await AuthForm.signUpPassword.blur();

    await expect(AuthForm.signUpPasswordError).toContainText(
      'Password length must be minimum 6',
    );
  });

  test('Errors on emptied after entering password', async ({ AuthForm }) => {
    await AuthForm.signUpPassword.fill('1234');
    await AuthForm.signUpPassword.clear();
    await AuthForm.signUpPassword.blur();

    await expect(AuthForm.signUpPasswordError).toContainText(
      "Password can't be empty",
    );
  });

  test('Errors if the repeated password is too short', async ({ AuthForm }) => {
    await AuthForm.signUpConfirm.fill('1234');
    await AuthForm.signUpConfirm.blur();

    await expect(AuthForm.signUpConfirmError).toContainText(
      'That password is too short',
    );
  });

  test('Errors on emptied after entering confirm', async ({ AuthForm }) => {
    await AuthForm.signUpConfirm.fill('1234');
    await AuthForm.signUpConfirm.clear();
    await AuthForm.signUpConfirm.blur();

    await expect(AuthForm.signUpConfirmError).toContainText(
      'Repeat the password',
    );
  });

  test('Errors if password and confirm are not equal', async ({ AuthForm }) => {
    await AuthForm.signUpPassword.fill('123456');
    await AuthForm.signUpConfirm.fill('abcdef');
    await AuthForm.signUpConfirm.blur();

    await expect(AuthForm.signUpConfirmError).toContainText(
      "The passwords don't match",
    );
  });
});

test.describe('Refused by the server', () => {
  test.beforeEach(async ({ PostsPage, Menu }) => {
    await PostsPage.goto();
    await Menu.openIfMobile();
  });

  test('Keeps the email after a wrong password and says why under the password', async ({
    Api,
    AuthForm,
    NotificationList,
  }) => {
    Api.routes.auth.signIn.mock({
      status: 401,
      body: {
        error: { code: 'Unauthorized', message: 'Invalid email or password' },
      },
    });

    await AuthForm.signInEmail.fill('test@gmail.com');
    await AuthForm.signInPassword.fill('wrong-password');

    await Api.routes.auth.signIn.waitForRequest({
      preRequestAction: AuthForm.clickSignInBtn.bind(AuthForm),
    });

    await expect(AuthForm.signInPasswordError).toHaveText(
      'Invalid email or password',
    );
    await expect(AuthForm.signInEmail).toHaveValue('test@gmail.com');
    await expect(AuthForm.signInEmailError).toBeHidden();
    await expect(AuthForm.signInPassword).toHaveValue('');
    await expect(AuthForm.signInPassword).toBeFocused();
    await expect(NotificationList.root).not.toContainText(
      'Invalid email or password',
    );
  });

  test('Keeps every field after a taken login, says so under the login until it changes', async ({
    Api,
    AuthForm,
    NotificationList,
  }) => {
    const message = 'This login is already taken';

    Api.routes.auth.signUp.mock({
      status: 409,
      body: {
        error: {
          code: 'Conflict',
          message,
          details: [{ path: 'login', message }],
        },
      },
    });

    await AuthForm.toggleAuthFormMode();

    await AuthForm.signUpEmail.fill('test@gmail.com');
    await AuthForm.signUpLogin.fill('taken');
    await AuthForm.signUpPassword.fill('123456');
    await AuthForm.signUpConfirm.fill('123456');

    await Api.routes.auth.signUp.waitForRequest({
      preRequestAction: AuthForm.clickSignUpBtn.bind(AuthForm),
    });

    await expect(AuthForm.signUpLoginError).toHaveText(message);
    await expect(AuthForm.signUpLogin).toBeFocused();
    await expect(AuthForm.signUpEmail).toHaveValue('test@gmail.com');
    await expect(AuthForm.signUpLogin).toHaveValue('taken');
    await expect(AuthForm.signUpPassword).toHaveValue('123456');
    await expect(AuthForm.signUpConfirm).toHaveValue('123456');
    await expect(AuthForm.signUpEmailError).toBeHidden();
    await expect(AuthForm.signUpPasswordError).toBeHidden();
    await expect(AuthForm.signUpConfirmError).toBeHidden();
    await expect(NotificationList.root).not.toContainText(message);

    await AuthForm.signUpLogin.fill('taken2');

    await expect(AuthForm.signUpLoginError).toBeHidden();
  });

  test('Keeps the form and shows a failure that names no field above the button', async ({
    Api,
    AuthForm,
    NotificationList,
  }) => {
    Api.routes.auth.signIn.mock({
      status: 500,
      body: { error: { message: 'Something went wrong' } },
    });

    await AuthForm.signInEmail.fill('test@gmail.com');
    await AuthForm.signInPassword.fill('123456');

    await Api.routes.auth.signIn.waitForRequest({
      preRequestAction: AuthForm.clickSignInBtn.bind(AuthForm),
    });

    await expect(AuthForm.signInFormError).toHaveText('Something went wrong');
    await expect(AuthForm.signInEmail).toHaveValue('test@gmail.com');
    await expect(AuthForm.signInPassword).toHaveValue('123456');
    await expect(AuthForm.signInEmailError).toBeHidden();
    await expect(AuthForm.signInPasswordError).toBeHidden();
    await expect(NotificationList.root).not.toContainText(
      'Something went wrong',
    );
  });
});
