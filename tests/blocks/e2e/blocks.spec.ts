import { expect, test, type Page } from '@playwright/test';
import { startTestServers } from '../../poker/helpers/server.js';

/** Bright, saturated pixels = drawn blocks (the empty well is dark blue-grey). */
async function blockPixels(page: Page): Promise<number> {
  return page.locator('.blocks-well canvas').evaluate((canvas: HTMLCanvasElement) => {
    const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      const max = Math.max(data[i]!, data[i + 1]!, data[i + 2]!), min = Math.min(data[i]!, data[i + 1]!, data[i + 2]!);
      if (max > 150 && max - min > 60) count++;
    }
    return count;
  });
}

test('blocks opens from the lobby, draws pieces, pauses and saves a record at game over', async ({ page }) => {
  const servers = await startTestServers();
  try {
    await page.goto(servers.origin);
    await page.getByRole('link', { name: /Blokovi/ }).click();
    await expect(page).toHaveURL(`${servers.origin}/blocks`);
    await expect(page).toHaveTitle('Blokovi · Retro Games');
    await expect(page.getByRole('button', { name: 'Nova igra' })).toHaveAttribute('aria-current', 'true');

    await page.keyboard.press('Enter');
    await expect(page.getByTestId('blocks-score')).toHaveText('0');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Space');
    await expect(page.getByTestId('blocks-score')).not.toHaveText('0');
    expect(await blockPixels(page)).toBeGreaterThan(1500);

    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: 'Pauza' })).toBeVisible();
    await page.keyboard.press('Enter');

    for (let i = 0; i < 80; i++) {
      if (await page.getByRole('heading', { name: 'Kraj igre' }).isVisible()) break;
      await page.keyboard.press('Space');
    }
    await expect(page.getByRole('heading', { name: 'Kraj igre' })).toBeVisible();
    await expect(page.getByText('Novi rekord!')).toBeVisible();
    const finalScore = await page.getByTestId('blocks-score').textContent();

    await page.reload();
    await page.getByRole('button', { name: 'Rekordi' }).click();
    await expect(page.getByRole('button', { name: /Klasično/ })).toContainText(finalScore!);
  } finally { await servers.close(); }
});

test('blocks fits a phone screen and plays with touch buttons', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const servers = await startTestServers();
  try {
    await page.goto(`${servers.origin}/blocks`);
    await expect(page.locator('.blocks-well')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.getByRole('button', { name: 'Spusti odmah' })).toBeVisible();

    await page.getByRole('button', { name: 'Nova igra' }).tap();
    await page.getByRole('button', { name: 'Okreni', exact: true }).tap();
    await page.getByRole('button', { name: 'Spusti odmah' }).tap();
    await expect(page.getByTestId('blocks-score')).not.toHaveText('0');

    // Right panel must not be covered by the well.
    const well = await page.locator('.blocks-well').boundingBox();
    const next = await page.locator('.blocks-right .blocks-panel').boundingBox();
    expect(well!.x + well!.width).toBeLessThanOrEqual(next!.x + 1);
  } finally { await servers.close(); await context.close(); }
});
