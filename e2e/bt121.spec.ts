// BT-121: a cash-out that gave back exactly the stake reads "Even cash-out" (neutral grey) on the row's pill and on its
// card in the Calendar's day panel; one cent off reads "Cash-out".
import { createBet, expect, test, viewMenu } from './helpers';

test('BT-121: an even cash-out says so on the row and the card', async ({ page, request, tag }) => {
  const day = { placedDate: '2000-02-11', gameDate: '2000-02-11' };
  const even = await createBet(request, { ...day, betText: `${tag} even`, stake: 1000, odds: 1.66, result: 'cash-out', cashout: 1000 });
  const up = await createBet(request, { ...day, betText: `${tag} up`, stake: 1000, odds: 1.66, result: 'cash-out', cashout: 1000.01 });
  const down = await createBet(request, { ...day, betText: `${tag} down`, stake: 1000, odds: 1.66, result: 'cash-out', cashout: 999.99 });

  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  const pill = (id: typeof even.id) => page.locator(`[data-bet-id="${id}"]`).getByTestId('result');
  await expect(pill(even.id)).toContainText('Even cash-out');
  await expect(pill(even.id).getByTestId('cashout-amount')).toHaveText(/1\.000,00 \(60\.24%\)$/);
  await expect(pill(even.id)).toHaveClass(/bg-zinc-500\/15/);
  for (const b of [up, down]) {
    await expect(pill(b.id)).toContainText('Cash-out');
    await expect(pill(b.id)).not.toContainText('Even');
  }

  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  await page.goto('/analytics?tab=calendar&month=2000-02');
  await page.locator('[data-testid=cal-day][data-date="2000-02-11"]').click();
  const card = (id: typeof even.id) => page.getByTestId('day-panel').locator(`[data-testid=panel-card][data-key="bet:${id}"]`);
  await expect(card(even.id)).toContainText('Even cash-out');
  await expect(card(up.id)).not.toContainText('Even cash-out');
  await expect(card(down.id)).not.toContainText('Even cash-out');
});
