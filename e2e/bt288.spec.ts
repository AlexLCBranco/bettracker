// BT-288: after a bet on part of a game, "got 1 of 4 · 11 → 12" in place of "had 11 → needs 15 → 1 pts (12 in the game)".
import { createBet, expect, test } from './helpers';

test('BT-288: a settled 4Q bet says what he got of what he needed, a pending one what it needs', async ({ page, request, tag }) => {
  const make = (selection: string, over: Record<string, unknown>, actual = '') =>
    createBet(request, { betText: `${tag} ${selection}`, part: '4q', had: 11, legs: [{ sport: 'NBA', selection: `${tag} ${selection}`, actual }], ...over });
  await make('NAW 4 4Q pts', { result: 'lost' }, '1 pts');
  await make('Zion 4 4Q pts', { result: 'pending' });
  await page.goto('/');
  await page.getByRole('tab', { name: /^All/ }).click();
  await page.getByLabel('Search bets').fill(tag);
  const row = (text: string) => page.getByTestId('bet-row').filter({ hasText: text });
  await expect(row('NAW').getByTestId('had')).toHaveText('· got 1 of 4 · 11 → 12');
  await expect(row('NAW').getByTestId('actual')).toHaveCount(0);
  await expect(row('Zion').getByTestId('had')).toHaveText('· needs 4 · has 11');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-288.png` });
});
