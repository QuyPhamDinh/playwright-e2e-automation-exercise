import { authenticatedTest as test, expect } from '../../src/fixtures';
import { catalog, formatPrice } from '../../src/data/catalog';

test.describe('Shopping cart and checkout', () => {
  test('SHOP-001 keeps cart quantities and checkout total correct', {
    tag: ['@ui', '@regression'],
  }, async ({
    account,
    cartPage,
    checkoutPage,
    loginPage,
    productDetailsPage,
    productsPage,
  }) => {
    await loginPage.goto();
    await loginPage.expectLoggedInAs(account.name);
    await cartPage.goto();
    await cartPage.clear();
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

    const blueTopRow = cartPage.productRow(catalog.blueTop.name);
    await expect(blueTopRow).toHaveCount(1);
    await expect(blueTopRow.locator('.cart_price')).toHaveText(formatPrice(catalog.blueTop.price));
    await expect(blueTopRow.locator('.cart_quantity')).toHaveText('4');
    await expect(blueTopRow.locator('.cart_total_price')).toHaveText(formatPrice(catalog.blueTop.price * 4));

    const menTshirtRow = cartPage.productRow(catalog.menTshirt.name);
    await expect(menTshirtRow).toHaveCount(1);
    await expect(menTshirtRow.locator('.cart_price')).toHaveText(formatPrice(catalog.menTshirt.price));
    await expect(menTshirtRow.locator('.cart_quantity')).toHaveText('2');
    await expect(menTshirtRow.locator('.cart_total_price')).toHaveText(formatPrice(catalog.menTshirt.price * 2));

    await cartPage.proceedToCheckout();
    await checkoutPage.expectLoaded();

    const checkoutBlueTopRow = checkoutPage.productRow(catalog.blueTop.name);
    await expect(checkoutBlueTopRow).toHaveCount(1);
    await expect(checkoutBlueTopRow.locator('.cart_price')).toHaveText(formatPrice(catalog.blueTop.price));
    await expect(checkoutBlueTopRow.locator('.cart_quantity')).toHaveText('4');
    await expect(checkoutBlueTopRow.locator('.cart_total_price')).toHaveText(formatPrice(catalog.blueTop.price * 4));

    const checkoutMenTshirtRow = checkoutPage.productRow(catalog.menTshirt.name);
    await expect(checkoutMenTshirtRow).toHaveCount(1);
    await expect(checkoutMenTshirtRow.locator('.cart_price')).toHaveText(formatPrice(catalog.menTshirt.price));
    await expect(checkoutMenTshirtRow.locator('.cart_quantity')).toHaveText('2');
    await expect(checkoutMenTshirtRow.locator('.cart_total_price')).toHaveText(formatPrice(catalog.menTshirt.price * 2));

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
  });
});
