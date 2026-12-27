// BT-255: a click on a Sport or Book box opens all he has used, and on Market his 8 most used, whatever the box holds.
import type { Page } from '@playwright/test';
import { createBet, expect, test } from './helpers';

const options = (page: Page) => page.locator('li[role=option]');

test('BT-255: Sport and Book open whole on a click, one more click replaces the text; Esc keeps it', async ({ page, request, tag }, info) => {
  for (const [sport, book] of [['NBA', `${tag} One`], ['Football', `${tag} Two`]]) await createBet(request, { betText: `${tag} ${sport}`, book, legs: [{ selection: `${tag} ${sport}`, sport, market: 'Points', odds: 2 }] });
  await page.goto('/');
  await page.getByRole('button', { name: 'Full form' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  const sport = form.getByLabel('Sport', { exact: true });
  await sport.fill('NBA');
  await expect(options(page)).toHaveText(['NBA']);
  await sport.press('Escape');
  await expect(options(page)).toHaveCount(0);
  await expect(sport).toHaveValue('NBA');
  // it has the focus already: the click opens it all the same, with nothing deleted
  await sport.click();
  await expect(options(page).filter({ hasText: /^NBA$/ })).toHaveAttribute('data-current', 'true');
  await expect(options(page).filter({ hasText: /^Football$/ })).toBeVisible();
  await page.screenshot({ path: info.outputPath('sport.png') });
  await options(page).filter({ hasText: /^Football$/ }).click();
  await expect(sport).toHaveValue('Football');
  // picked and closed: the caption around the box does not open it again
  await expect(options(page)).toHaveCount(0);

  const book = form.getByLabel('Book', { exact: true });
  await book.fill(`${tag} One`);
  await sport.click();
  await book.click();
  await expect(options(page).filter({ hasText: `${tag} One` })).toHaveAttribute('data-current', 'true');
  await options(page).filter({ hasText: `${tag} Two` }).click();
  await expect(book).toHaveValue(`${tag} Two`);
});

test('BT-255: Market opens the 8 most used of the sport; typing looks in all of them', async ({ page, tag }) => {
  test.setTimeout(60_000);
  // 10 markets of a sport of this test's own, the first one used most
  const sport = `${tag} ball`;
  const market = (i: number) => `Kind ${'abcdefghij'[i]}`;
  const base = { stake: 10, odds: 2, result: 'pending', placedDate: '2000-01-01', gameDate: '2000-01-01', book: 'E2E Book' };
  const bets = Array.from({ length: 10 }, (_, i) => Array.from({ length: i < 8 ? 9 - i : 1 }, () => ({ ...base, betText: `${tag} ${i}`, legs: [{ selection: `${tag} ${i}`, sport, market: market(i), odds: 2 }] }))).flat();
  expect((await page.request.post('/api/bets', { data: bets })).status()).toBe(201);
  await page.goto('/');
  await page.getByRole('button', { name: 'Full form' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  await form.getByLabel('Sport', { exact: true }).fill(sport);
  const box = form.getByLabel('Market', { exact: true });
  await box.fill(market(2));
  await form.getByLabel('Bet text').click();
  await box.click();
  await expect(options(page)).toHaveText([0, 1, 2, 3, 4, 5, 6, 7].map(market));
  await expect(options(page).nth(2)).toHaveAttribute('data-current', 'true');
  await box.fill('kind i');
  await expect(options(page)).toHaveText([market(8)]);
  await options(page).first().click();
  await expect(box).toHaveValue(market(8));
});
