import { expect, type Locator, type Page } from '@playwright/test';
import { type CatalogProduct } from '../data/catalog';
import { BasePage } from './BasePage';
import { expectLineItem as assertLineItem } from './cartLineItem';

export class CartPage extends BasePage {
  readonly productRows: Locator;
  readonly proceedToCheckoutButton: Locator;

  constructor(page: Page) {
    super(page);
    this.productRows = page.locator('#cart_info tbody tr[id^="product-"]');
    this.proceedToCheckoutButton = page.getByText('Proceed To Checkout', { exact: true });
  }

  async goto(): Promise<void> {
    await super.goto('/view_cart');
  }

  productRow(name: string): Locator {
    return this.productRows.filter({ hasText: name });
  }

  async expectLineItem(product: CatalogProduct, quantity: number): Promise<void> {
    await assertLineItem(this.productRow(product.name), product, quantity);
  }

  async expectOnlyLineItem(product: CatalogProduct, quantity: number): Promise<void> {
    await this.expectProductCount(1);
    await this.expectLineItem(product, quantity);
  }

  async expectEmpty(): Promise<void> {
    await expect(this.page).toHaveURL(/\/view_cart/);
    await expect(this.page.locator('#empty_cart')).toBeVisible();
    await expect(this.productRows).toHaveCount(0);
  }

  async expectProductCount(count: number): Promise<void> {
    await expect(this.productRows).toHaveCount(count);
  }

  async clear(): Promise<void> {
    let remainingRows = await this.productRows.count();
    while (remainingRows > 0) {
      const row = this.productRows.first();
      await row.locator('.cart_quantity_delete').click();
      await expect(this.productRows).toHaveCount(remainingRows - 1);
      remainingRows -= 1;
    }
  }

  async proceedToCheckout(): Promise<void> {
    await this.proceedToCheckoutButton.click();
    await expect(this.page).toHaveURL(/\/checkout/);
  }
}
