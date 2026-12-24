// BT-190: in the units view a day's total is what its cards add up to (the owner's 22 Dec: +0,75u, +0,75u, -1u said +0,48u).
import { createBet, expect, test, viewMenu } from './helpers';

test('a day of two double wins on ladders and a lost dutch: the header is the sum of its cards', async ({ page, request, tag }) => {
  const day = { placedDate: '2000-01-04', gameDate: '2000-01-04', money: 'hypothetical', unitSize: 1000 };
  for (const [d, result] of [['a', 'won'], ['b', 'won'], ['c', 'lost']] as const) {
    await createBet(request, { ...day, betText: `${tag} ${d}1`, dutchId: `${tag}-${d}`, stake: 453.9, odds: 3.85, result });
    await createBet(request, { ...day, betText: `${tag} ${d}2`, dutchId: `${tag}-${d}`, stake: 546.1, odds: 3.2, result });
    if (result === 'won')
      await createBet(request, { ...day, placedDate: '2000-01-05', gameDate: '2000-01-05', betText: `${tag} rung ${d}`, rolloverId: `${tag}-L${d}`, ladder: { goalRungs: null, goalAmount: null, taken: false }, source: { kind: 'dutch-win', dutch: `${tag}-${d}` }, stake: 1747.52, odds: 2 });
  }
  await page.goto('/');
  const panel = await viewMenu(page);
  await panel.getByRole('radio', { name: 'Hypothetical H$' }).click();
  await page.keyboard.press('Escape');
  await page.evaluate(() => localStorage.setItem('bettracker:units-view', 'units'));
  await page.goto('/analytics?tab=calendar&month=2000-01');
  const cell = page.locator('[data-testid=cal-day][data-date="2000-01-04"]');
  await expect(cell.getByTestId('cal-net')).toHaveText('+0,5u');
  await cell.click();
  await expect(page.getByTestId('panel-net')).toHaveText('+0,5u');
  await expect(page.getByTestId('card-net')).toHaveCount(3);
  const cards = await page.getByTestId('card-net').allTextContents();
  expect(cards.map((t) => Number(t.replace('u', '').replace(',', '.'))).reduce((s, n) => s + n, 0)).toBeCloseTo(0.5, 6);
  await page.goto('/?day=2000-01-04');
  await expect(page.locator('[data-testid=day-header][data-date="2000-01-04"]').getByTestId('day-net-hypothetical')).toContainText('+0,5u');
});
