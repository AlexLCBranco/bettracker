// BT-345: on a day that is over each game of the panel's list has its final score, a link; on today's there is none.
import { createBet, expect, test } from './helpers';

const DAY = '2026-10-22';
const at = (id: string, date: string, away: string, home: string, score = '') => [`00226000${id}`, date, away, home, `${date}T23:30:00Z`, '', score];
const schedule = { teams: [], games: [at('01', '2026-10-21', 'MIN', 'HOU', '90-99'), at('05', DAY, 'POR', 'MIN', '118-110'), at('07', DAY, 'MIA', 'CHI')] };
const teams = Object.fromEntries([['Coventry City', 'Coventry', 'COV'], ['Chelsea', 'Chelsea', 'CHE'], ['Arsenal', 'Arsenal', 'ARS'], ['Fulham', 'Fulham', 'FUL']].map(([name, short, abbr], i) => [String(i), { name, short, abbr }]));
const snapshot = { teams, matches: [{ id: '900', t: `${DAY}T18:00Z`, h: '0', a: '1', st: 'post', hs: 2, as: 1 }, { id: '901', t: `${DAY}T19:00Z`, h: '2', a: '3', st: 'in', hs: 1, as: 0 }] };

test('BT-345: both scores with their links on a past day, none today, and nothing else moves', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live day are not the test’s');
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  await page.route('**/football/data/snapshot.json', (r) => r.fulfill({ json: snapshot }));
  await page.context().route(/hoopsjunkie|duckduckgo/, (r) => r.fulfill({ body: 'ok' }));
  await page.addInitScript(() => localStorage.setItem('fk:picks:v1', '["901"]'));
  await page.setViewportSize({ width: 1815, height: 870 });
  for (const [sport, game] of [['NBA', 'Trail Blazers @ Timberwolves'], ['Football', 'Chelsea x Coventry']]) await createBet(request, { placedDate: DAY, gameDate: DAY, legs: [{ sport, game, selection: `${tag} ${sport}`, odds: 2 }] });
  const games = page.getByTestId('rail-game');
  const scores = page.getByTestId('rail-score');
  // from the list itself: over it, today only, is the Nightly button, which can take a line of its own
  const places = () => page.getByTestId('rail-games').locator('[data-testid=rail-team-name], [data-testid=rail-b2b], [data-testid=rail-game-bets], [data-testid=rail-team]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-testid')} ${Math.round(e.getBoundingClientRect().x)} ${Math.round(e.getBoundingClientRect().y - e.closest('ul')!.getBoundingClientRect().y)}`));

  // 04:59 of the next morning is still the day itself
  await page.clock.setFixedTime(new Date('2026-10-23T04:59:00-03:00'));
  await page.goto('/');
  await expect(games).toHaveCount(4);
  await expect(page.getByTestId('rail-title')).toHaveText('Tonight · Thu 22 Oct');
  await expect(scores).toHaveCount(0);
  const before = await places();

  await page.clock.setFixedTime(new Date('2026-10-23T15:00:00-03:00'));
  await page.reload();
  await page.getByTestId('day-rail').getByLabel('Day before').click();
  await expect(games).toHaveCount(4);
  await expect(scores).toHaveCount(2);
  if (process.env.SHOT) await page.getByTestId('day-rail').screenshot({ path: `${process.env.SHOT}-345.png` });
  expect(await places()).toEqual(before);
  const of = (key: string) => page.locator('li').filter({ has: page.locator(`[data-game="${key}"]`) }).getByTestId('rail-score');
  const nba = page.getByTestId('rail-games').locator('li').filter({ has: page.locator('[data-team=POR]') }).getByTestId('rail-score');
  await expect(nba.locator('span')).toHaveText(['118', '110']);
  await expect(nba.locator('[data-winner]')).toHaveText('118');
  await expect(nba).toHaveAttribute('href', `https://hoopsjunkie.io/games/${DAY}/por-vs-min`);
  const football = of('chelsea vs coventry');
  await expect(football.locator('span')).toHaveText(['1', '2']);
  await expect(football.locator('[data-winner]')).toHaveText('2');
  await expect(football).toHaveAttribute('href', /duckduckgo\.com.*sofascore\.com.*Chelsea/);
  // one column, each score on its team's line, clear of the bets
  const [a, b, por, bets] = [(await nba.boundingBox())!, (await football.boundingBox())!, (await page.locator('[data-team=POR]').boundingBox())!, (await page.getByTestId('rail-game-bets').first().boundingBox())!];
  expect(a.x + a.width).toBeCloseTo(b.x + b.width, 0);
  expect(a.y).toBeCloseTo(por.y, 0);
  expect(a.x).toBeGreaterThanOrEqual(por.x + por.width);
  expect(a.x + a.width).toBeLessThanOrEqual(bets.x);
  // a new tab, and the row's own click is not made
  const [tab] = await Promise.all([page.waitForEvent('popup'), nba.click()]);
  await tab.close();
  await expect(page.getByTestId('game-filter')).toHaveCount(0);
});
