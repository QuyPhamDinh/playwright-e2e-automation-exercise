import { expect, type Locator, type Page } from '@playwright/test';
import { formatPrice, type CatalogProduct } from '../data/catalog';
import { AddedToCartModal } from './AddedToCartModal';
import { BasePage } from './BasePage';

export class ProductDetailsPage extends BasePage {
  readonly productInformation: Locator;
  readonly quantityInput: Locator;
  readonly addToCartButton: Locator;
  readonly addedToCartModal: AddedToCartModal;

  constructor(page: Page) {
    super(page);
    this.productInformation = page.locator('.product-information');
    this.quantityInput = page.locator('#quantity');
    this.addToCartButton = page.locator('button.cart');
    this.addedToCartModal = new AddedToCartModal(page);
  }

  async gotoProduct(productId: number): Promise<void> {
    await super.goto(`/product_details/${productId}`);
  }

  async expectProduct(product: CatalogProduct): Promise<void> {
    await expect(
      this.productInformation.getByRole('heading', { name: product.name }),
    ).toBeVisible();
    await expect(this.productInformation).toContainText(formatPrice(product.price));
  }

  async addWithQuantity(quantity: number): Promise<void> {
    await this.quantityInput.fill(String(quantity));
    await expect(this.quantityInput).toHaveValue(String(quantity));
    await this.addToCartButton.click();
    await this.addedToCartModal.expectVisible();
    await this.addedToCartModal.expectAddedMessage();
  }

  async continueShopping(): Promise<void> {
    await this.addedToCartModal.continueShopping();
  }
}
