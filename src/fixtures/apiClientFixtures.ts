import { test as base } from '@playwright/test';
import { AccountClient } from '../api/AccountClient';
import { ProductClient } from '../api/ProductClient';
import type { ApiTiming } from '../api/BaseApiClient';
import { env } from '../config/env';

type ApiClientFixtures = {
  apiClient: AccountClient;
  productClient: ProductClient;
  apiRequest: import('@playwright/test').APIRequestContext;
  apiTimings: ApiTiming[];
};

export const apiClientFixtures = base.extend<ApiClientFixtures>({
  // Playwright requires fixture callbacks to destructure their first argument.
  // eslint-disable-next-line no-empty-pattern
  apiTimings: async ({}, use, testInfo) => {
    const timings: ApiTiming[] = [];
    try {
      await use(timings);
    } finally {
      if (timings.length > 0) {
        try {
          await testInfo.attach('api-timings.json', {
            body: JSON.stringify(timings),
            contentType: 'application/json',
          });
        } catch (error: unknown) {
          const reportError = error instanceof Error ? error : new Error(String(error));
          console.error(`API timings report failed: ${reportError.message}`);
        }
      }
    }
  },

  apiRequest: async ({ playwright }, use, testInfo) => {
    const request = await playwright.request.newContext({
      baseURL: env.apiBaseUrl,
      extraHTTPHeaders: { Accept: 'application/json' },
    });
    try {
      await use(request);
    } finally {
      try {
        await request.dispose();
      } catch (error: unknown) {
        const disposeError = error instanceof Error ? error : new Error(String(error));
        console.error(`API request context disposal failed: ${disposeError.message}`);
        if (testInfo.status === 'passed') {
          // Fail an otherwise-passing test when disposal itself fails.
          // eslint-disable-next-line no-unsafe-finally
          throw disposeError;
        }
      }
    }
  },

  apiClient: async ({ apiRequest, apiTimings }, use) => {
    await use(new AccountClient(apiRequest, (timing) => apiTimings.push(timing)));
  },

  productClient: async ({ apiRequest, apiTimings }, use) => {
    await use(new ProductClient(apiRequest, (timing) => apiTimings.push(timing)));
  },
});
