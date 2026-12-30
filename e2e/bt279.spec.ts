// BT-279: a football bet has BOARD after SS and FM, wherever an NBA bet has it: the row, a combination's leg, the panel at the
// right. footykit's data and the whiteboard's address are answered here: nothing reaches the live site.
import { readFileSync } from 'node:fs';
import { createBet, expect, test } from './helpers';

const DAY = '2026-10-20';
const BOARD = 'https://gauntlet-home.vercel.app/?match=401876543';
const snapshot = JSON.parse(readFileSync('tests/fixtures/football-snapshot.json', 'utf8')) as unknown;

test('BT-279: "Coventry x Chelsea" has SS, FM, BOARD, on its row, its leg and in the panel; an unknown match has no BOARD', async ({ page, context, request, tag }) => {
  const day = { placedDate: DAY, gameDate: DAY };
  const leg = (game: string, what: string) => ({ sport: 'Football', game, selection: `${tag} ${what}`, odds: 2 });
  const solo = await createBet(request, { ...day, legs: [leg('Coventry x Chelsea', 'Chelsea ML')] });
  const none = await createBet(request, { ...day, legs: [leg('Coventry x Arsenal', 'Arsenal ML')] });
  const combo = await createBet(request, { ...day, betText: `${tag} combo`, type: 'combination', odds: 4, legs: [leg('Chelsea vs Coventry City', 'over 2.5'), leg('Coventry x Arsenal', 'over 1.5')] });
  let asked = 0;
  await context.route('https://gauntlet-home.vercel.app/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>whiteboard stub</title>' }));
  await page.route('**/football/data/snapshot.json', (r) => (asked++, r.fulfill({ json: snapshot })));
  await page.clock.setFixedTime(new Date(`${DAY}T12:00:00-03:00`));
  await page.setViewportSize({ width: 1900, height: 900 });
  await page.goto('/history');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();

  const row = (b: { id: string }) => page.locator(`[data-bet-id="${b.id}"]`);
  const marks = row(solo).getByTestId('game-link');
  await expect(marks).toHaveText(['SS', 'FM', 'BOARD']);
  await expect(marks.last()).toHaveAttribute('href', BOARD);
  await expect(row(none).getByTestId('game-link')).toHaveText(['SS', 'FM']);
  await row(combo).getByTestId('chevron').click();
  const legs = page.locator(`[data-leg-of="${combo.id}"]`);
  await expect(legs.first().getByTestId('game-link')).toHaveText(['BOARD']);
  await expect(legs.first().getByTestId('game-link')).toHaveAttribute('href', BOARD);
  await expect(legs.nth(1).getByTestId('game-link')).toHaveCount(0);

  // the bet opened in the panel at the right
  await row(solo).locator('[data-col=stake]').click();
  await expect(page.getByTestId('day-rail').getByTestId('game-link')).toHaveText(['SS', 'FM', 'BOARD']);
  // every row asked, one request
  expect(asked).toBe(1);

  const [tab] = await Promise.all([context.waitForEvent('page'), marks.last().click()]);
  await tab.waitForLoadState();
  expect(tab.url()).toBe(BOARD);
  await tab.close();
});
