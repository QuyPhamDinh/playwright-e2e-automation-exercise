import { test, expect } from '../../src/fixtures';
import { findBlockingViolations } from '../../src/utils/a11y';

test.describe('Automation Exercise accessibility', () => {
  test('login and signup page has no serious or critical violations', async ({ page, loginPage }, testInfo) => {
    await loginPage.goto();
    await expect(page.getByRole('heading', { name: 'Login to your account' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'New User Signup!' })).toBeVisible();

    const violations = await findBlockingViolations(page, testInfo);
    expect(violations).toEqual([]);
  });

  test('products page has no serious or critical violations', async ({ page, productsPage }, testInfo) => {
    await productsPage.goto();
    await expect(page.getByRole('heading', { name: 'All Products' })).toBeVisible();
    await expect(page.locator('.product-image-wrapper').first()).toContainText('Blue Top');

    const violations = await findBlockingViolations(page, testInfo);
    expect(violations).toEqual([]);
  });
});
