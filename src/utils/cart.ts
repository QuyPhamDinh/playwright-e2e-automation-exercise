import { expect, type BrowserContext } from '@playwright/test';

/** Seeds the current browser session through the same endpoint used by the UI. */
export async function seedCart(
  context: BrowserContext,
  productId: number,
  quantity = 1,
): Promise<void> {
  const response = await context.request.get(`/add_to_cart/${productId}?quantity=${quantity}`);
  expect(
    response.ok(),
    `Cart seeding failed for product ${productId} with HTTP ${response.status()}`,
  ).toBeTruthy();
}
