import { test, expect } from '../../src/fixtures';
import { catalog } from '../../src/data/catalog';

test.describe('Automation Exercise product catalog API', { tag: ['@api', '@regression'] }, () => {
  test('matches the catalog fixture to the configured API environment', async ({
    productClient,
  }) => {
    const products = await productClient.getProducts();

    for (const expected of Object.values(catalog)) {
      const actual = products.find((product) => product.id === expected.id);
      expect(
        actual,
        `Catalog product id ${expected.id} should exist in GET /productsList`,
      ).toBeDefined();
      expect(actual?.name).toBe(expected.name);
      expect(actual?.price).toMatch(new RegExp(`^Rs\\.\\s*${expected.price}$`));
    }
  });
});
