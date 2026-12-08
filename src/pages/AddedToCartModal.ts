import { expect, type Locator, type Page } from '@playwright/test';

export class AddedToCartModal {
  readonly dialog: Locator;
  readonly continueShoppingButton: Locator;

  constructor(page: Page) {
    this.dialog = page.locator('#cartModal');
    this.continueShoppingButton = this.dialog.locator('button.close-modal');
  }

  async expectVisible(): Promise<void> {
    await expect(this.dialog).toBeVisible();
  }

  async expectHidden(): Promise<void> {
    await expect(this.dialog).toBeHidden();
  }

  async expectAddedMessage(): Promise<void> {
    await expect(this.dialog).toContainText('Your product has been added to cart.');
  }

  async continueShopping(): Promise<void> {
    await this.expectVisible();
    await this.continueShoppingButton.click();
    await this.expectHidden();
  }
}
