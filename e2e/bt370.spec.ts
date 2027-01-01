// BT-370: the pop-up of a team's nights is small: one line, a 38 × 24 square a day, three dates.
import { expect, test } from './helpers';

const DAY = '2027-01-02';
const at = (id: string, date: string, away: string, home: string, score = '') => [`00226000${id}`, date, away, home, `${date}T23:30:00Z`, '', score];
const schedule = {
  teams: [],
  games: [at('01', '2026-12-26', 'LAC', 'MEM', '90-100'), at('02', '2026-12-28', 'UTA', 'LAC', '90-100'), at('03', '2026-12-29', 'LAC', 'SAC', '99-90'), at('04', '2026-12-31', 'LAC', 'IND', '110-101'), at('05', DAY, 'LAC', 'CHI'), at('06', '2027-01-03', 'DAL', 'LAC'), at('07', '2027-01-09', 'LAC', 'POR')],
};

test('BT-370: nine days in under 400 × 90, the rest in each square’s hover', async ({ page }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live day are not the test’s');
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  await page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`));
  await page.setViewportSize({ width: 1815, height: 870 });
  await page.goto('/');
  await page.locator('[data-testid=rail-team][data-team=LAC]').getByTestId('rail-3in4').hover();
  const popup = page.getByTestId('mark-popup');
  await expect(popup.locator('p')).toHaveText(['LAC · B2B 1/2 AH · 6in9, 5th of 6']);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-370.png` });
  const days = popup.getByTestId('mark-day');
  await expect(days).toHaveCount(9);
  const box = (await popup.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(400);
  expect(box.height).toBeLessThanOrEqual(90);
  await expect(popup.getByTestId('mark-game')).toHaveText(['@MEM', 'UTA', '@SAC', '@IND', '@CHI', 'DAL']);
  await expect(popup.getByTestId('mark-date')).toHaveText(['Dec 26', 'Jan 2', 'Jan 3']);
  await expect(popup.getByTestId('mark-game').first()).toHaveAttribute('title', /^Sat 26 Dec.* · L 90-100\n/);
  // no opponent runs out of its square
  expect(Math.max(...(await popup.getByTestId('mark-game').evaluateAll((els) => els.map((e) => e.scrollWidth - e.clientWidth))))).toBeLessThanOrEqual(0);
});
