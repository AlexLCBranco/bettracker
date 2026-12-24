// BT-203: "Order" on a day's band: one choice for every day, kept after a reload, a step of ← →.
import type { Page } from '@playwright/test';
import { createBet, expect, test } from './helpers';

const DAYS = ['2000-01-05', '2000-01-04'];
const band = (page: Page, date: string) => page.locator(`[data-testid=day-header][data-date="${date}"]`);
const pick = async (page: Page, date: string, name: string) => {
  await band(page, date).getByTestId('day-order').click();
  await page.getByRole('menuitemradio', { name, exact: true }).click();
};

test('BT-203: wins first, on every day, after a reload; ← goes back; the arrows follow it', async ({ page, request, tag }) => {
  for (const date of DAYS) for (const result of ['won', 'pending', 'lost']) await createBet(request, { placedDate: date, gameDate: date, betText: `${tag} ${date} ${result}`, stake: 10, odds: 2, result });
  const search = async () => {
    await page.getByLabel('Search bets').fill(tag);
    await page.getByLabel('Search bets').blur();
    await expect(page.getByTestId('bet-row')).toHaveCount(6);
  };
  const rows = (...first: string[]) => expect(page.getByTestId('bet-row')).toHaveText(DAYS.flatMap((d) => first.map((r) => new RegExp(`${tag} ${d} ${r}`))));
  await page.goto('/');
  await search();
  await rows('lost', 'pending', 'won');
  const height = (await band(page, DAYS[0]!).boundingBox())!.height;
  const totals = await page.getByTestId('day-count').allTextContents();
  await expect(band(page, DAYS[0]!).getByTestId('day-order')).toHaveText('Order: as added');
  // left of "Swing"
  const [order, swing] = [(await band(page, DAYS[0]!).getByTestId('day-order').boundingBox())!, (await band(page, DAYS[0]!).getByTestId('day-swing-switch').boundingBox())!];
  expect(order.x + order.width).toBeLessThanOrEqual(swing.x);

  await pick(page, DAYS[0]!, 'Wins first');
  await rows('won', 'lost', 'pending');
  for (const d of DAYS) await expect(band(page, d).getByTestId('day-order')).toHaveText('Order: wins first');
  expect((await band(page, DAYS[0]!).boundingBox())!.height).toBe(height);
  expect(await page.getByTestId('day-count').allTextContents()).toEqual(totals);
  if (process.env.SHOT) {
    await band(page, DAYS[0]!).getByTestId('day-order').click();
    await page.screenshot({ path: `${process.env.SHOT}-bt203.png` });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
  }

  await page.getByTestId('bet-row').first().locator('[data-col=profit]').click();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('[data-testid=bet-row][data-selected]')).toContainText(`${DAYS[0]} lost`);

  await page.reload();
  await search();
  await rows('won', 'lost', 'pending');

  await pick(page, DAYS[1]!, 'Pending first');
  await rows('pending', 'lost', 'won');
  await page.getByTestId('page-history').getByRole('button').first().click();
  await rows('won', 'lost', 'pending');
  await expect(band(page, DAYS[1]!).getByTestId('day-order')).toHaveText('Order: wins first');
  // what ← went back to is what a reload shows
  await page.reload();
  await search();
  await rows('won', 'lost', 'pending');
});
