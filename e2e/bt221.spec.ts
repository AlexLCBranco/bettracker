// BT-221: the bets on one of the ten biggest picks say so on their rows, and the label opens the list on that pick.
import { createBet, expect, test, viewMenu } from './helpers';

test('BT-341: two lines on one stat in one game are one swing: the six rows have the same label', async ({ page, request, tag }) => {
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book.includes(tag)) });
  });
  const maxey = (n: number) => createBet(request, { book: tag, betText: '', part: '4q', had: 33, noBrainer: true, stake: 10, odds: 2, legs: [{ sport: 'NBA', game: 'Sixers @ Knicks', market: 'Points', selection: `Maxey ${n} 4q pts`, odds: 2 }] });
  for (const n of [4, 4, 2, 2, 2, 2]) await maxey(n);
  await page.goto('/');
  await page.getByRole('tab', { name: /^All/ }).click();
  await expect(page.getByTestId('swing-rank')).toHaveText(Array(6).fill('would rank #1 on the swing list'));
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-341-rows.png` });
  await page.getByTestId('swing-rank').first().click();
  const asked = page.getByTestId('swing-list').locator('[data-asked]');
  await expect(asked).toContainText('Maxey 35 pts / 37 pts');
  await expect(asked.getByTestId('swing-list-bet')).toHaveCount(6);
});

test('BT-221: "would rank #1 on the swing list" on every bet of the pick, "#1" once settled, and the click opens the list on it', async ({ page, request, tag }) => {
  // only this test's bets reach the page, whatever else the database holds
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book.includes(tag)) });
  });
  const wemby = { sport: 'NBA', game: 'Spurs @ Knicks', market: 'Points', selection: 'Wemby 30 pts' };
  const solo = (stake: number, odds: number, over = {}) => createBet(request, { book: tag, betText: '', stake, odds, legs: [{ ...wemby, odds }], ...over });
  const rung = await solo(600, 1.9, { rolloverId: `${tag}-lad`, ladder: { goalRungs: null, goalAmount: null, taken: false } });
  const singles = [await solo(100, 2), await solo(100, 2.1)];
  // a smaller one, settled: second on the list
  const other = await createBet(request, { book: tag, betText: '', stake: 50, odds: 2, result: 'lost', legs: [{ sport: 'NBA', game: 'Suns @ Heat', market: 'Points', selection: 'Booker 25 pts', odds: 2 }] });

  await page.goto('/');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: /^All/ }).click();
  const labels = page.getByTestId('swing-rank');
  const row = (id: string) => page.locator(`[data-bet-id="${id}"]`);
  for (const b of singles) await expect(row(b.id).getByTestId('swing-rank')).toHaveText('would rank #1 on the swing list');
  // the rung's is on its header line, once
  await expect(page.getByTestId('rung-row').or(row(rung.id)).getByTestId('swing-rank')).toHaveText('would rank #1 on the swing list');
  await expect(row(other.id).getByTestId('swing-rank')).toHaveText('#1 on the swing list');
  await expect(labels).toHaveCount(4);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-221-rows.png` });

  for (const b of [rung, ...singles]) expect((await request.patch(`/api/bets/${b.id}`, { data: { result: 'lost' } })).ok()).toBe(true);
  await page.reload();
  for (const b of singles) await expect(row(b.id).getByTestId('swing-rank')).toHaveText('#1 on the swing list');
  await expect(row(other.id).getByTestId('swing-rank')).toHaveText('#2 on the swing list');

  await row(singles[0]!.id).getByTestId('swing-rank').click();
  const asked = page.getByTestId('swing-list').locator('[data-asked]');
  await expect(asked).toBeInViewport();
  await expect(asked).toContainText('Wemby 30 pts');
  await expect(asked).toHaveAttribute('data-rank', '1');
  await expect(asked.getByTestId('swing-size')).toHaveText(/^R\$\s1\.550,00$/);
  await expect(asked.getByTestId('swing-came-out')).toHaveText(/^lost -R\$\s800,00$/);
  await expect(asked.getByTestId('swing-list-bet')).toHaveCount(3);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-221-list.png` });
  await asked.getByTestId('swing-list-bet').first().getByRole('link').click();
  await expect(row(rung.id).first()).toBeVisible();
});
