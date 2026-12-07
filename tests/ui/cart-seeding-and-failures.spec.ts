import { expect, test } from '../../src/fixtures';
import { catalog } from '../../src/data/catalog';
import { seedCart } from '../../src/utils/cart';

test.describe('Cart seeding and failure modes', { tag: ['@ui', '@smoke', '@regression'] }, () => {
  test('does not show success or update the cart when add-to-cart fails', async ({
    page,
    cartPage,
    productsPage,
  }) => {
    await page.route('**/add_to_cart/*', (route) =>
      route.fulfill({ status: 500, body: 'Internal Server Error' }),
    );

    await productsPage.goto();
    await productsPage.expectLoaded();
    const failedAddResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname.startsWith('/add_to_cart/') && response.status() === 500,
    );
    await productsPage.addToCart(catalog.blueTop);

    expect((await failedAddResponse).status()).toBe(500);
    await expect(productsPage.addedToCartDialog).toBeHidden();

    await cartPage.goto();
    await cartPage.expectEmpty();
  });

  test('renders a cart seeded through the browser session', async ({ context, cartPage }) => {
    await seedCart(context, catalog.blueTop.id, 3);
    await cartPage.goto();
    await cartPage.expectLineItem(catalog.blueTop, 3);
  });
});
