// BT-233: "Trade between both teams" is one of the special games: ticked on a dutch, on its row, counted in Analytics.
import { betsTagged, expect, test } from './helpers';

test('BT-233: ticked on a dutch, shown on the row, counted in Analytics', async ({ page, request, tag }) => {
  // only this test's bets reach the page, whatever else the database holds
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { legs: { game: string }[] }[]).filter((b) => b.legs.some((l) => l.game.includes(tag))) });
  });
  await page.goto('/betting-tool');
  await page.getByRole('button', { name: 'Clear all' }).click();
  await page.getByLabel('Total stake').fill('100');
  await page.getByLabel('Selection 1 name').fill('Avdija 30 pts');
  await page.getByLabel('Selection 1 odds').fill('3');
  await page.getByLabel('Selection 2 name').fill('Morant 25 pts');
  await page.getByLabel('Selection 2 odds').fill('3');
  await page.getByRole('button', { name: 'Log as bets' }).click();
  const dialog = page.getByRole('dialog', { name: 'Log dutch' });
  await dialog.getByLabel('Game(s)').fill(`${tag} WAS @ MEM`);
  await dialog.getByLabel('Game(s)').press('Enter');
  await dialog.getByLabel('Money').selectOption('real');
  await dialog.getByLabel('Placed date').fill('01/01/2000');
  await dialog.getByLabel('Game date').fill('01/01/2000');
  await dialog.getByRole('checkbox', { name: 'Special game' }).check();
  await dialog.getByTestId('special-list').getByRole('checkbox', { name: 'Trade between both teams' }).check();
  await dialog.getByRole('button', { name: 'Log 2 bets' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await betsTagged(request, tag)).map((b) => b.special)).toEqual([['Trade between both teams'], ['Trade between both teams']]);

  await page.goto('/history');
  await page.getByLabel('Search bets').fill(tag);
  await expect(page.getByTestId('dutch-row').getByTestId('occasion-chip')).toHaveText(['Trade between both teams']);

  await page.goto('/analytics');
  await page.getByRole('tablist', { name: 'Break down by' }).getByRole('tab', { name: 'Special game' }).click();
  const lines = page.getByRole('table', { name: 'By special game' }).locator('tbody tr');
  await expect(lines).toHaveCount(1);
  await expect(lines.first()).toContainText('Trade between both teams');
  await expect(lines.first().getByTestId('cell-bets')).toHaveText(/^1\(1p\)/);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-233.png` });
  await lines.first().click();
  await expect(page).toHaveURL(/special=trade/);
  await expect(page.getByTestId('dutch-row')).toHaveCount(1);
});
