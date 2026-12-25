// BT-223: a game is marked watched once, in the panel or from a row's menu, every bet on it shows it, and Analytics compares.
import { createBet, expect, rowMenu, saved, test, viewMenu } from './helpers';

const DAY = '2026-10-22';
const at = (id: string, date: string, away: string, home: string, tv = '') => [`00226000${id}`, date, away, home, `${date}T23:30:00Z`, tv];
const schedule = { teams: [], games: [at('05', DAY, 'POR', 'MIN', 'ESPN'), at('07', DAY, 'MIA', 'CHI')] };

test('BT-223: marked in the panel and from a menu, on every bet of the game, and split in Analytics', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live day are not the test’s');
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  // only this test's bets reach the page, whatever else the database holds
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book.includes(tag)) });
  });
  await page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`));
  await page.setViewportSize({ width: 1880, height: 900 });
  const make = (text: string, game: string, over = {}) => createBet(request, { book: tag, betText: `${tag} ${text}`, placedDate: DAY, gameDate: DAY, legs: [{ sport: 'NBA', game, market: 'Points', selection: `${tag} ${text}`, odds: 2 }], ...over });
  const one = await make('one', 'Blazers @ Timberwolves', { result: 'won' });
  const two = await make('two', 'wolves vs Portland', { result: 'lost' });
  const heat = await make('heat', 'Heat @ Bulls', { result: 'lost' });
  const none = await make('none', 'Suns @ Jazz', { result: 'won', placedDate: '2026-10-20', gameDate: '2026-10-20' });
  try {
    await page.goto('/');
    await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
    await page.keyboard.press('Escape');
    await page.getByRole('tab', { name: /^All/ }).click();
    const row = (id: string) => page.locator(`tr[data-bet-id="${id}"]`);
    await expect(row(one.id)).toBeVisible();
    await expect(page.getByTestId('watched-mark')).toHaveCount(0);

    // the panel: one click, both bets of the game
    const rail = page.getByTestId('day-rail');
    const eye = rail.getByRole('button', { name: 'Watched Blazers @ Timberwolves' });
    await eye.click();
    await expect(eye).toHaveAttribute('aria-pressed', 'true');
    // the same game typed another way
    await expect(rail.getByRole('button', { name: 'Watched wolves @ Portland' })).toHaveAttribute('aria-pressed', 'true');
    for (const b of [one, two]) await expect(row(b.id).getByTestId('watched-mark')).toHaveCount(1);
    await expect(row(heat.id).getByTestId('watched-mark')).toHaveCount(0);

    // a row's menu
    await rowMenu(row(heat.id), 'Did not watch');
    await expect(row(heat.id).getByTestId('not-watched-mark')).toHaveCount(1);
    await expect(row(none.id).getByTestId('watched-mark').or(row(none.id).getByTestId('not-watched-mark'))).toHaveCount(0);
    await saved(page);
    await page.reload();
    await expect(row(two.id).getByTestId('watched-mark')).toHaveCount(1);
    await expect(row(heat.id).getByTestId('not-watched-mark')).toHaveCount(1);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-223.png` });

    // Analytics: three rows, each opening its bets
    await page.goto('/analytics');
    await page.getByRole('tablist', { name: 'Break down by' }).getByRole('tab', { name: 'Watched' }).click();
    const lines = page.getByRole('table', { name: 'By watched' }).locator('tbody tr');
    await expect(lines).toHaveCount(3);
    await expect(lines.nth(0)).toContainText('Watched');
    await expect(lines.nth(0)).toContainText('1W/1L');
    await expect(lines.nth(1)).toContainText('Not watched');
    await expect(lines.nth(2)).toContainText('Not answered');
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-223-a.png`, fullPage: true });
    await lines.nth(1).click();
    await expect(page).toHaveURL(/watched=not/);
    await expect(row(heat.id)).toBeVisible();
    await expect(page.getByTestId('bet-row')).toHaveCount(1);

    // the same choice again takes it off, and Ctrl+Z puts it back
    await rowMenu(row(heat.id), 'Did not watch');
    await expect(row(heat.id)).toHaveCount(0);
    await page.keyboard.press('Control+z');
    await expect(row(heat.id).getByTestId('not-watched-mark')).toHaveCount(1);
    await saved(page);
  } finally {
    await request.put('/api/watched', { data: { [`${DAY}|MIN vs POR`]: null, [`${DAY}|CHI vs MIA`]: null } });
  }
});
