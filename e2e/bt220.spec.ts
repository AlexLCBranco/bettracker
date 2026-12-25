// BT-220: under the two counts of "On the line", how far from the line the overs ended, round numbers apart, and the
// losses on the hook of a round number; every count opens its bets.
import { createBet, expect, test } from './helpers';

test('BT-220: the table counts by distance, and a click on a cell lists exactly those bets', async ({ page, request, tag }) => {
  // only this test's bets reach the page, whatever else the database holds
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book.includes(tag)) });
  });
  const add = (selection: string, actual: string, result: string) =>
    createBet(request, { book: tag, betText: '', result, legs: [{ sport: 'Basketball', game: `${tag} game`, market: 'Points', selection, odds: 2, result: 'pending', actual }] });
  await add('Shai 30+ pts', '29', 'lost');
  await add('Luka 25+ pts', '24', 'lost');
  await add('Morant 20 pts', '20', 'won');
  await add('Tatum over 20.5 pts', '20', 'lost');
  await add('Sabonis under 9.5 reb', '10', 'lost');
  for (let i = 0; i < 7; i++) await add(`Player${i} 20+ pts`, '35', 'won');

  await page.goto('/analytics');
  await page.getByRole('radiogroup', { name: 'Period' }).getByRole('radio', { name: 'All' }).click();
  const box = page.getByTestId('line-hits');
  const table = box.getByRole('table', { name: 'How far from the line' });
  await expect(table.getByRole('columnheader')).toHaveText(['Over lines', '2 short', '1 short', 'Exactly', '1 over', '2 over', 'Further']);
  await expect(table.getByTestId('line-round-short1')).toHaveText('220.0%'); // 2, 20.0%
  await expect(table.getByTestId('line-round-further')).toHaveText('770.0%');
  await expect(table.getByTestId('line-other-short1')).toHaveText('1100.0%');
  await expect(table.getByTestId('line-all-short1')).toHaveText(/^3/);
  // 10 round ones, 1 other: only the second is a small sample
  await expect(table.locator('[data-row=round]')).not.toHaveAttribute('data-small');
  await expect(table.locator('[data-row=other]')).toHaveAttribute('data-small', 'true');
  // the counts above keep the under
  await expect(box.getByTestId('line-missed-value')).toHaveText('4');

  const items = box.getByTestId('line-item');
  await table.getByTestId('line-round-short1').click();
  await expect(box.getByRole('heading', { name: 'Needed a round number: 1 short' })).toBeVisible();
  await expect(items).toHaveCount(2);
  await expect(items.filter({ hasText: 'Shai 30+ pts' })).toContainText('final 29');
  await expect(items.filter({ hasText: 'Luka 25+ pts' })).toContainText('final 24');
  if (process.env.SHOT) await box.screenshot({ path: `${process.env.SHOT}-220.png` });

  await expect(box.getByTestId('line-hook')).toHaveText('1');
  await box.getByTestId('line-hook').click();
  await expect(box.getByRole('heading', { name: 'Lost on the hook of a round number' })).toBeVisible();
  await expect(items).toHaveCount(1);
  await expect(items).toContainText('Tatum over 20.5 pts');
});
