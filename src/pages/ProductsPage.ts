import { expect, type Locator, type Page } from '@playwright/test';
import { catalog, type CatalogProduct } from '../data/catalog';
import { AddedToCartModal } from './AddedToCartModal';
import { BasePage } from './BasePage';

export class ProductsPage extends BasePage {
  readonly heading: Locator;
  readonly productCards: Locator;
  readonly firstProductCard: Locator;
  readonly firstProductInfo: Locator;
  readonly addedToCartModal: AddedToCartModal;

  constructor(page: Page) {
    super(page);
    this.heading = page.getByRole('heading', { name: 'All Products' });
    this.productCards = page.locator('.product-image-wrapper');
    this.firstProductCard = this.productCards.first();
    this.firstProductInfo = this.firstProductCard.locator('.productinfo');
    this.addedToCartModal = new AddedToCartModal(page);
  }

  async goto(): Promise<void> {
    await super.goto('/products');
  }

  async expectLoaded(): Promise<void> {
    await expect(this.heading).toBeVisible();
    await expect(this.productCards).not.toHaveCount(0);
    await expect(this.firstProductCard).toContainText(catalog.blueTop.name);
  }

  async openProduct(product: CatalogProduct): Promise<void> {
    const productCard = this.productCard(product);
    const productLink = productCard.locator(`a[href="/product_details/${product.id}"]`);
    await expect(productLink).toHaveCount(1);
    await expect(productLink).toContainText('View Product');
    await productLink.click();
    await expect(this.page).toHaveURL(new RegExp(`/product_details/${product.id}$`));
  }

  async addToCart(product: CatalogProduct): Promise<void> {
    const productCard = this.productCard(product);
    const addToCartButton = productCard.locator('.productinfo a.add-to-cart');
    await expect(productCard).toHaveCount(1);
    await expect(addToCartButton).toBeVisible();
    await addToCartButton.click();
  }

  private productCard(product: CatalogProduct): Locator {
    const productLink = this.page.locator(`a[href="/product_details/${product.id}"]`);
    return this.productCards.filter({ has: productLink });
  }
}
