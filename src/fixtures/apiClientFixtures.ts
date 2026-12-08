import { test as base } from '@playwright/test';
import { AccountClient } from '../api/AccountClient';
import type { ApiTiming } from '../api/BaseApiClient';
import { env } from '../config/env';

type ApiClientFixtures = {
  apiClient: AccountClient;
};

export const apiClientFixtures = base.extend<ApiClientFixtures>({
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
});
