// BT-376: "WP" on a pick whose game is over opens Inpredictable's page of that game; a game with no final score has none.
// The schedule is given here (the saved copy has no scores), and the site is answered here: nothing reaches it.
import { createBet, expect, test } from './helpers';

const DAY = '2026-10-22';
const GAME = 'https://stats.inpredictable.com/nba/wpBox.php?gid=0022600007';
const schedule = { teams: [], games: [['0022600007', DAY, 'DEN', 'OKC', `${DAY}T23:30:00Z`, '', '110-120'], ['0022600006', DAY, 'CLE', 'PHI', `${DAY}T23:00:00Z`]] };

test('BT-376: a pick of a finished game, on a player or a team, has the WP chip', async ({ page, context, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule is not the test’s');
  const make = (selection: string, leg = {}, over = {}) => createBet(request, { book: tag, betText: '', placedDate: DAY, gameDate: DAY, legs: [{ sport: 'NBA', game: 'Nuggets @ Thunder', market: 'Assists', selection, odds: 2, ...leg }], ...over });
  const prop = await make('Jokic 10 ast', {}, { result: 'won' });
  const team = await make('Thunder ML', { market: 'Moneyline' }, { situation: 'live', result: 'won' });
  const open = await make('Cavs ML', { market: 'Moneyline', game: 'Cavs @ Sixers' });
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  await context.route('https://stats.inpredictable.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>Inpredictable stub</title>' }));

  await page.goto('/history');
  const marks = (id: string) => page.locator(`[data-bet-id="${id}"]`).getByTestId('game-link');
  await expect(marks(prop.id)).toHaveText(['BOX', 'HJ', 'HR', 'CAL', 'BOARD', 'DB', 'WP']);
  await expect(marks(team.id).last()).toHaveAttribute('href', GAME);
  await expect(marks(open.id)).toHaveText(['BOX', 'HJ', 'HR', 'CAL', 'BOARD']);
  const [tab] = await Promise.all([context.waitForEvent('page'), marks(prop.id).last().click()]);
  await tab.waitForLoadState();
  expect(tab.url()).toBe(GAME);
  await tab.close();
});
