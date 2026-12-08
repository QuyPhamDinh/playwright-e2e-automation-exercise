import { test, expect } from '../../src/fixtures';
import knownViolations from './known-violations.json';
import { findBlockingViolations, findNewBlockingViolations } from '../../src/utils/a11y';

test.describe('Automation Exercise accessibility', { tag: '@a11y' }, () => {
  test('login and signup page has no serious or critical violations', async ({
    page,
    loginPage,
  }, testInfo) => {
    await loginPage.goto();
    await expect(loginPage.loginHeading).toBeVisible();
    await expect(loginPage.signupHeading).toBeVisible();

    const violations = await findBlockingViolations(page, testInfo);
    expect(
      findNewBlockingViolations(
        violations,
        knownViolations.pages['login and signup page has no serious or critical violations'],
      ),
    ).toEqual([]);
  });

  test('products page has no serious or critical violations', async ({
    page,
    productsPage,
  }, testInfo) => {
    await productsPage.goto();
    await productsPage.expectLoaded();

    const violations = await findBlockingViolations(page, testInfo);
    expect(
      findNewBlockingViolations(
        violations,
        knownViolations.pages['products page has no serious or critical violations'],
      ),
    ).toEqual([]);
  });
});
