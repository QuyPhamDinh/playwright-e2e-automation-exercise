import {
  selectors,
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
} from '@playwright/test';
import type { Account } from '../api/AccountClient';
import { env } from '../config/env';
import { LoginPage } from '../pages/LoginPage';
import { blockThirdPartyAds } from './network';

type StorageState = Awaited<ReturnType<BrowserContext['storageState']>>;

/** Creates an authenticated storage state using the shared LoginPage object. */
export async function createAuthenticatedStorageState(
  browser: Browser,
  account: Account,
  contextOptions: BrowserContextOptions = {},
): Promise<StorageState> {
  // This helper creates its own context, outside the test runner's `context`
  // fixture that normally applies the configured test ID attribute.
  selectors.setTestIdAttribute('data-qa');
  const context = await browser.newContext({ baseURL: env.uiBaseUrl, ...contextOptions });
  try {
    const page = await context.newPage();
    await blockThirdPartyAds(page);
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(account.email, account.password);
    await loginPage.expectLoggedInAs(account.name);
    return await context.storageState();
  } finally {
    await context.close();
  }
}
