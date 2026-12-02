import { expect, test, type Page } from '@playwright/test';
import { startTestServers } from '../../poker/helpers/server.js';

/** Count canvas pixels painted in the LCD ink colour of the default background. */
async function inkPixels(page: Page): Promise<number> {
  return page.locator('canvas.lcd-board').evaluate((canvas: HTMLCanvasElement) => {
    const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] === 0x28 && data[i + 1] === 0x30 && data[i + 2] === 0x10) count++;
    return count;
  });
}

test('snake opens from the lobby, draws the board, pauses and keeps points after a crash', async ({ page }) => {
  const servers = await startTestServers();
  try {
    await page.goto(servers.origin);
    await page.getByRole('link', { name: /Zmijica/ }).click();
    await expect(page).toHaveURL(`${servers.origin}/snake`);
    await expect(page).toHaveTitle('Zmijica · Retro Games');
    await expect(page.getByRole('button', { name: 'Nova igra' })).toHaveAttribute('aria-current', 'true');

    // Level 9 on the walled box so the crash comes quickly.
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: /Kutija/ }).click();

    await page.getByRole('button', { name: 'Nova igra' }).click();
    await expect(page.getByTestId('snake-score')).toHaveText('0000');
    expect(await inkPixels(page)).toBeGreaterThan(100);

    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Nastavi' })).toHaveAttribute('aria-current', 'true');
    await page.keyboard.press('Enter');
    await expect(page.getByText('Kraj igre!')).toBeVisible({ timeout: 10_000 });

    await page.reload();
    await expect(page.getByRole('button', { name: /Nivo/ })).toContainText('9');
    await expect(page.getByText('Rekord · Kutija')).toBeVisible();
  } finally { await servers.close(); }
});

test('snake fits a phone screen and plays with the on-screen keypad', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  const servers = await startTestServers();
  try {
    await page.goto(`${servers.origin}/snake`);
    await expect(page.locator('.phone')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    await page.getByRole('button', { name: 'Izaberi (5)' }).click();
    await expect(page.getByTestId('snake-score')).toBeVisible();
    await page.getByRole('button', { name: 'Gore (2)' }).click();
    await page.getByRole('button', { name: 'Taster C (nazad)' }).click();
    await expect(page.getByRole('button', { name: 'Nastavi' })).toBeVisible();
  } finally { await servers.close(); }
});
