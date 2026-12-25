// BT-222: a no brainer is marked by its chip only: its row, its rung and its line on the ladder card have the background of their neighbours.
import { createBet, expect, test } from './helpers';
import { HOST, hostPage } from './kitHost';

test('BT-222: no fill on a no-brainer row, leg or rung, and the chip stays', async ({ page, request, tag }) => {
  const legs = (n: string, noBrainer: boolean) => [{ selection: `${tag} ${n}`, odds: 2, noBrainer }];
  const yes = await createBet(request, { betText: `${tag} yes`, noBrainer: true, legs: legs('yes', true) });
  const no = await createBet(request, { betText: `${tag} no`, legs: legs('no', false) });
  const ladder = { rolloverId: `la-${tag}`, ladder: { goalRungs: null, goalAmount: null, taken: false } };
  await createBet(request, { betText: `${tag} rung one`, ...ladder, result: 'won', stake: 10, noBrainer: true, legs: legs('rung one', true) });
  await createBet(request, { betText: `${tag} rung two`, ...ladder, stake: 20, legs: legs('rung two', false) });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.mouse.move(0, 0);
  const paint = (l: ReturnType<typeof page.locator>) => l.evaluate((tr) => [tr, ...tr.children].map((e) => `${getComputedStyle(e).backgroundColor} ${getComputedStyle(e).backgroundImage}`));
  const row = (id: string) => page.locator(`[data-bet-id="${id}"]`);
  await expect(row(yes.id).getByTestId('no-brainer-chip')).toHaveCount(1);
  await expect(row(no.id).getByTestId('no-brainer-chip')).toHaveCount(0);
  expect(await paint(row(yes.id))).toEqual(await paint(row(no.id)));
  const rungs = page.locator('[data-rung]');
  await expect(rungs).toHaveCount(2);
  await expect(rungs.locator('[data-testid=no-brainer-chip]')).toHaveCount(1);
  expect(await paint(rungs.nth(0))).toEqual(await paint(rungs.nth(1)));

  // the whiteboard's card
  await hostPage(page, `const a = await (await fetch(kit.ladderUrl(new URLSearchParams(location.search).get('id')))).json();
      show(jsxRuntime.jsx(kit.LadderCard, { ladder: a }));`);
  await page.goto(`${HOST}?id=${encodeURIComponent(ladder.rolloverId)}`);
  const lines = page.getByTestId('ladder-card').locator('[data-kind=rung]');
  await expect(lines).toHaveCount(2);
  await expect(lines.filter({ hasText: 'No brainer' })).toHaveCount(1);
  const fill = (l: typeof lines) => l.evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(await fill(lines.nth(0))).toBe(await fill(lines.nth(1)));
});
