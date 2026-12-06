import { expect, type Locator } from '@playwright/test';
import { formatPrice, type CatalogProduct } from '../data/catalog';

export async function expectLineItem(
  row: Locator,
  product: CatalogProduct,
  quantity: number,
): Promise<void> {
  await expect(row).toHaveCount(1);
  await expect(row.locator('.cart_price')).toHaveText(formatPrice(product.price));
  await expect(row.locator('.cart_quantity')).toHaveText(String(quantity));
  await expect(row.locator('.cart_total_price')).toHaveText(
    formatPrice(product.price * quantity),
  );
}
