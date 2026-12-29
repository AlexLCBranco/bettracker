// BT-118: a lost rollover (a won leg, then a dutch whose both splits lost) shows its total odds, never "@ 0.00", on
// the Bets row and the day panel's card, with what it would have paid on hover; the day's profit is unchanged.
import { createBet, expect, panelAsCards, test, viewMenu } from './helpers';

test('BT-118: a dead rollover shows the multiplied odds and the day profit stays', async ({ page, request, tag }) => {
  await panelAsCards(page);
  const ro = `${tag}-ro`.replace(/[^A-Za-z0-9_-]/g, '');
  const du = `${tag}-du`.replace(/[^A-Za-z0-9_-]/g, '');
  const day = { placedDate: '2000-02-14', gameDate: '2000-02-14', money: 'real' };
  await createBet(request, { ...day, betText: `${tag} Wemby 6 more pts`, stake: 1000, odds: 1.51, result: 'won', rolloverId: ro, banked: true });
  await createBet(request, { ...day, betText: `${tag} Maxey 3 2h ass`, stake: 832, odds: 2.4, result: 'lost', rolloverId: ro, dutchId: du, legs: [{ selection: `${tag} Maxey 3 2h ass`, odds: 2.4, result: 'lost' }] });
  await createBet(request, { ...day, betText: `${tag} Maxey 15 2h pts`, stake: 678, odds: 2.94, result: 'lost', rolloverId: ro, dutchId: du, legs: [{ selection: `${tag} Maxey 15 2h pts`, odds: 2.94, result: 'lost' }] });

  // the Bets row: 1.51 × the dutch's combined odds (1.3213) = 2.00
  await page.goto('/?tab=all');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const odds = page.locator(`[data-rollover-id="${ro}"]`).getByTestId('rollover-odds');
  await expect(odds).toHaveText('2.00');
  await expect(odds).toHaveAttribute('title', /would have paid R\$ 1\.995,24/);

  // the day panel's card, and the day's profit as before: the first stake lost
  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  await page.goto('/analytics?tab=calendar&month=2000-02');
  await page.locator('[data-testid=cal-day][data-date="2000-02-14"]').click();
  const card = page.getByTestId('day-panel').locator(`[data-testid=panel-card][data-key="rollover:${ro}"]`);
  await expect(card.getByTestId('card-odds')).toHaveText('@ 2.00');
  await expect(card.getByTestId('card-odds')).toHaveAttribute('title', 'would have paid R$ 1.995,24');
  await expect(page.getByTestId('day-panel')).not.toContainText('0.00');
  await expect(page.getByTestId('panel-net')).toHaveText('-R$ 1.000,00');
});
