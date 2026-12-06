// BT-72: the profit chart's drawdown line (worst drop from a peak, and how far under the peak now).
import { createBet, expect, test, viewMenu } from './helpers';

test('BT-72: the drawdown line under the profit chart', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} won`, stake: 100, odds: 2, result: 'won', placedDate: '2000-01-08', gameDate: '2000-01-08' });
  await createBet(request, { betText: `${tag} lost`, stake: 40, result: 'lost', placedDate: '2000-01-09', gameDate: '2000-01-09' });
  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  await page.getByTestId('period-switch').getByRole('radio', { name: 'All' }).click();

  await expect(page.getByTestId('profit-chart')).toBeVisible();
  const line = page.getByTestId('drawdown');
  if (process.env.E2E_BASE_URL) {
    // the live site has real bets too: only that the line is there
    await expect(line).toContainText('Now:');
    return;
  }
  // the local database holds only this test's bets
  await expect(line).toHaveText('Worst drop: -R$ 40,00 (08/01 → 09/01) · Now: R$ 40,00 under the peak');
});
