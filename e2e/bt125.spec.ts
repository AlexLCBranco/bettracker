// BT-121, BT-125, BT-161: a cash-out of the stake reads "Even cash-out", one within 20% of it "Even-ish cash-out", on the row's pill and on its card in the
// Calendar's day panel, with its real amount; outside the range it reads "Cash-out".
import { createBet, expect, panelAsCards, test, viewMenu } from './helpers';

test('BT-125, BT-161: an even and an even-ish cash-out say so on the row and the card, with its real loss', async ({ page, request, tag }) => {
  await panelAsCards(page);
  const day = { placedDate: '2000-02-11', gameDate: '2000-02-11' };
  const even = await createBet(request, { ...day, betText: `${tag} even`, stake: 1000, odds: 1.66, result: 'cash-out', cashout: 1000 });
  const ish = await createBet(request, { ...day, betText: `${tag} ish`, stake: 1000, odds: 1.66, result: 'cash-out', cashout: 850 });
  const up = await createBet(request, { ...day, betText: `${tag} up`, stake: 1000, odds: 1.66, result: 'cash-out', cashout: 1200.01 });
  const down = await createBet(request, { ...day, betText: `${tag} down`, stake: 1000, odds: 1.66, result: 'cash-out', cashout: 799.99 });

  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  const row = (id: typeof even.id) => page.locator(`[data-bet-id="${id}"]`);
  const pill = (id: typeof even.id) => row(id).getByTestId('result');
  await expect(pill(even.id)).toContainText('Even cash-out');
  await expect(pill(even.id).getByTestId('cashout-amount')).toHaveText(/1\.000,00 \(60\.24%\)$/);
  await expect(pill(even.id)).toHaveClass(/bg-zinc-500\/15/);
  await expect(pill(ish.id)).toContainText('Even-ish cash-out');
  await expect(pill(ish.id).getByTestId('cashout-amount')).toHaveText(/850,00 \(51\.2%\)$/);
  await expect(row(ish.id).getByTestId('profit')).toHaveText(/-\S*\s?150,00/);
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
  await expect(card(ish.id)).toContainText('Even-ish cash-out');
  await expect(card(up.id)).not.toContainText('Even');
  await expect(card(down.id)).not.toContainText('Even');
});
