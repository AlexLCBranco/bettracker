// BT-179: the slate's marks on the rail's games: B2B, 3in4 and TV. The schedule is the test's own.
import type { Page } from '@playwright/test';
import { createBet, expect, test } from './helpers';

const DAY = '2026-10-22';
const at = (id: string, date: string, away: string, home: string, tv = '') => [`00226000${id}`, date, away, home, `${date}T23:30:00Z`, tv];
const schedule = {
  teams: [],
  games: [
    at('01', '2026-10-19', 'POR', 'DAL'),
    at('02', '2026-10-19', 'MIN', 'UTA'),
    at('03', '2026-10-21', 'POR', 'SAS'),
    at('04', '2026-10-21', 'MIN', 'HOU'),
    // the longest names, every mark at once
    at('05', DAY, 'POR', 'MIN', 'ESPN'),
    at('06', DAY, 'DEN', 'OKC', 'ABC'),
    at('07', DAY, 'MIA', 'CHI'),
    at('08', '2026-10-23', 'LAL', 'DEN'),
  ],
};

const game = (page: Page, name: string) => page.getByTestId('rail-game').filter({ hasText: name });

test('BT-179: a TV game with a B2B team shows both; every line is one height, with the bet count at its end', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live day are not the test’s');
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  await page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`));
  for (const [n, g] of ['Trail Blazers @ Timberwolves', 'Trail Blazers @ Timberwolves', 'Heat @ Bulls'].entries())
    await createBet(request, { placedDate: DAY, gameDate: DAY, legs: [{ sport: 'NBA', game: g, selection: `${tag} ${n}`, odds: 2 }] });
  await page.setViewportSize({ width: 1920, height: 870 });
  await page.goto('/');

  const nuggets = game(page, 'Nuggets @ Thunder').or(game(page, 'NuggetsB2B @ Thunder'));
  await expect(nuggets.getByTestId('rail-tv')).toHaveAttribute('title', 'National TV: ABC');
  await expect(nuggets.locator('[data-team=DEN]').getByTestId('rail-b2b')).toHaveAttribute('title', 'Nuggets: back-to-back, 1st night (plays again tomorrow)');
  await expect(nuggets.locator('[data-team=OKC]').getByTestId('rail-b2b')).toHaveCount(0);
  await expect(nuggets.getByTestId('rail-3in4')).toHaveCount(0);
  const plain = game(page, 'Heat @ Bulls');
  await expect(plain.locator('[data-testid=rail-tv], [data-testid=rail-b2b], [data-testid=rail-3in4]')).toHaveCount(0);

  const full = page.getByTestId('rail-game').filter({ has: page.locator('[data-team=POR]') });
  for (const team of ['POR', 'MIN']) {
    await expect(full.locator(`[data-team=${team}]`).getByTestId('rail-b2b')).toHaveAttribute('data-leg', '2');
    await expect(full.locator(`[data-team=${team}]`).getByTestId('rail-3in4')).toHaveAttribute('title', /19\/10, 21\/10, 22\/10/);
  }
  // 1920 wide, and the narrowest window that has the rail; then with wider letters, as GitHub's Linux browser draws them
  for (const [width, wider] of [[1920, false], [1815, false], [1815, true]] as const) {
    await page.setViewportSize({ width, height: 870 });
    if (wider) await page.addStyleTag({ content: '[data-testid=rail-game-name] * { letter-spacing: 0.6px !important }' });
    await expect(full.locator('[data-team=POR]')).toContainText('POR');
    const lines = await page.getByTestId('rail-game').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
    expect(new Set(lines).size, `heights at ${width}: ${lines}`).toBe(1);
    const counts = await page.getByTestId('rail-game-bets').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().right)));
    expect(counts).toHaveLength(2);
    expect(new Set(counts).size).toBe(1);
    // nothing is cut off
    const over = () => page.getByTestId('rail-game-name').evaluateAll((els) => Math.max(...els.map((e) => e.firstElementChild!.getBoundingClientRect().right - e.getBoundingClientRect().right)));
    await expect.poll(over, { message: `cut at ${width}${wider ? ', wider letters' : ''}` }).toBeLessThanOrEqual(0.5);
    if (process.env.SHOT) await page.getByTestId('day-rail').screenshot({ path: `${process.env.SHOT}-179-${width}.png` });
  }
});
