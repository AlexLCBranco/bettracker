// BT-192: each game of the "Tonight" list takes two lines, one per team, with that team's own marks.
import { createBet, expect, test } from './helpers';

const DAY = '2026-10-22';
const at = (id: string, date: string, away: string, home: string, tv = '') => [`00226000${id}`, date, away, home, `${date}T23:30:00Z`, tv];
const schedule = { teams: [], games: [at('01', '2026-10-21', 'POR', 'SAS'), at('02', '2026-10-21', 'MIN', 'HOU'), at('05', DAY, 'POR', 'MIN', 'ESPN'), at('07', DAY, 'MIA', 'CHI')] };

test('BT-192: the marks on two lines, the bet count once across both', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live day are not the test’s');
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  await page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`));
  await page.setViewportSize({ width: 1815, height: 870 });
  for (const [sport, game] of [['NBA', 'Trail Blazers @ Timberwolves'], ['Football', 'Wolverhampton Wanderers x Borussia Mönchengladbach'], ['Tennis', 'Final']])
    await createBet(request, { placedDate: DAY, gameDate: DAY, legs: [{ sport, game, selection: `${tag} ${sport}`, odds: 2 }] });
  await page.goto('/');

  const game = page.getByTestId('rail-game').filter({ has: page.locator('[data-team=POR]') });
  const [por, min] = [game.locator('[data-team=POR]'), game.locator('[data-team=MIN]')];
  for (const t of [por, min]) await expect(t.getByTestId('rail-b2b')).toHaveCount(1);
  const [a, b, all] = [(await por.boundingBox())!, (await min.boundingBox())!, (await game.boundingBox())!];
  expect(b.y).toBeGreaterThanOrEqual(a.y + a.height);
  await expect(game.getByTestId('rail-game-bets')).toHaveText('1 bet');
  // across both lines: in the middle of the row
  const middle = (r: { y: number; height: number }) => r.y + r.height / 2;
  expect(Math.abs(middle((await game.getByTestId('rail-game-bets').boundingBox())!) - middle(all))).toBeLessThanOrEqual(1.5);
  // BT-315, BT-346: the time on the first line, the TV mark right after it; in no team's chips
  const [time, tv] = [(await game.getByTestId('rail-time').boundingBox())!, (await game.getByTestId('rail-tv').boundingBox())!];
  await expect(game.getByTestId('rail-time')).toHaveText('20:30');
  expect(Math.abs(middle(time) - middle(a))).toBeLessThanOrEqual(1);
  expect(Math.abs(middle(tv) - middle(a))).toBeLessThanOrEqual(1);
  expect(tv.x).toBeGreaterThanOrEqual(time.x + time.width);
  expect(tv.x + tv.width).toBeLessThanOrEqual(a.x);
  await expect(page.getByTestId('rail-team').getByTestId('rail-tv')).toHaveCount(0);
  await expect(page.getByTestId('rail-tv')).toHaveCount(1);
  const football = page.getByTestId('rail-game').filter({ hasText: 'Wolverhampton' });
  await expect(football.getByTestId('rail-team')).toHaveText([/Wolverhampton Wanderers$/, /^\s*x\s*Borussia Mönchengladbach$/]);
  // every game is as tall as the others, and no line runs out of its place
  const heights = await page.getByTestId('rail-game').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
  expect([heights.length, new Set(heights).size]).toEqual([4, 1]);
  await expect.poll(() => page.getByTestId('rail-team').evaluateAll((els) => Math.max(...els.map((e) => e.firstElementChild!.getBoundingClientRect().right - e.getBoundingClientRect().right)))).toBeLessThanOrEqual(0.5);
  if (process.env.SHOT) await page.getByTestId('day-rail').screenshot({ path: `${process.env.SHOT}-192.png` });

  await game.click();
  await expect(page.getByTestId('game-filter')).toContainText('Trail Blazers @ Timberwolves');
});
