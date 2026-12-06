// BT-71: the breakdowns' "Needs" column (break-even win rate), and the win rate coloured against it.
import { createBet, expect, test, viewMenu } from './helpers';

test('BT-71: Needs shows the break-even rate and colours the win rate', async ({ page, request, tag }) => {
  test.setTimeout(60_000);
  const add = (sport: string, result: string, odds: number) => createBet(request, { betText: `${tag} ${sport}`, stake: 10, odds, result, legs: [{ sport: `${tag} ${sport}`, selection: 'x', odds }] });
  // Up: 6 won / 4 lost at 2.00 → 60% against 50%; Down: 4 won / 6 lost at 1.80 → 40% against 55.6%; Few: 1 bet
  for (let i = 0; i < 10; i++) await add('Up', i < 6 ? 'won' : 'lost', 2);
  for (let i = 0; i < 10; i++) await add('Down', i < 4 ? 'won' : 'lost', 1.8);
  await add('Few', 'lost', 4);

  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('tablist', { name: 'Break down by' }).getByRole('tab', { name: 'Sport', exact: true }).click();
  await expect(page.getByRole('columnheader', { name: 'Needs' })).toBeVisible();

  const up = page.getByTestId('analytics-row').filter({ hasText: `${tag} Up` });
  await expect(up.getByTestId('cell-needs')).toHaveText('50.0%');
  await expect(up.getByTestId('cell-winrate')).toHaveAttribute('data-vs', 'above');
  await expect(up.getByTestId('cell-winrate')).toHaveAttribute('title', '10.0 points over');

  const down = page.getByTestId('analytics-row').filter({ hasText: `${tag} Down` });
  await expect(down.getByTestId('cell-needs')).toHaveText('55.6%');
  await expect(down.getByTestId('cell-winrate')).toHaveAttribute('data-vs', 'below');

  // a small sample keeps its number but no colour
  const few = page.getByTestId('analytics-row').filter({ hasText: `${tag} Few` });
  await expect(few.getByTestId('cell-needs')).toHaveText('25.0%');
  await expect(few.getByTestId('cell-winrate')).not.toHaveAttribute('data-vs', /./);
});
