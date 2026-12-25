// BT-208: Analytics "Biggest swings": the night of the worked example is first, opens to its picks and their bets, and
// "Near misses only" keeps it.
import { createBet, expect, test, viewMenu } from './helpers';

test('BT-208: the biggest night first, opened to its three groups of bets; near misses; back', async ({ page, request, tag }) => {
  // only this test's bets reach the page, whatever else the database holds
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book.includes(tag)) });
  });
  const make = (selection: string, stake: number, odds: number, result: string, over: Record<string, unknown> = {}, actual = '') =>
    createBet(request, { book: tag, stake, odds, result, legs: [{ sport: 'NBA', game: 'Mavericks vs Kings', market: 'Points', selection, actual }], ...over });
  const ladder = { goalRungs: null, goalAmount: null, taken: false };
  const dutch = async (id: string, stake: number, over: Record<string, unknown> = {}) => {
    await make('Acuff 30 pts', stake, 3.85, 'lost', { dutchId: `${tag}-${id}`, ...over }, '28');
    await make('Acuff 10 ass', stake, 3.5, 'won', { dutchId: `${tag}-${id}`, ...over });
  };
  await dutch('d1', 476.19);
  await dutch('d2', 476.19);
  await dutch('d3', 1664.31, { rolloverId: `${tag}-lad`, ladder });
  for (const [id, stake] of [['r1', 1550], ['r2', 1580]] as const) {
    await make('Kings ML', 1000, stake / 1000, 'won', { rolloverId: `${tag}-${id}`, banked: true });
    await make('Acuff 4 4q pts', stake, 1.37, 'lost', { rolloverId: `${tag}-${id}`, part: '4q', had: 26 }, '2');
  }
  await make('Jokic 10 reb', 1000, 3, 'won', { gameDate: '2000-01-02' }, '14');

  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  const box = page.getByTestId('big-swings');
  const nights = box.getByTestId('swing-night');
  // the third: the Kings of the rollovers' first bets (BT-218)
  await expect(nights).toHaveCount(3);
  const first = nights.first();
  await expect(first).toContainText('Acuff');
  await expect(first).toContainText('Mavericks @ Kings');
  await expect(first.getByTestId('swing-money')).toHaveText(/^-R\$\s14\.362,35$/);

  await first.getByRole('button').first().click();
  const pick = first.getByTestId('swing-pick').first();
  await expect(pick).toContainText('needed 30 · had 28 · missed by 2');
  await expect(pick.getByTestId('swing-group')).toHaveCount(3);
  await expect(pick.locator('[data-kind=dutch]')).toContainText('3.666,66');
  await expect(pick.locator('[data-kind=ladder]')).toContainText('still riding');
  await expect(pick.locator('[data-kind=rollover]')).toContainText('4.288,10');
  await expect(pick.locator('[data-kind=rollover]')).toContainText('had 26 coming in');
  if (process.env.SHOT) await box.screenshot({ path: `${process.env.SHOT}-208.png` });

  await box.getByRole('switch', { name: 'Near misses only' }).click();
  await expect(nights).toHaveCount(1);
  await expect(first).toContainText('Acuff');
  await expect(first.getByTestId('swing-pick')).toHaveCount(1);
  // each click is a step of the browser's back
  await page.goBack();
  await expect(nights).toHaveCount(3);

  await box.getByRole('button', { name: 'Paid me' }).click();
  await expect(nights).toHaveCount(3);
  await box.getByRole('button', { name: 'Cost me' }).click();
  await expect(nights).toHaveCount(1);
  await expect(first.getByTestId('swing-other')).toHaveCount(0);
});
