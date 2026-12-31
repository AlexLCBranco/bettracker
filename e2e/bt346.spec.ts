// BT-346: the TV mark is right after the game's time, in a place every game has: no column moves for it.
import { createBet, expect, test } from './helpers';

const DAY = '2026-10-22';
const at = (id: string, date: string, away: string, home: string, tv = '') => [`00226000${id}`, date, away, home, `${date}T23:30:00Z`, tv];
const schedule = { teams: [], games: [at('01', '2026-10-21', 'POR', 'SAS'), at('02', '2026-10-20', 'DAL', 'MIA'), at('05', DAY, 'MIA', 'DAL', 'ESPN'), at('07', DAY, 'POR', 'CHI')] };
/** From the panel's left edge, as they were before the mark moved (v0.385.0). */
const TIME_X = 17;
const NAMES_X = 81;
const HEIGHT = 48;

test('BT-346: with TV or without, the times, the names and the heights are the same, on the narrowest panel', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live day are not the test’s');
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  await page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`));
  await page.setViewportSize({ width: 1815, height: 870 });
  await createBet(request, { placedDate: DAY, gameDate: DAY, legs: [{ sport: 'NBA', game: 'Heat @ Mavericks', selection: `${tag} heat`, odds: 2 }] });
  await page.goto('/');
  await expect(page.getByTestId('rail-game')).toHaveCount(2);
  const left = (await page.getByTestId('day-rail').boundingBox())!.x;
  const xs = (id: string) => page.getByTestId(id).evaluateAll((els, x) => els.map((e) => Math.round(e.getBoundingClientRect().x - x)), left);
  expect(await xs('rail-time')).toEqual([TIME_X, TIME_X]);
  expect(await xs('rail-team')).toEqual([NAMES_X, NAMES_X, NAMES_X, NAMES_X]);
  expect(new Set(await xs('rail-tv-place')).size).toBe(1);
  expect(await page.getByTestId('rail-game').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))).toEqual([HEIGHT, HEIGHT]);

  const tv = page.getByTestId('rail-tv');
  await expect(tv).toHaveCount(1);
  const game = page.getByTestId('rail-game').filter({ has: tv });
  const [t, time, name, meeting] = [(await tv.boundingBox())!, (await game.getByTestId('rail-time').boundingBox())!, (await game.getByTestId('rail-team').first().boundingBox())!, (await game.getByTestId('rail-meeting').boundingBox())!];
  expect(Math.abs(t.y + t.height / 2 - (time.y + time.height / 2))).toBeLessThanOrEqual(1);
  expect(t.x).toBeGreaterThanOrEqual(time.x + time.width);
  expect(t.x + t.width).toBeLessThanOrEqual(name.x);
  // the time is whole in its place, and the meeting stands alone under it
  expect(await game.getByTestId('rail-time').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  expect(meeting.y).toBeGreaterThanOrEqual(time.y + time.height);
  if (process.env.SHOT) await page.getByTestId('day-rail').screenshot({ path: `${process.env.SHOT}-346.png` });
  await tv.hover();
  await expect(page.getByTestId('mark-popup')).toContainText('ESPN');
});
