import { authenticatedTest as test, expect } from '../../src/fixtures';
import { catalog, formatPrice } from '../../src/data/catalog';

test.describe('Shopping cart and checkout', () => {
  test(
    'SHOP-001 keeps cart quantities and checkout total correct',
    {
      tag: ['@ui', '@smoke', '@regression'],
    },
    async ({ account, cartPage, checkoutPage, cleanCart, productDetailsPage, productsPage }) => {
      void cleanCart;
      await cartPage.goto();
      await cartPage.expectEmpty();

      await productsPage.goto();
      await productsPage.expectLoaded();
      await productsPage.openProduct(catalog.blueTop);
      await productDetailsPage.expectProduct(catalog.blueTop);
      await productDetailsPage.addWithQuantity(4);
      await productDetailsPage.continueShopping();

      await productsPage.goto();
      await productsPage.openProduct(catalog.menTshirt);
      await productDetailsPage.expectProduct(catalog.menTshirt);
      await productDetailsPage.addWithQuantity(2);
      await productDetailsPage.continueShopping();

      await cartPage.goto();
      await cartPage.expectProductCount(2);

      await cartPage.expectLineItem(catalog.blueTop, 4);
      await cartPage.expectLineItem(catalog.menTshirt, 2);

      await cartPage.proceedToCheckout();
      await checkoutPage.expectLoaded();

      await checkoutPage.expectLineItem(catalog.blueTop, 4);
      await checkoutPage.expectLineItem(catalog.menTshirt, 2);

      await expect(checkoutPage.productRows).toHaveCount(2);
      await expect(checkoutPage.orderTotal).toHaveText(
        formatPrice(catalog.blueTop.price * 4 + catalog.menTshirt.price * 2),
      );

      await expect(checkoutPage.deliveryAddress).toContainText(account.firstname);
      await expect(checkoutPage.deliveryAddress).toContainText(account.lastname);
      await expect(checkoutPage.deliveryAddress).toContainText(account.address1);
      await expect(checkoutPage.deliveryAddress).toContainText(account.address2);
      await expect(checkoutPage.deliveryAddress).toContainText(account.city);
      await expect(checkoutPage.deliveryAddress).toContainText(account.state);
      await expect(checkoutPage.deliveryAddress).toContainText(account.zipcode);
      await expect(checkoutPage.deliveryAddress).toContainText(account.country);
      await expect(checkoutPage.deliveryAddress).toContainText(account.mobile_number);
    },
  );
});
