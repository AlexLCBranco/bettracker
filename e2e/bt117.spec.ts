// BT-117: a cashed-out bet's card in the Calendar's day panel says what the cash-out paid and what it made or lost,
// plus "woulda lost" when that mark is set.
import { createBet, expect, panelAsCards, test, viewMenu } from './helpers';

test('BT-117: a cashed-out card shows the amount, the net and the woulda mark', async ({ page, request, tag }) => {
  await panelAsCards(page);
  const day = { placedDate: '2000-02-10', gameDate: '2000-02-10' };
  const b = await createBet(request, { ...day, betText: `${tag} cashed`, stake: 1000, odds: 1.88, result: 'cash-out', cashout: 850, wouldHave: 'lost' });
  await createBet(request, { ...day, betText: `${tag} plain`, stake: 100, odds: 2, result: 'won' });

  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  await page.goto('/analytics?tab=calendar&month=2000-02');
  await page.locator('[data-testid=cal-day][data-date="2000-02-10"]').click();
  const panel = page.getByTestId('day-panel');
  const card = panel.locator(`[data-testid=panel-card][data-key="bet:${b.id}"]`);
  const line = card.getByTestId('card-cashout');
  await expect(line).toContainText('Cashed out R$ 850,00');
  await expect(card.getByTestId('card-cashout-net')).toHaveText('-R$ 150,00');
  await expect(card.getByTestId('card-cashout-net')).toHaveClass(/text-red-400/);
  await expect(card.getByTestId('card-woulda')).toHaveText(' · woulda lost');
  await expect(line.locator('span').first()).toHaveAttribute('title', '85% of the stake · 45.21% of full payout');
  // the won bet has no cash-out line
  await expect(panel.getByTestId('card-cashout')).toHaveCount(1);
});
