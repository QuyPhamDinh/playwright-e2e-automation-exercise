import { test as base } from '@playwright/test';
import { CartPage } from '../pages/CartPage';
import { CheckoutPage } from '../pages/CheckoutPage';
import { LoginPage } from '../pages/LoginPage';
import { ProductDetailsPage } from '../pages/ProductDetailsPage';
import { ProductsPage } from '../pages/ProductsPage';
import { blockThirdPartyAds } from '../utils/network';

type PageFixtures = {
  cartPage: CartPage;
  checkoutPage: CheckoutPage;
  loginPage: LoginPage;
  productDetailsPage: ProductDetailsPage;
  productsPage: ProductsPage;
};

export const pageFixtures = base.extend<PageFixtures>({
  page: async ({ page }, use) => {
    await blockThirdPartyAds(page);
    await use(page);
  },
  cartPage: async ({ page }, use) => use(new CartPage(page)),
  checkoutPage: async ({ page }, use) => use(new CheckoutPage(page)),
  loginPage: async ({ page }, use) => use(new LoginPage(page)),
  productDetailsPage: async ({ page }, use) => use(new ProductDetailsPage(page)),
  productsPage: async ({ page }, use) => use(new ProductsPage(page)),
});
