// BT-173: Analytics' "Banked wins" tab: per sport, the ranges the wins were banked at and the line moved.
import type { APIRequestContext } from '@playwright/test';
import { createBet, expect, test } from './helpers';

test('BT-173: banked wins per sport, with the line at 1.70 and 2.00', async ({ page, request, tag }) => {
  const [A, B] = [`${tag} Hoops`, `${tag} Soccer`];
  const legs = (sport: string) => [{ sport, selection: 'x', odds: 1.5 }];
  const shot = async (r: APIRequestContext, sport: string, id: string, odds: number, next?: { odds: number; result: string }) => {
    const base = { betText: `${tag} ${id}`, legs: legs(sport), rolloverId: `ro-${tag}-${id}` };
    await createBet(r, { ...base, stake: 100, odds, result: 'won', banked: !next });
    if (next) await createBet(r, { ...base, stake: 100 * odds, ...next });
  };
  await shot(request, A, 'one', 1.4, { odds: 1.5, result: 'won' });
  await shot(request, A, 'two', 1.75, { odds: 1.2, result: 'lost' });
  await shot(request, A, 'three', 1.5);
  await shot(request, B, 'four', 1.2, { odds: 1.5, result: 'won' });
  await createBet(request, { betText: `${tag} plain`, legs: legs(A), stake: 100, odds: 1.9, result: 'won' });

  await page.goto('/analytics');
  await page.getByRole('tab', { name: 'Banked wins' }).click();
  await expect(page).toHaveURL(/tab=banked$/);
  const block = (name: string) => page.getByTestId('bank-block').filter({ has: page.getByTestId('bank-sport').filter({ hasText: name }) });
  await expect(block('All sports')).toBeVisible();
  const hoops = block(A);
  await expect(hoops.getByTestId('bank-waiting')).toHaveText('1 still waiting: +R$ 50,00 banked, still riding');
  const row = (label: string) => hoops.getByTestId('bank-row').filter({ hasText: label });
  await expect(row('1.33–1.50 (Semi)')).toContainText('+R$ 110,00');
  await expect(row('1.33–1.50 (Semi)').getByTestId('bank-diff')).toHaveText('+R$ 70,00');
  await expect(row('1.70–1.79').getByTestId('bank-diff')).toHaveText('-R$ 175,00');
  await expect(row('Total').getByTestId('bank-count')).toHaveText('2');
  await expect(row('Total').getByTestId('bank-conversion')).toHaveText('50.0%');
  await expect(hoops.getByTestId('line-row')).toHaveText(['Line at 1.70: you would have +R$ 185,00 (R$ 175,00 more)', 'Line at 1.80 (now): +R$ 10,00', /^Line at 2\.00: can't tell\. You never rolled your 1 win at 1\.80–1\.99\./]);
  await expect(block(B).getByTestId('line-row').last()).toHaveText('Line at 2.00: you would have +R$ 80,00 (the same)');
  if (process.env.SHOT)
    for (const width of [1600, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.screenshot({ path: `${process.env.SHOT}-173-${width}.png`, fullPage: true });
    }
});
