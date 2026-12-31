// BT-329: Analytics splits his NBA bets by the "TV game" tick, and a row opens its bets.
import { createBet, expect, test } from './helpers';

test('BT-329: TV games and the others, NBA bets only, each row opening its bets', async ({ page, request, tag }) => {
  // only this test's bets reach the page, whatever else the database holds
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book === tag) });
  });
  const make = (sport: string, over = {}) => createBet(request, { book: tag, betText: `${tag} ${sport}`, legs: [{ sport, game: 'Suns @ Jazz', market: 'Points', selection: `${tag} pick`, odds: 2 }], ...over });
  const tv = await make('NBA', { tvGame: true, result: 'won' });
  await make('NBA', { result: 'lost' });
  await make('Tennis', { tvGame: true, result: 'won' });

  await page.goto('/analytics');
  await page.getByRole('tablist', { name: 'Break down by' }).getByRole('tab', { name: 'TV game' }).click();
  const table = page.getByRole('table', { name: 'By tv game' });
  await expect(table.locator('thead')).toContainText('TV game (NBA only)');
  const lines = table.locator('tbody tr');
  await expect(lines).toHaveCount(2);
  await expect(lines.nth(0)).toContainText('1W/0L');
  await expect(lines.nth(1)).toContainText('Not a TV game');
  await expect(lines.nth(1)).toContainText('0W/1L');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-329.png`, fullPage: true });
  await lines.nth(0).click();
  await expect(page).toHaveURL(/tv=tv/);
  await expect(page.getByTestId('bet-row')).toHaveCount(1);
  await expect(page.locator(`tr[data-bet-id="${tv.id}"]`)).toBeVisible();
  await expect(page.locator('[data-testid=filter-chip][data-group=tv]')).toContainText('TV game: TV game');
});
