import { test as base, expect } from '@playwright/test';
import { AccountClient, AccountCreationError, type Account } from '../api/AccountClient';
import { env } from '../config/env';
import { buildAccount } from '../data/accountFactory';
import { LoginPage } from '../pages/LoginPage';
import { ProductsPage } from '../pages/ProductsPage';
import { CartPage } from '../pages/CartPage';
import { CheckoutPage } from '../pages/CheckoutPage';
import { ProductDetailsPage } from '../pages/ProductDetailsPage';
import { blockThirdPartyAds } from '../utils/network';

type TestFixtures = {
  account: Account;
  accountState: AccountState;
  apiClient: AccountClient;
  cartPage: CartPage;
  checkoutPage: CheckoutPage;
  markAccountDeleted: () => void;
  loginPage: LoginPage;
  productDetailsPage: ProductDetailsPage;
  productsPage: ProductsPage;
};

type AccountState = {
  account: Account;
  setupSucceeded: boolean;
  deleted: boolean;
};

export const test = base.extend<TestFixtures>({
  page: async ({ page }, use) => {
    await blockThirdPartyAds(page);
    await use(page);
  },

  apiClient: async ({ playwright }, use, testInfo) => {
    const request = await playwright.request.newContext({
      baseURL: env.apiBaseUrl,
      extraHTTPHeaders: { Accept: 'application/json' },
    });

    try {
      await use(new AccountClient(request));
    } finally {
      try {
        await request.dispose();
      } catch (error: unknown) {
        const disposeError = error instanceof Error ? error : new Error(String(error));
        console.error(`Account API context disposal failed: ${disposeError.message}`);
        if (testInfo.status === 'passed') {
          throw disposeError;
        }
      }
    }
  },

  accountState: async ({ playwright }, use, testInfo) => {
    const request = await playwright.request.newContext({
      baseURL: env.apiBaseUrl,
      extraHTTPHeaders: { Accept: 'application/json' },
    });
    const account = buildAccount();
    const client = new AccountClient(request);
    let setupSucceeded = false;
    let cleanupRequired = false;
    const state: AccountState = { account, setupSucceeded: false, deleted: false };

    try {
      try {
        await client.create(account);
        setupSucceeded = true;
        state.setupSucceeded = true;
        await use(state);
      } catch (error: unknown) {
        cleanupRequired =
          !(error instanceof AccountCreationError) || error.cleanupRequired;
        throw error;
      }
    } finally {
      let cleanupError: Error | undefined;

      if (!state.deleted && (setupSucceeded || cleanupRequired)) {
        try {
          if (setupSucceeded) {
            await client.delete(account);
          } else {
            await client.deleteIfExists(account);
          }
        } catch (error: unknown) {
          cleanupError = error instanceof Error ? error : new Error(String(error));
          console.error(`Account cleanup failed for ${account.email}: ${cleanupError.message}`);
        }
      }

      try {
        const cleanupStatus = cleanupError
          ? 'failed'
          : state.deleted
            ? 'already-deleted'
            : setupSucceeded
              ? 'deleted'
              : cleanupRequired
                ? 'deleted-after-ambiguous-setup-failure'
                : 'skipped-after-definitive-setup-failure';
        await testInfo.attach('account-cleanup.json', {
          body: JSON.stringify(
            cleanupError
              ? { status: 'failed', error: cleanupError.message }
              : { status: cleanupStatus, email: account.email },
          ),
          contentType: 'application/json',
        });
      } catch (error: unknown) {
        const reportError = error instanceof Error ? error : new Error(String(error));
        console.error(`Account cleanup report failed for ${account.email}: ${reportError.message}`);
      }

      try {
        await request.dispose();
      } catch (error: unknown) {
        const disposeError = error instanceof Error ? error : new Error(String(error));
        console.error(`Account API context disposal failed: ${disposeError.message}`);
        cleanupError ??= disposeError;
      }

      if (setupSucceeded && cleanupError && testInfo.status === 'passed') {
        throw cleanupError;
      }
    }
  },

  account: async ({ accountState }, use) => use(accountState.account),
  markAccountDeleted: async ({ accountState }, use) => use(() => {
    accountState.deleted = true;
  }),
  cartPage: async ({ page }, use) => use(new CartPage(page)),
  checkoutPage: async ({ page }, use) => use(new CheckoutPage(page)),
  loginPage: async ({ page }, use) => use(new LoginPage(page)),
  productDetailsPage: async ({ page }, use) => use(new ProductDetailsPage(page)),
  productsPage: async ({ page }, use) => use(new ProductsPage(page)),
});

export { expect };
