// BT-96: the Analytics "On the line" box: missed by 1, exactly on the line, and the bets missing a final number.
import { createBet, expect, test } from './helpers';

test('BT-96: the box counts missed by 1 and exactly on the line, and each count lists its bets', async ({ page, request, tag }) => {
  const leg = (selection: string, actual: string) => ({ sport: 'Basketball', game: `${tag} game`, market: 'Points', selection, odds: 2, result: 'pending', actual });
  await createBet(request, { betText: `${tag} miss`, result: 'lost', legs: [leg(`${tag} Shai 30+ pts`, '29')] });
  await createBet(request, { betText: `${tag} exact`, result: 'won', legs: [leg(`${tag} over 24.5`, '25')] });
  await createBet(request, { betText: `${tag} blank`, result: 'won', legs: [leg(`${tag} Jokic 10+ ast`, '')] });

  await page.goto('/analytics');
  await page.getByRole('radiogroup', { name: 'Period' }).getByRole('radio', { name: 'All' }).click();
  const box = page.getByTestId('line-hits');
  await expect(box).toBeVisible();
  await expect(box.getByTestId('line-missed-value')).not.toHaveText('0');
  await expect(box.getByTestId('line-exactly-share')).toHaveText(/%$/);
  await expect(box.getByTestId('line-counted')).toContainText(/Counted on \d+ of \d+ bets/);

  await box.getByTestId('line-missed').click();
  const list = box.getByTestId('line-list');
  await expect(list.getByRole('heading', { name: 'Missed by 1' })).toBeVisible();
  await expect(list.getByTestId('line-item').filter({ hasText: `${tag} Shai 30+ pts` })).toContainText('final 29');
  await expect(list.getByTestId('line-item').filter({ hasText: `${tag} over 24.5` })).toHaveCount(0);

  await box.getByTestId('line-exactly').click();
  await expect(list.getByRole('heading', { name: 'Exactly on the line' })).toBeVisible();
  await expect(list.getByTestId('line-item').filter({ hasText: `${tag} over 24.5` })).toContainText('final 25');

  await box.getByTestId('line-missing').click();
  await expect(list.getByTestId('line-item').filter({ hasText: `${tag} Jokic 10+ ast` })).toContainText('no final number');
});
