// BT-201: a dutch that is a ladder's rung shows its "No brainer" mark on its own line, as outside a ladder.
import { betsTagged, createBet, expect, openRungs, rowMenu, saved, test } from './helpers';

test('BT-201: the rung line of a marked dutch has the chip on both pages, and its menu takes it off', async ({ page, request, tag }) => {
  for (const n of ['one', 'two'])
    await createBet(request, { rolloverId: `la-${tag}`, ladder: { goalRungs: null, goalAmount: null, taken: false }, dutchId: `du-${tag}`, odds: 3, noBrainer: true, legs: [{ selection: `${tag} ${n}`, odds: 3 }] });
  const rung = page.getByTestId('dutch-rung-row');
  const split = page.getByTestId('bet-row').filter({ hasText: `${tag} one` });
  for (const path of ['/', `/ladders?sel=rollover:la-${tag}`]) {
    await page.goto(path);
    if (path === '/') await page.getByLabel('Search bets').fill(tag);
    else await openRungs(page);
    await expect(rung.getByTestId('no-brainer-chip')).toHaveCount(1);
    await expect(split.getByTestId('no-brainer-chip')).toHaveCount(1);
  }
  await rowMenu(rung, 'Remove no brainer');
  await expect(rung.getByTestId('no-brainer-chip')).toHaveCount(0);
  await saved(page);
  expect((await betsTagged(request, tag)).map((b) => b.noBrainer)).toEqual([false, false]);
});
