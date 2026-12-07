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
import type { Browser, BrowserContext } from '@playwright/test';

type StorageState = Awaited<ReturnType<BrowserContext['storageState']>>;

async function createAccount(client: AccountClient, account: Account): Promise<boolean> {
  try {
    await client.create(account);
    return true;
  } catch (error: unknown) {
    if (error instanceof AccountCreationError && error.cleanupRequired) {
      await client.deleteIfExists(account);
    }
    throw error;
  }
}

async function deleteAccount(
  client: AccountClient,
  account: Account,
  wasCreated: boolean,
): Promise<void> {
  if (wasCreated) {
    await client.delete(account);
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

test.describe('Cart isolation', { tag: ['@ui', '@smoke', '@regression'] }, () => {
  test('CART-ISO-001 keeps two user carts and a guest cart isolated', async ({
    browser,
    account: accountA,
    apiClient,
  }) => {
    const accountB: Account = { ...buildAccount(), name: 'Cart User B' };
    let accountBCreated = false;
    const contexts: BrowserContext[] = [];

    try {
      accountBCreated = await createAccount(apiClient, accountB);

      const storageStateA = await createAuthenticatedStorageState(browser, accountA);
      const storageStateB = await createAuthenticatedStorageState(browser, accountB);
      const userAContext = await browser.newContext({
        baseURL: env.uiBaseUrl,
        storageState: storageStateA,
      });
      contexts.push(userAContext);
      const userAPage = await userAContext.newPage();
      await blockThirdPartyAds(userAPage);
      const userACart = new CartPage(userAPage);
      const userBContext = await browser.newContext({
        baseURL: env.uiBaseUrl,
        storageState: storageStateB,
      });
      contexts.push(userBContext);
      const userBPage = await userBContext.newPage();
      await blockThirdPartyAds(userBPage);
      const userBCart = new CartPage(userBPage);
      const guestContext = await browser.newContext({ baseURL: env.uiBaseUrl });
      contexts.push(guestContext);
      const guestPage = await guestContext.newPage();
      await blockThirdPartyAds(guestPage);
      const guestCart = new CartPage(guestPage);

      await userACart.goto();
      await userACart.expectEmpty();
      await userBCart.goto();
      await userBCart.expectEmpty();
      await guestCart.goto();
      await guestCart.expectEmpty();

      await seedCart(userAContext, catalog.blueTop.id);
      await userBCart.goto();
      await userBCart.expectEmpty();
      await guestCart.goto();
      await guestCart.expectEmpty();

      await seedCart(userBContext, catalog.menTshirt.id);
      await userACart.goto();
      await userACart.expectOnlyLineItem(catalog.blueTop, 1);
      await userBCart.goto();
      await userBCart.expectOnlyLineItem(catalog.menTshirt, 1);
      await guestCart.goto();
      await guestCart.expectEmpty();
    } finally {
      try {
        await Promise.all(contexts.map((context) => context.close()));
      } finally {
        await deleteAccount(apiClient, accountB, accountBCreated);
      }
    }
  });
});
