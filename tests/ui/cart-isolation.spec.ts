import { test } from '../../src/fixtures';
import {
  AccountCreationError,
  type Account,
  type AccountClient,
} from '../../src/api/AccountClient';
import { buildAccount } from '../../src/data/accountFactory';
import { catalog } from '../../src/data/catalog';
import { env } from '../../src/config/env';
import { CartPage } from '../../src/pages/CartPage';
import { LoginPage } from '../../src/pages/LoginPage';
import { blockThirdPartyAds } from '../../src/utils/network';
import { seedCart } from '../../src/utils/cart';
import type { Browser, BrowserContext, Page, TestInfo } from '@playwright/test';

type StorageState = Awaited<ReturnType<BrowserContext['storageState']>>;
type CartSession = {
  name: string;
  context: BrowserContext;
  page: Page;
  cartPage: CartPage;
};

function asError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

async function createAccount(client: AccountClient, account: Account): Promise<void> {
  try {
    await client.create(account);
  } catch (createError: unknown) {
    if (createError instanceof AccountCreationError && createError.cleanupRequired) {
      try {
        await client.deleteIfExists(account);
      } catch (cleanupError: unknown) {
        console.error(
          `Ambiguous account setup cleanup failed for ${account.email}: ${asError(cleanupError).message}`,
        );
      }
    }
    throw createError;
  }
}

async function createAuthenticatedStorageState(
  browser: Browser,
  account: Account,
): Promise<StorageState> {
  const context = await browser.newContext({ baseURL: env.uiBaseUrl });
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

async function openCartSession(
  browser: Browser,
  name: string,
  contexts: BrowserContext[],
  sessions: CartSession[],
  storageState?: StorageState,
): Promise<CartSession> {
  const context = await browser.newContext({
    baseURL: env.uiBaseUrl,
    ...(storageState ? { storageState } : {}),
  });
  contexts.push(context);
  const page = await context.newPage();
  await blockThirdPartyAds(page);
  const session = { name, context, page, cartPage: new CartPage(page) };
  sessions.push(session);
  return session;
}

async function attachSessionScreenshots(
  sessions: CartSession[],
  testInfo: TestInfo,
): Promise<Error[]> {
  const errors: Error[] = [];
  for (const session of sessions) {
    try {
      await testInfo.attach(`cart-isolation-${session.name}.png`, {
        body: await session.page.screenshot({ fullPage: true }),
        contentType: 'image/png',
      });
    } catch (error: unknown) {
      errors.push(asError(error));
    }
  }
  return errors;
}

async function closeContexts(contexts: BrowserContext[]): Promise<Error[]> {
  const results = await Promise.allSettled(contexts.map((context) => context.close()));
  return results.flatMap((result) =>
    result.status === 'rejected' ? [asError(result.reason)] : [],
  );
}

async function cleanupCartIsolation(args: {
  account: Account;
  accountCreated: boolean;
  apiClient: AccountClient;
  contexts: BrowserContext[];
  failed: boolean;
  sessions: CartSession[];
  testInfo: TestInfo;
}): Promise<void> {
  const cleanupErrors = args.failed
    ? await attachSessionScreenshots(args.sessions, args.testInfo)
    : [];
  cleanupErrors.push(...(await closeContexts(args.contexts)));

  if (args.accountCreated) {
    try {
      await args.apiClient.delete(args.account);
    } catch (error: unknown) {
      cleanupErrors.push(asError(error));
    }
  }

  if (cleanupErrors.length === 0) {
    return;
  }

  const cleanupReport = cleanupErrors.map((error) => error.message);
  console.error(`CART-ISO-001 cleanup failed: ${cleanupReport.join('; ')}`);
  try {
    await args.testInfo.attach('cart-isolation-cleanup.json', {
      body: JSON.stringify({ errors: cleanupReport }, null, 2),
      contentType: 'application/json',
    });
  } catch (error: unknown) {
    console.error(`CART-ISO-001 cleanup report failed: ${asError(error).message}`);
  }
  if (!args.failed) {
    throw cleanupErrors[0];
  }
}

test.describe('Cart isolation', { tag: ['@ui', '@smoke', '@regression'] }, () => {
  test('CART-ISO-001 keeps two user carts and a guest cart isolated', async ({
    browser,
    account: accountA,
    apiClient,
  }, testInfo) => {
    test.setTimeout(60_000);
    const accountB: Account = { ...buildAccount(), name: 'Cart User B' };
    let accountBCreated = false;
    let testFailed = false;
    const contexts: BrowserContext[] = [];
    const sessions: CartSession[] = [];

    try {
      await createAccount(apiClient, accountB);
      accountBCreated = true;

      const storageStateA = await createAuthenticatedStorageState(browser, accountA);
      const storageStateB = await createAuthenticatedStorageState(browser, accountB);
      const userA = await openCartSession(browser, 'user-a', contexts, sessions, storageStateA);
      const userB = await openCartSession(browser, 'user-b', contexts, sessions, storageStateB);
      const guest = await openCartSession(browser, 'guest', contexts, sessions);

      await userA.cartPage.goto();
      await userA.cartPage.expectEmpty();
      await userB.cartPage.goto();
      await userB.cartPage.expectEmpty();
      await guest.cartPage.goto();
      await guest.cartPage.expectEmpty();

      await seedCart(userA.context, catalog.blueTop.id);
      await userB.cartPage.goto();
      await userB.cartPage.expectEmpty();
      await guest.cartPage.goto();
      await guest.cartPage.expectEmpty();

      await seedCart(userB.context, catalog.menTshirt.id);
      await userA.cartPage.goto();
      await userA.cartPage.expectOnlyLineItem(catalog.blueTop, 1);
      await userB.cartPage.goto();
      await userB.cartPage.expectOnlyLineItem(catalog.menTshirt, 1);
      await guest.cartPage.goto();
      await guest.cartPage.expectEmpty();
    } catch (error: unknown) {
      testFailed = true;
      throw error;
    } finally {
      await cleanupCartIsolation({
        account: accountB,
        accountCreated: accountBCreated,
        apiClient,
        contexts,
        failed: testFailed || testInfo.status === 'failed' || testInfo.status === 'timedOut',
        sessions,
        testInfo,
      });
    }
  });
});
