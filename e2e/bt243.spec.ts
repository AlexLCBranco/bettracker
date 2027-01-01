// BT-243: the "Tonight" panel has what the private calendarkit's Slate has: a team's seven games over its name, a chip for a
// break, and a link to the private Slate. The schedule is the test's own; the calendar's address is answered here.
import { expect, test } from './helpers';

const DAY = '2026-10-22';
const at = (id: string, date: string, away: string, home: string, score = '') => [`00226000${id}`, date, away, home, `${date}T23:30:00Z`, '', score];
const schedule = {
  teams: [],
  games: [at('01', '2026-10-13', 'POR', 'DAL', '90-100'), at('02', '2026-10-15', 'POR', 'SAS', '110-101'), at('03', '2026-10-17', 'POR', 'UTA', '99-90'), at('04', '2026-10-18', 'DEN', 'POR', '99-90'), at('05', DAY, 'POR', 'MIN'), at('06', '2026-10-24', 'LAL', 'POR'), at('07', '2026-10-25', 'POR', 'LAC'), at('08', '2026-10-28', 'POR', 'GSW'), at('09', '2026-10-30', 'POR', 'PHX')],
};

test('BT-243: a team shows its games around this one, a break has its chip, "Slate" opens the private calendar', async ({ page, context }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live day are not the test’s');
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  await context.route('https://gauntlet-home.vercel.app/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>calendarkit stub</title>' }));
  await page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`));
  await page.setViewportSize({ width: 1815, height: 870 });
  await page.goto('/');

  const por = page.locator('[data-testid=rail-team][data-team=POR]');
  const popup = page.getByTestId('mark-popup');
  // BT-371: the dots after the name, never the name
  await por.getByTestId('rail-around').hover();
  const games = popup.getByTestId('around-game');
  await expect(games).toHaveCount(7);
  await expect(popup.locator('[aria-current=true]')).toHaveAttribute('data-date', DAY);
  await expect(games.first()).toContainText('W 110-101');
  await expect(games.nth(2)).toContainText('L 90-99');
  await expect(games.nth(3)).toContainText('20:30');
  await expect(games.first()).toHaveAttribute('href', 'https://hoopsjunkie.io/games/2026-10-15/por-vs-sas');
  // it stands beside the panel, over none of its games, and the pointer can go into it
  const [box, rail] = [(await popup.boundingBox())!, (await page.getByTestId('day-rail').boundingBox())!];
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(rail.x);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-243.png` });
  await games.last().hover();
  await page.waitForTimeout(500);
  await expect(popup).toBeVisible();
  await page.mouse.move(400, 800);
  await expect(popup).toHaveCount(0);

  // the break: four days since the last game
  const rest = por.getByTestId('rail-rest');
  await expect(rest).toHaveText('4d');
  await rest.hover();
  await expect(popup).toContainText('4 days since the last game');
  await page.keyboard.press('Escape');

  // the name's click is still the row's
  await por.getByTestId('rail-team-name').click();
  await expect(page.getByTestId('rail-game')).toHaveAttribute('aria-pressed', 'true');

  const slate = page.getByTestId('rail-slate');
  const [tab] = await Promise.all([context.waitForEvent('page'), slate.click()]);
  await tab.waitForLoadState();
  expect(tab.url()).toBe(`https://gauntlet-home.vercel.app/calendar?view=league&layout=slate&on=${DAY}`);
  await tab.close();
});
