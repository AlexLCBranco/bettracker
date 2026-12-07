// A dutch whose winning split was rolled into a shot is shown with that shot as one block, on the day of the shot's
// newest bet, with the block's own result under it (the dutch alone says "Won"; dutch + shot lost).
import { createBet, expect, test } from './helpers';

test('a dutch and the rollover its split started sit together, with their result as one bet', async ({ page, request, tag }) => {
  const id = tag.replace(/[^A-Za-z0-9_-]/g, '');
  const d = `${id}-d`;
  const ro = `ro-${id}`;
  await createBet(request, { dutchId: d, rolloverId: ro, banked: true, betText: `${tag} home`, stake: 50, odds: 3, result: 'won', money: 'real', placedDate: '2000-01-01', gameDate: '2000-01-01' });
  await createBet(request, { dutchId: d, betText: `${tag} away`, stake: 50, odds: 2.2, result: 'lost', money: 'real', placedDate: '2000-01-01', gameDate: '2000-01-01' });
  await createBet(request, { rolloverId: ro, betText: `${tag} next`, stake: 150, odds: 1.5, result: 'lost', money: 'real', placedDate: '2000-01-03', gameDate: '2000-01-03' });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);

  // one day, the shot's newest: the dutch has left its own day
  await expect(page.getByTestId('day-header')).toHaveCount(1);
  await expect(page.getByTestId('day-header')).toHaveAttribute('data-date', '2000-01-03');
  await expect(page.getByTestId('day-totals')).toContainText('1 bet');
  await expect(page.getByTestId('day-record')).toHaveText('0W 1L');
  await expect(page.getByTestId('day-net-real')).toHaveText(/-R\$\s100,00/);

  // the dutch, then its shot right under it (no gap between them), then what they made together
  await expect(page.getByTestId('dutch-row').getByTestId('result')).toHaveText('Won');
  await expect(page.getByTestId('rollover-row').getByTestId('result')).toHaveText('Lost');
  await expect(page.getByTestId('row-gap')).toHaveCount(0);
  const kinds = await page.locator('[data-testid="dutch-row"], [data-testid="rollover-row"], [data-testid="block-total"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
  expect(kinds).toEqual(['dutch-row', 'rollover-row', 'block-total']);
  const total = page.getByTestId('block-total');
  await expect(total).toHaveAttribute('data-outcome', 'lost');
  await expect(total).toContainText('Dutch + rollover');
  await expect(total.getByTestId('profit')).toHaveText(/-R\$\s100,00/);
  await expect(total.getByTestId('result')).toHaveText('Lost');
  await expect(page.getByTestId('stat-record')).toHaveText('0W / 1L');
});
