// BT-226: the marks of the "Tonight" list open calendarkit's pop-up of game squares. The schedule is the test's own.
import type { Page } from '@playwright/test';
import { expect, test } from './helpers';

const DAY = '2026-10-22';
const at = (id: string, date: string, away: string, home: string, tv = '', score = '') => [`00226000${id}`, date, away, home, `${date}T23:30:00Z`, tv, score];
const schedule = {
  teams: [],
  games: [
    at('01', '2026-10-19', 'POR', 'DAL', '', '90-100'),
    at('03', '2026-10-21', 'POR', 'SAS', 'ABC', '110-101'),
    // a game over it, so the pop-up has room above its mark
    at('04', DAY, 'UTA', 'HOU'),
    at('05', DAY, 'POR', 'MIN', 'ESPN'),
    at('07', DAY, 'MIA', 'CHI'),
    at('08', '2026-10-24', 'LAL', 'POR'),
  ],
};
const inside = (page: Page) =>
  page.getByTestId('mark-popup').evaluate((e) => {
    const r = e.getBoundingClientRect();
    return r.left >= 0 && r.top >= 0 && r.right <= document.body.clientWidth && r.bottom <= innerHeight && e.scrollWidth <= e.clientWidth;
  });

test('BT-226: hover shows it, a click keeps it, Escape or a click elsewhere closes it; its squares lead to the games', async ({ page }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live day are not the test’s');
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  await page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`));
  await page.setViewportSize({ width: 1815, height: 870 });
  await page.goto('/');

  const por = page.locator('[data-testid=rail-team][data-team=POR]');
  const popup = page.getByTestId('mark-popup');
  const tops = () => page.getByTestId('rail-game').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
  const chip = por.getByTestId('rail-3in4');
  // 19, 21, 22 and 24: two sets that share games are one stretch
  await expect(chip).toHaveText('4in6');
  const before = await tops();

  await chip.hover();
  await expect(popup).toContainText('4in6 · 3rd: 4 games in 6 days (Oct 19 – Oct 24), tonight the 3rd');
  await expect(popup).toContainText('POR — 2/2 · AA (2nd night of a back-to-back)');
  await expect(popup.getByTestId('mark-game')).toHaveText(['@ DAL90-100', '@ SAS110-101TV', '@ MINTV', 'vs LAL']);
  await expect(popup.locator('[data-kind=tonight]')).toHaveAttribute('data-date', DAY);
  await expect(popup.locator('[data-b2b]')).toHaveCount(2);
  expect(await popup.getByTestId('mark-game').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.result ?? ''))).toEqual(['loss', 'win', '', '']);
  expect(await inside(page)).toBe(true);
  expect(await tops()).toEqual(before);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-226.png` });

  // the pointer can go into it, and leaving it closes it
  await popup.getByTestId('mark-game').first().hover();
  await page.waitForTimeout(500);
  await expect(popup).toBeVisible();
  await page.mouse.move(400, 700);
  await expect(popup).toHaveCount(0);

  // kept by a click, which does not filter the bets on that game; another mark's hover changes nothing
  await chip.click();
  await expect(popup).toHaveAttribute('data-pinned', 'true');
  await expect(page.getByTestId('game-filter')).toHaveCount(0);
  await page.getByTestId('rail-tv').hover();
  await page.waitForTimeout(500);
  await expect(popup).toContainText('4in6');
  const link = popup.getByTestId('mark-game').nth(1);
  await expect(link).toHaveAttribute('href', 'https://hoopsjunkie.io/games/2026-10-21/por-vs-sas');
  await expect(link).toHaveAttribute('target', '_blank');
  await page.keyboard.press('Escape');
  await expect(popup).toHaveCount(0);

  // the TV mark's own; a click on another mark moves the kept one, one elsewhere closes it
  await page.getByTestId('rail-tv').click();
  await expect(popup).toHaveText('National TV: ESPN');
  await por.getByTestId('rail-b2b').click();
  await expect(popup).toContainText('2nd night');
  await page.mouse.click(400, 700);
  await expect(popup).toHaveCount(0);

  // a low window: still whole, on screen
  await page.setViewportSize({ width: 1920, height: 400 });
  await chip.click();
  await expect(popup).toBeVisible();
  expect(await inside(page)).toBe(true);
});
