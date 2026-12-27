// BT-251: a ladder is no win and no loss of a day: a line says how it ended, and opens it. Its record is the ladders' own.
import { createBet, expect, test, viewMenu } from './helpers';

const DAY = '2000-01-08';
const ladder = { goalRungs: null, goalAmount: null, taken: false };

test('BT-251: "1 ladder death" on the calendar, the header, the band and in Analytics; a click opens the ladder', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const day = { placedDate: DAY, gameDate: DAY, book: `${tag} book` };
  const id = `${tag}-dead`;
  await createBet(request, { ...day, betText: `${tag} one`, stake: 100, result: 'lost' });
  await createBet(request, { ...day, betText: `${tag} two`, stake: 100, result: 'lost' });
  await createBet(request, { ...day, betText: `${tag} climbs`, stake: 100, odds: 2, result: 'won', rolloverId: id, ladder });
  await createBet(request, { ...day, betText: `${tag} falls`, stake: 200, odds: 2, result: 'lost', rolloverId: id, ladder });
  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');

  // the breakdown: the money in the row, the ladder in no count
  await page.getByRole('tab', { name: 'Book' }).click();
  const book = page.getByTestId('analytics-row').filter({ hasText: `${tag} book` });
  await expect(book.getByTestId('cell-bets')).toHaveText(/^2/);
  await expect(book.getByTestId('cell-winrate')).toContainText('0W/2L');
  await expect(book.getByTestId('cell-profit')).toContainText('300,00');
  await expect(book.getByTestId('ladder-ends')).toHaveText('1 ladder death');
  await page.getByRole('tab', { name: 'Type' }).click();
  await expect(page.getByTestId('analytics-row').filter({ hasText: 'Ladder' }).getByTestId('own-record')).toBeVisible();
  await expect(page.getByTestId('net-ladder').getByTestId('ladder-record')).toHaveText(/^Ladders: .*\d+ dead/);

  // the calendar's day, its week and its panel
  await page.goto('/analytics?tab=calendar&month=2000-01');
  const cell = page.locator(`[data-testid=cal-cell][data-date="${DAY}"]`);
  await expect(cell.getByTestId('cal-net')).toHaveText('-R$ 300,00');
  await expect(cell.getByTestId('cal-record')).toHaveText('0W-2L');
  await expect(cell.getByTestId('ladder-ends')).toHaveText('1 ladder death');
  await expect(cell.getByTestId('cal-btn-bets')).toHaveText('2 bets');
  await expect(page.locator('[data-testid=cal-week][data-week="2000-01-03"]').getByTestId('ladder-ends')).toHaveText('1 ladder death');
  // over the day's buttons, not under them
  const line = (await cell.getByTestId('ladder-ends').boundingBox())!;
  const buttons = (await cell.getByTestId('cal-buttons').boundingBox())!;
  expect(line.y + line.height).toBeLessThanOrEqual(buttons.y + 1);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-251-cal.png` });
  await cell.getByTestId('cal-net').click();
  await expect(page.getByTestId('panel-record')).toHaveText('0W-2L');
  await expect(page.getByTestId('panel-count')).toHaveText('2 bets');
  await expect(page.getByTestId('panel-figures').getByTestId('ladder-ends')).toHaveText('1 ladder death');

  // the Bets page: the header, the band and the week
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await expect(page.getByTestId('stat-record')).toHaveText('0W / 2L');
  await expect(page.getByTestId('stat-wagered')).toContainText('2 of ');
  await expect(page.getByTestId('stat-winrate').getByTestId('ladder-ends')).toHaveText('1 ladder death');
  const band = page.locator(`[data-testid=day-header][data-date="${DAY}"]`);
  await expect(band.getByTestId('day-count')).toHaveText('2 bets · 0W 2L · 1 ladder death');
  await expect(page.getByTestId('week-totals')).toContainText('2 bets · 0W 2L · 1 ladder death · -R$');
  expect((await band.boundingBox())!.height).toBeLessThanOrEqual(58);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-251-bets.png` });

  // the click opens the ladder, not the day
  await band.getByTestId('ladder-ends').getByRole('link').click();
  await expect(page).toHaveURL(/\/ladders/);
  await expect(page.locator(`[data-ladder="${id}"], [data-key="rollover:${id}"]`).first()).toBeVisible();
});

test('BT-251: a won bet made rung 1 stays a win of its day when the ladder dies', async ({ page, request, tag }) => {
  const id = `${tag}-from`;
  const won = await createBet(request, { betText: `${tag} won`, stake: 100, odds: 2, result: 'won', placedDate: '2000-01-04', gameDate: '2000-01-04' });
  const from = { ...ladder, from: [won.id] };
  const res = await request.patch(`/api/bets/${won.id}`, { data: { rolloverId: id, ladder: from } });
  expect(res.ok()).toBe(true);
  await createBet(request, { betText: `${tag} died`, stake: 200, odds: 2, result: 'lost', rolloverId: id, ladder: from, placedDate: DAY, gameDate: DAY });
  await page.goto('/analytics?tab=calendar&month=2000-01');
  const cell = (d: string) => page.locator(`[data-testid=cal-cell][data-date="${d}"]`);
  await expect(cell('2000-01-04').getByTestId('cal-record')).toHaveText('1W-0L');
  await expect(cell('2000-01-04').getByTestId('ladder-ends')).toHaveCount(0);
  await expect(cell(DAY).getByTestId('ladder-ends')).toHaveText('1 ladder death');
  await expect(cell(DAY).getByTestId('cal-record')).toHaveCount(0);
  await expect(cell(DAY).getByTestId('cal-btn-bets')).toHaveText('1 ladder');
  // the week button around the line does not take its click
  await cell(DAY).getByTestId('ladder-ends').getByRole('link').click();
  await expect(page).toHaveURL(/\/ladders/);
});
