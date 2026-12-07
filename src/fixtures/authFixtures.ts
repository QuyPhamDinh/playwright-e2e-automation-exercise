import {
  expect,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
  type WorkerInfo,
} from '@playwright/test';
import { AccountClient, AccountCreationError, type Account } from '../api/AccountClient';
import { env } from '../config/env';
import { buildAccount } from '../data/accountFactory';
import { pageFixtures } from './pageFixtures';
import { blockThirdPartyAds } from '../utils/network';

type AuthTestFixtures = {
  account: Account;
  authenticatedPage: Page;
  cleanCart: void;
};

type AuthWorkerFixtures = {
  workerAccount: Account;
  authenticatedStorageState: Awaited<ReturnType<BrowserContext['storageState']>>;
};

function getContextOptions(projectUse: WorkerInfo['project']['use']): BrowserContextOptions {
  return {
    baseURL: projectUse.baseURL,
    viewport: projectUse.viewport,
    deviceScaleFactor: projectUse.deviceScaleFactor,
    isMobile: projectUse.isMobile,
    hasTouch: projectUse.hasTouch,
    userAgent: projectUse.userAgent,
    locale: projectUse.locale,
    timezoneId: projectUse.timezoneId,
    colorScheme: projectUse.colorScheme,
    reducedMotion: projectUse.reducedMotion,
    forcedColors: projectUse.forcedColors,
    contrast: projectUse.contrast,
    permissions: projectUse.permissions,
    ignoreHTTPSErrors: projectUse.ignoreHTTPSErrors,
    javaScriptEnabled: projectUse.javaScriptEnabled,
    serviceWorkers: projectUse.serviceWorkers,
  };
}

export const authFixtures = pageFixtures.extend<AuthTestFixtures, AuthWorkerFixtures>({
  account: async ({ workerAccount }, use) => use(workerAccount),

  storageState: async ({ authenticatedStorageState }, use) => {
    await use(authenticatedStorageState);
  },

  authenticatedPage: [
    async ({ page, loginPage, workerAccount }, use) => {
      await loginPage.goto();
      if (!(await loginPage.loggedInAs.isVisible())) {
        await loginPage.login(workerAccount.email, workerAccount.password);
      }
      await loginPage.expectLoggedInAs(workerAccount.name);
      await loginPage.expectLogoutVisible();
      await use(page);
    },
    { auto: false },
  ],

  cleanCart: [
    async ({ cartPage }, use, testInfo) => {
      const clearCart = async (): Promise<void> => {
        await cartPage.goto();
        await cartPage.clear();
      };

      await clearCart();
      try {
        await use();
      } finally {
        try {
          await clearCart();
        } catch (error: unknown) {
          const cleanupError = error instanceof Error ? error : new Error(String(error));
          console.error(`Authenticated cart cleanup failed: ${cleanupError.message}`);
          if (testInfo.status === 'passed') {
            // Fail an otherwise-passing test when cleanup itself fails.
            // eslint-disable-next-line no-unsafe-finally
            throw cleanupError;
          }
        }
      }
    },
    { auto: false },
  ],

  workerAccount: [
    async ({ playwright }, use) => {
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
          cleanupRequired = !(error instanceof AccountCreationError) || error.cleanupRequired;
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
    },
    { scope: 'worker' },
  ],

  authenticatedStorageState: [
    async ({ browser, workerAccount }, use, workerInfo) => {
      const context = await browser.newContext(getContextOptions(workerInfo.project.use));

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
    },
    { scope: 'worker' },
  ],
});
