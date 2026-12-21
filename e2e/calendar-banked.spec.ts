// Banked shots on the Analytics Calendar: the amount waiting under the day's record, and in its hover tip.
import { createBet, expect, test, viewMenu } from './helpers';

test('a calendar day shows what is banked, apart from its net and its pending bets', async ({ page, request, tag }) => {
  const day = { placedDate: '2000-01-08', gameDate: '2000-01-08' };
  await createBet(request, { ...day, betText: `${tag} lost`, stake: 40, result: 'lost' });
  await createBet(request, { ...day, betText: `${tag} pending`, stake: 10 });
  await createBet(request, { ...day, betText: `${tag} shot one`, stake: 100, odds: 1.5, result: 'won', rolloverId: `${tag}-one`, banked: true });
  await createBet(request, { ...day, betText: `${tag} shot two`, stake: 100, odds: 1.9, result: 'won', rolloverId: `${tag}-two`, banked: true });
  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  await page.goto('/analytics?tab=calendar&month=2000-01');

  const cell = page.locator('[data-testid=cal-day][data-date="2000-01-08"]');
  await expect(cell.getByTestId('cal-net')).toHaveText('-R$ 40,00');
  await expect(cell.getByTestId('cal-banked')).toHaveText(/^R\$\s340,00 banked$/);
  await expect(page.getByTestId('cal-banked')).toHaveCount(1);
  // it fits in the cell, above the buttons
  const line = (await cell.getByTestId('cal-banked').boundingBox())!;
  const buttons = (await page.locator('[data-testid=cal-cell][data-date="2000-01-08"]').getByTestId('cal-buttons').boundingBox())!;
  expect(line.y + line.height).toBeLessThanOrEqual(buttons.y + 1);
  expect(await cell.getByTestId('cal-banked').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);

  await cell.hover();
  const tip = page.getByTestId('cal-tip').filter({ visible: true });
  await expect(tip).toContainText(/BankedR\$\s340,00 \(2 shots\)/);
  await expect(tip).toContainText('4 (1 pending, 2 banked)');
  await page.screenshot({ path: test.info().outputPath('calendar-banked.png') });

  await cell.click();
  await expect(page.getByText(/1 pending · 2 banked/)).toBeVisible();
});
