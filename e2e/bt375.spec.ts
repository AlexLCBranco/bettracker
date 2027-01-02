// BT-375: "BBI" on a pregame pick of a game still to play, a player's or a team's, opens BBall Index's page of that game; never on a live bet.
// The schedule is the saved copy the local server reads, and the site is answered here: nothing reaches it.
import { createBet, expect, test } from './helpers';

const DAY = '2026-10-22';
const GAME = 'https://www.bball-index.com/nba/games/0022600007';

test('BT-375: a pick of tonight, on a player or a team, has the BBI chip', async ({ page, context, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule is not the saved one');
  const make = (selection: string, over = {}, leg = {}) => createBet(request, { book: tag, betText: '', placedDate: DAY, gameDate: DAY, legs: [{ sport: 'NBA', game: 'Nuggets @ Thunder', market: 'Assists', selection, odds: 2, ...leg }], ...over });
  const prop = await make('Jokic 10 ast');
  const team = await make('Nuggets ML', {}, { market: 'Moneyline' });
  const live = await make('Jokic 12 ast', { situation: 'live' });
  await context.route('https://www.bball-index.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>BBall Index stub</title>' }));

  await page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`));
  await page.goto('/history');
  const marks = (id: string) => page.locator(`[data-bet-id="${id}"]`).getByTestId('game-link');
  await expect(marks(prop.id)).toHaveText(['BOX', 'HJ', 'HR', 'CAL', 'BOARD', 'DB', 'DK', 'BBI']);
  await expect(marks(team.id)).toHaveText(['BOX', 'HJ', 'HR', 'CAL', 'BOARD', 'BBI']);
  await expect(marks(live.id).last()).toHaveText('DB');
  await expect(marks(team.id).last()).toHaveAttribute('href', GAME);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-375.png` });
  const [tab] = await Promise.all([context.waitForEvent('page'), marks(prop.id).last().click()]);
  await tab.waitForLoadState();
  expect(tab.url()).toBe(GAME);
  await tab.close();
});
