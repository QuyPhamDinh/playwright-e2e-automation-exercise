import { test } from '../../src/fixtures';

test(
  'creates an account through API and logs in through the UI',
  {
    tag: ['@ui', '@smoke', '@cross-browser'],
  },
  async ({ account, loginPage }) => {
    await loginPage.goto();
    await loginPage.login(account.email, account.password);
    await loginPage.expectLoggedInAs(account.name);
    await loginPage.expectLogoutVisible();
  },
);
