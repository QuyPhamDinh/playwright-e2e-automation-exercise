import { expect, type Locator, type Page } from '@playwright/test';

export async function waitForVisualStability(page: Page, target: Locator): Promise<void> {
  await expect(target).toBeVisible();
  await target.scrollIntoViewIfNeeded();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });

  const getBrokenImages = async (): Promise<string[]> =>
    target.locator('img').evaluateAll((images) =>
      images
        .filter((image): image is HTMLImageElement => image instanceof HTMLImageElement)
        .filter((image) => !image.complete || image.naturalWidth === 0)
        .map((image) => image.currentSrc || image.src),
    );

  const imageLoadOptions = {
    timeout: 10_000,
    intervals: [250, 500, 1_000] as number[],
  };

  try {
    await expect
      .poll(getBrokenImages, {
        message: 'Expected all images inside visual target to load',
        ...imageLoadOptions,
      })
      .toEqual([]);
  } catch (error: unknown) {
    await target.locator('img').evaluateAll((images) => {
      for (const image of images) {
        if (
          image instanceof HTMLImageElement &&
          (!image.complete || image.naturalWidth === 0) &&
          image.src
        ) {
          const separator = image.src.includes('?') ? '&' : '?';
          image.src = `${image.src}${separator}retry=${Date.now()}`;
        }
      }
    });

    await expect
      .poll(getBrokenImages, {
        message: 'Expected all images inside visual target to load after one retry',
        ...imageLoadOptions,
      })
      .toEqual([]);
  }
}
