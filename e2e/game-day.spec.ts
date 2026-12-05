// The All tab is grouped by game date (latest game first): a bet placed days ahead sits under its game's day, and a
// row shows "game …" only when its game is on another day than its header (here, a dutch split).
import { createBet, expect, test, viewMenu } from './helpers';

test('All: bets under their game date, a game date on the row only when it differs from the header', async ({ page, request, tag }) => {
  const early = await createBet(request, { betText: `${tag} placed early`, placedDate: '2000-01-01', gameDate: '2000-01-05' });
  const late = await createBet(request, { betText: `${tag} placed late`, placedDate: '2000-01-06', gameDate: '2000-01-02' });
  const d = `${tag}-gd`.replace(/[^A-Za-z0-9_-]/g, '');
  await createBet(request, { betText: '', dutchId: d, placedDate: '2000-01-01', gameDate: '2000-01-03', legs: [{ selection: `${tag} Home`, odds: 2 }] });
  const split2 = await createBet(request, { betText: '', dutchId: d, placedDate: '2000-01-01', gameDate: '2000-01-04', legs: [{ selection: `${tag} Away`, odds: 2 }] });

  await page.goto('/');
  await (await viewMenu(page)).getByRole('radio', { name: 'All' }).click();
  await page.getByLabel('Search bets').fill(tag);

  await expect(page.getByTestId('day-header')).toHaveCount(3);
  const days = await page.getByTestId('day-header').evaluateAll((els) => els.map((e) => e.getAttribute('data-date')));
  expect(days).toEqual(['2000-01-05', '2000-01-03', '2000-01-02']);
  for (const b of [early, late]) await expect(page.locator(`[data-bet-id="${b.id}"]`).getByTestId('game-date')).toHaveCount(0);
  await expect(page.locator(`[data-dutch-id="${d}"]`).getByTestId('game-date')).toHaveCount(0);
  await expect(page.locator(`[data-bet-id="${split2.id}"]`).getByTestId('game-date')).toHaveText('game 4 Jan 2000');
});
