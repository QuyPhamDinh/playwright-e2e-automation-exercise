import { test, expect } from '../../src/fixtures';
import { catalog } from '../../src/data/catalog';
import { waitForVisualStability } from '../../src/utils/visual';

test.describe('Automation Exercise visual regression', { tag: '@visual' }, () => {
  test('login and signup forms', async ({ page, loginPage }) => {
    await loginPage.goto();
    const formRegion = loginPage.formRegion;
    await expect(formRegion).toContainText('Login to your account');
    await expect(formRegion).toContainText('New User Signup!');
    await waitForVisualStability(page, formRegion);
    await expect(formRegion).toHaveScreenshot('login-signup.png', {
      maxDiffPixelRatio: 0.005,
    });
  });

  test('first product card', async ({ page, productsPage }) => {
    await productsPage.goto();
    const productInfo = productsPage.firstProductInfo;
    const thirdPartyAds = page.locator('iframe, [id*="google_ads"], .adsbygoogle');
    await expect(productsPage.heading).toBeVisible();
    await expect(productInfo).toContainText(catalog.blueTop.name);
    await waitForVisualStability(page, productInfo);
    await expect(productInfo).toHaveScreenshot('first-product-card.png', {
      mask: [thirdPartyAds],
      maskColor: '#ffffff',
    });
  });
});
