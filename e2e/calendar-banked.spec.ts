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

test('each card of the day panel says what it made, lost or has banked', async ({ page, request, tag }) => {
  const day = { placedDate: '2000-01-08', gameDate: '2000-01-08', stake: 100 };
  await createBet(request, { ...day, betText: `${tag} open shot`, odds: 1.75, result: 'won', rolloverId: `${tag}-one`, banked: true });
  await createBet(request, { ...day, betText: `${tag} lost`, result: 'lost' });
  await createBet(request, { ...day, betText: `${tag} split a`, dutchId: `${tag}-d`, odds: 3.5, result: 'won' });
  await createBet(request, { ...day, betText: `${tag} split b`, dutchId: `${tag}-d`, odds: 3.4, result: 'won', rolloverId: `${tag}-two`, banked: true });
  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  await page.goto('/analytics?tab=calendar&month=2000-01');
  await page.locator('[data-testid=cal-day][data-date="2000-01-08"]').click();

  const card = (key: string) => page.locator(`[data-testid=panel-card][data-key="${key}"]`);
  const shot = card(`rollover:${tag}-one`);
  await expect(shot.getByTestId('card-banked')).toHaveText(/^R\$\s175,00 banked$/);
  await expect(shot.getByTestId('card-net')).toHaveCount(0);
  const dutch = card(`dutch:${tag}-d`);
  await expect(dutch.getByTestId('card-net')).toHaveText(/^\+R\$\s250,00$/);
  await expect(dutch.getByTestId('card-banked')).toHaveText(/^R\$\s340,00 banked$/);
  await expect(page.locator('[data-testid=panel-card][data-key^="bet:"]').getByTestId('card-net')).toHaveText(/^-R\$\s100,00$/);
  // the odds stay on one line (24px), and nothing runs out of the card
  for (const o of await page.getByTestId('card-odds').all()) expect((await o.boundingBox())!.height).toBeLessThan(30);
  for (const c of await page.getByTestId('bet-card').all()) expect(await c.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath('cards.png') });
});
