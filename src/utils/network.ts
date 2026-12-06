import type { Page } from '@playwright/test';

const BLOCKED_HOSTS = [
  'google-analytics.com',
  'googletagmanager.com',
  'adservice.google.com',
  'googlesyndication.com',
  'doubleclick.net',
  'fundingchoicesmessages.google.com',
  'adtrafficquality.google',
];

export async function blockThirdPartyAds(page: Page): Promise<void> {
  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (BLOCKED_HOSTS.some((host) => url.includes(host))) {
      await route.abort();
      return;
    }
    await route.continue();
  });
}
