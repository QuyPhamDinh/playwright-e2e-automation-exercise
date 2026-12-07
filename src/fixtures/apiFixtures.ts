import { test as base } from '@playwright/test';
import { AccountClient, AccountCreationError, type Account } from '../api/AccountClient';
import type { ApiTiming } from '../api/BaseApiClient';
import { env } from '../config/env';
import { buildAccount } from '../data/accountFactory';

type AccountState = {
  account: Account;
  setupSucceeded: boolean;
  deleted: boolean;
};

type ApiFixtures = {
  account: Account;
  accountState: AccountState;
  apiClient: AccountClient;
  markAccountDeleted: () => void;
};

export const apiFixtures = base.extend<ApiFixtures>({
  apiClient: async ({ playwright }, use, testInfo) => {
    const request = await playwright.request.newContext({
      baseURL: env.apiBaseUrl,
      extraHTTPHeaders: { Accept: 'application/json' },
    });
    const timings: ApiTiming[] = [];

    try {
      await use(new AccountClient(request, (timing) => timings.push(timing)));
    } finally {
      if (timings.length > 0) {
        await testInfo.attach('api-timings.json', {
          body: JSON.stringify(timings),
          contentType: 'application/json',
        });
      }
      try {
        await request.dispose();
      } catch (error: unknown) {
        const disposeError = error instanceof Error ? error : new Error(String(error));
        console.error(`Account API context disposal failed: ${disposeError.message}`);
        if (testInfo.status === 'passed') {
          // Fail an otherwise-passing test when disposal itself fails.
          // eslint-disable-next-line no-unsafe-finally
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
    const timings: ApiTiming[] = [];
    const client = new AccountClient(request, (timing) => timings.push(timing));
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
        cleanupRequired = !(error instanceof AccountCreationError) || error.cleanupRequired;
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

      if (timings.length > 0) {
        try {
          await testInfo.attach('api-timings.json', {
            body: JSON.stringify(timings),
            contentType: 'application/json',
          });
        } catch (error: unknown) {
          const reportError = error instanceof Error ? error : new Error(String(error));
          console.error(`API timings report failed for ${account.email}: ${reportError.message}`);
        }
      }

      if (setupSucceeded && cleanupError && testInfo.status === 'passed') {
        // Preserve the test failure unless teardown was the only failure.
        // eslint-disable-next-line no-unsafe-finally
        throw cleanupError;
      }
    }
  },

  account: async ({ accountState }, use) => use(accountState.account),
  markAccountDeleted: async ({ accountState }, use) =>
    use(() => {
      accountState.deleted = true;
    }),
});
