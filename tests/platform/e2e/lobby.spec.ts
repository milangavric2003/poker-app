import { expect, test } from '@playwright/test';
import { startTestServers } from '../../poker/helpers/server.js';

test('lobby lists games, opens poker and returns; deep links and unknown paths work', async ({ page }) => {
  const servers = await startTestServers();
  try {
    await page.goto(servers.origin);
    await expect(page).toHaveTitle('Retro Games');
    await expect(page.getByRole('heading', { level: 1, name: 'RETRO GAMES' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    await page.getByRole('group', { name: 'AI' }).getByRole('button', { name: 'Sa AI' }).click();
    await expect(page.getByRole('link', { name: /Zmijica/ })).toHaveCount(0);
    await expect(page).toHaveURL(`${servers.origin}/?ai=yes`);
    await page.getByRole('button', { name: 'Poništi filtere' }).click();
    await expect(page.getByRole('link', { name: /Zmijica/ })).toBeVisible();

    await page.getByRole('link', { name: /Retro Poker/ }).click();
    await expect(page).toHaveURL(`${servers.origin}/poker`);
    await expect(page.getByText('Izaberi broj botova')).toBeVisible();
    await expect(page).toHaveTitle('Retro Poker · Retro Games');

    await page.getByRole('link', { name: 'Nazad u lobi' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'RETRO GAMES' })).toBeVisible();
    await page.goBack();
    await expect(page.getByText('Izaberi broj botova')).toBeVisible();

    // Direct load of a game path relies on the SPA fallback.
    await page.goto(`${servers.origin}/poker`);
    await expect(page.getByText('Izaberi broj botova')).toBeVisible();
    await page.goto(`${servers.origin}/no-such-game`);
    await expect(page.getByRole('alert')).toHaveText('Igra nije pronađena.');
  } finally { await servers.close(); }
});
