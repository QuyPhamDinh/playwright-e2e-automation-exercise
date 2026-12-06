import { expect, mergeTests, type BrowserContext } from '@playwright/test';
import { AccountClient, AccountCreationError, type Account } from '../api/AccountClient';
import { env } from '../config/env';
import { buildAccount } from '../data/accountFactory';
import { pageFixtures } from './pageFixtures';
import { apiFixtures } from './apiFixtures';
import { blockThirdPartyAds } from '../utils/network';

type AuthTestFixtures = {
  account: Account;
};

type AuthWorkerFixtures = {
  workerAccount: Account;
  authenticatedStorageState: Awaited<ReturnType<BrowserContext['storageState']>>;
};

const composedFixtures = mergeTests(apiFixtures, pageFixtures);

export const authFixtures = composedFixtures.extend<AuthTestFixtures, AuthWorkerFixtures>({
  account: async ({ workerAccount }, use) => use(workerAccount),

  storageState: async ({ authenticatedStorageState }, use) => {
    await use(authenticatedStorageState);
  },

  workerAccount: [async ({ playwright }, use) => {
    const request = await playwright.request.newContext({
      baseURL: env.apiBaseUrl,
      extraHTTPHeaders: { Accept: 'application/json' },
    });
    const account = buildAccount();
    const client = new AccountClient(request);
    let setupSucceeded = false;
    let cleanupRequired = false;

    try {
      try {
        await client.create(account);
        setupSucceeded = true;
        await use(account);
      } catch (error: unknown) {
        cleanupRequired =
          !(error instanceof AccountCreationError) || error.cleanupRequired;
        throw error;
      }
    } finally {
      try {
        if (setupSucceeded) {
          await client.delete(account);
        } else if (cleanupRequired) {
          await client.deleteIfExists(account);
        }
      } finally {
        await request.dispose();
      }
    }
  }, { scope: 'worker' }],

  authenticatedStorageState: [async ({ browser, workerAccount }, use) => {
    const context = await browser.newContext({
      baseURL: env.uiBaseUrl,
      viewport: { width: 1280, height: 720 },
      locale: 'en-US',
      timezoneId: 'America/Los_Angeles',
      colorScheme: 'light',
    });

    try {
      const page = await context.newPage();
      await blockThirdPartyAds(page);
      await page.goto('/login', { waitUntil: 'domcontentloaded' });
      await page.locator('[data-qa="login-email"]').fill(workerAccount.email);
      await page.locator('[data-qa="login-password"]').fill(workerAccount.password);
      const [loginResponse] = await Promise.all([
        page.waitForResponse(
          (response) =>
            response.url().includes('/login') && response.request().method() === 'POST',
        ),
        page.locator('[data-qa="login-button"]').click(),
      ]);
      if (loginResponse.status() >= 400) {
        throw new Error(`Worker account login failed with HTTP ${loginResponse.status()}`);
      }

      const loggedInAs = page.locator('a').filter({ hasText: 'Logged in as' });
      await expect(loggedInAs).toContainText(`Logged in as ${workerAccount.name}`);
      await use(await context.storageState());
    } finally {
      await context.close();
    }
  }, { scope: 'worker' }],
});
