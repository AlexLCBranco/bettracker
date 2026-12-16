// BT-108: a Today tab on the Bets page: today's bets (the app's day, ends 05:00), the one added last at the top.
import { createBet, expect, test } from './helpers';

test('BT-108: Today shows the bet added last as its first row; the URL keeps ?tab=today', async ({ page, request, tag }) => {
  await page.goto('/');
  // the app's day in the browser's zone: the day ends at 05:00
  const today = await page.evaluate(() => {
    const d = new Date(Date.now() - 5 * 3600_000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const older = await createBet(request, { betText: `${tag} older`, placedDate: today, gameDate: today, result: 'won' });
  const newer = await createBet(request, { betText: `${tag} newer`, placedDate: today, gameDate: today });
  await createBet(request, { betText: `${tag} long ago` });
  await page.reload();

  await page.getByRole('tab', { name: /^Today/ }).click();
  await expect(page).toHaveURL(/[?&]tab=today/);
  await page.getByLabel('Search bets').fill(tag);
  const rows = page.getByTestId('bet-row');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toHaveAttribute('data-bet-id', newer.id);
  await expect(rows.nth(1)).toHaveAttribute('data-bet-id', older.id);
  await expect(page.getByTestId('day-header')).toHaveCount(0);
  await expect(page.getByTestId('today-tab-count')).toHaveText('2');

  // a reload stays on Today; the default tab is still All
  await page.reload();
  await expect(page.getByRole('tab', { name: /^Today/ })).toHaveAttribute('aria-selected', 'true');
  await page.goto('/');
  await expect(page.getByRole('tab', { name: 'All' })).toHaveAttribute('aria-selected', 'true');

  // nothing today under a search that matches only the old bet
  await page.goto('/?tab=today');
  await page.getByLabel('Search bets').fill(`${tag} long ago`);
  await expect(page.getByText('No bets placed or finishing today.')).toBeVisible();
});
