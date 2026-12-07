import type { BrowserContext } from '@playwright/test';

/** Seeds the current browser session through the same endpoint used by the UI. */
export async function seedCart(
  context: BrowserContext,
  productId: number,
  quantity = 1,
): Promise<void> {
  if (!Number.isInteger(productId) || productId <= 0) {
    throw new RangeError(`productId must be a positive integer; received ${productId}`);
  }
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new RangeError(`quantity must be a positive integer; received ${quantity}`);
  }

  const response = await context.request.get(`/add_to_cart/${productId}?quantity=${quantity}`);
  const body = (await response.text()).trim();
  if (!response.ok() || body !== 'Added To Cart') {
    throw new Error(
      `Cart seeding failed for product ${productId}: expected HTTP 200 and "Added To Cart", ` +
        `received HTTP ${response.status()} with body ${JSON.stringify(body.slice(0, 200))}`,
    );
  }
}
