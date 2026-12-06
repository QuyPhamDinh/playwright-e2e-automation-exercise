import type { Page } from '@playwright/test';

export abstract class BasePage {
  constructor(protected readonly page: Page) {}

  async goto(path = '/'): Promise<void> {
    const maxAttempts = 2;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      let response;
      try {
        response = await this.page.goto(path, { waitUntil: 'domcontentloaded' });
      } catch (error: unknown) {
        if (attempt === maxAttempts) {
          throw error;
        }
        await this.page.waitForTimeout(1000);
        continue;
      }

      if (!response) {
        throw new Error(`Navigation to "${path}" did not return a document response`);
      }
      const status = response.status();
      if (status !== undefined && status >= 500 && attempt < maxAttempts) {
        await this.page.waitForTimeout(1000);
        continue;
      }
      if (status !== undefined && status >= 400) {
        throw new Error(`Navigation to "${path}" failed with HTTP ${status}`);
      }
      return;
    }
  }
}
