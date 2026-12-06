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
    let hostname: string;
    try {
      hostname = new URL(route.request().url()).hostname;
    } catch {
      await route.continue();
      return;
    }
    if (BLOCKED_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`))) {
      await route.abort();
      return;
    }
    await route.continue();
  });
}
