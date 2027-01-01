// BT-365: a rollover whose first leg was cashed out shows the odds it paid, on the Bets page and on the Calendar's day.
import { createBet, expect, test, viewMenu } from './helpers';

const DAY = '2000-01-02';

test('BT-365: cashed out at 1,15u, then won at 1.62: 1.86, and the hover says how', async ({ page, request, tag }) => {
  const ro = `ro-${tag}`;
  const on = { rolloverId: ro, money: 'hypothetical', unitSize: 1000, placedDate: DAY, gameDate: DAY, book: tag };
  await createBet(request, { ...on, betText: `${tag} Maxey 4 4q pts`, stake: 1000, odds: 1.88, result: 'cash-out', cashout: 1150, banked: true });
  await createBet(request, { ...on, betText: `${tag} Spurs Live ML`, stake: 1150, odds: 1.62, result: 'won' });
  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: /Hypothetical/ }).click();
  await (await viewMenu(page)).getByRole('radio', { name: 'Units' }).click();
  await page.keyboard.press('Escape');
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const odds = page.locator(`[data-rollover-id="${ro}"]`).getByTestId('rollover-odds');
  await expect(odds).toHaveText('1.86');
  await odds.locator('[data-odds]').hover();
  await expect(page.getByRole('tooltip')).toContainText('1.88 cashed out at 1,15u × 1.62');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-365.png` });

  await page.goto('/analytics?tab=calendar&month=2000-01');
  await page.locator(`[data-testid=cal-day][data-date="${DAY}"]`).click();
  const row = page.getByTestId('day-panel').getByTestId('panel-row').filter({ hasText: tag });
  const cell = row.locator('[data-col=odds]').first();
  await expect(cell).toHaveText('1.86');
  await expect(cell).toHaveAttribute('title', '1.88 cashed out at 1,15u × 1.62');
});
