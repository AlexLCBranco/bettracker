// BT-368: a bet on one more assist, placed with the earlier line already in, ranks by its own size.
import { createBet, expect, test } from './helpers';

test('BT-368: "1 4q ass" with 6 coming in is a swing of its own, under the 6 assists already won', async ({ page, request, tag }) => {
  // only this test's bets reach the page, whatever else the database holds
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book === tag) });
  });
  const murray = (selection: string, stake: number, over: object) => createBet(request, { book: tag, betText: '', stake, odds: 2, legs: [{ sport: 'NBA', game: 'Nuggets @ Thunder', market: 'Assists', selection, odds: 2 }], ...over });
  const six = [await murray('Murray 6 ass', 300, { result: 'won' }), await murray('Murray 6 ass', 200, { result: 'won' })];
  const other = await createBet(request, { book: tag, betText: '', stake: 100, odds: 2, result: 'lost', legs: [{ sport: 'NBA', game: 'Suns @ Heat', market: 'Points', selection: 'Booker 25 pts', odds: 2 }] });
  const more = await murray('Murray 1 4q ass', 50, { part: '4q', had: 6, situation: 'live' });
  await page.goto('/');
  await page.getByRole('tab', { name: /^All/ }).click();
  const rank = (id: string) => page.locator(`[data-bet-id="${id}"]`).getByTestId('swing-rank');
  for (const b of six) await expect(rank(b.id)).toHaveText('#1 on the swing list');
  await expect(rank(other.id)).toHaveText('#2 on the swing list');
  await expect(rank(more.id)).toHaveText('would rank #3 on the swing list');
  await rank(more.id).click();
  const asked = page.getByTestId('swing-list').locator('[data-asked]');
  await expect(asked.getByTestId('swing-size')).toHaveText(/^R\$\s100,00$/);
  await expect(asked.getByTestId('swing-list-bet')).toHaveCount(1);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-368.png` });
});
