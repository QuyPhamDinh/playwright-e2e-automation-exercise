import type { BrowserContext } from '@playwright/test';

const MAX_ATTEMPTS = 3;
const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

async function waitBeforeRetry(attempt: number): Promise<void> {
  const delayMs = 500 * 2 ** (attempt - 1) + Math.floor(Math.random() * 250);
  await new Promise((resolve) => setTimeout(resolve, delayMs));
}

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

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let status: number;
    let responseOk: boolean;
    let body: string;

    try {
      const response = await context.request.get(`/add_to_cart/${productId}?quantity=${quantity}`);
      status = response.status();
      responseOk = response.ok();
      body = (await response.text()).trim();
    } catch (error: unknown) {
      if (attempt < MAX_ATTEMPTS) {
        await waitBeforeRetry(attempt);
        continue;
      }
      throw new Error(`Cart seeding request failed for product ${productId}`, { cause: error });
    }

    if (RETRYABLE_STATUSES.has(status) && attempt < MAX_ATTEMPTS) {
      await waitBeforeRetry(attempt);
      continue;
    }

    if (!responseOk || body !== 'Added To Cart') {
      throw new Error(
        `Cart seeding failed for product ${productId}: expected HTTP 200 and "Added To Cart", ` +
          `received HTTP ${status} with body ${JSON.stringify(body.slice(0, 200))}`,
      );
    }
    return;
  }

  throw new Error(`Cart seeding failed for product ${productId} after ${MAX_ATTEMPTS} attempts`);
}
