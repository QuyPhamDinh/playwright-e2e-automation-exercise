import { expect, type Locator, type Page } from '@playwright/test';

export async function waitForVisualStability(page: Page, target: Locator): Promise<void> {
  await expect(target).toBeVisible();
  await target.scrollIntoViewIfNeeded();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });

  const getUnloadedImages = async (): Promise<string[]> =>
    target.locator('img').evaluateAll((images) =>
      images
        .filter((image): image is HTMLImageElement => image instanceof HTMLImageElement)
        .filter((image) => !image.complete || image.naturalWidth === 0)
        .map((image) => image.currentSrc || image.src || '<image without src>'),
    );

  const waitForImages = async (): Promise<string[]> => {
    const deadline = Date.now() + 10_000;
    let unloadedImages = await getUnloadedImages();
    while (unloadedImages.length > 0 && Date.now() < deadline) {
      await page.waitForTimeout(250);
      unloadedImages = await getUnloadedImages();
    }
    return unloadedImages;
  };

  let unloadedImages = await waitForImages();
  if (unloadedImages.length > 0) {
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
    unloadedImages = await waitForImages();
  }

  if (unloadedImages.length > 0) {
    throw new Error(`Images did not load successfully: ${unloadedImages.join(', ')}`);
  }
}
