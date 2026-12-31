// BT-331: Analytics' "Back-to-back": a team's pick, a player's by the box score, a mixed bet's legs, and a row opening its bets.
// The schedule is the test's own; the box score is the saved one the local server reads (BOX_SCORES_DIR).
import type { ResultNote } from '../src/lib/results';
import { createBet, expect, test } from './helpers';

const DAY = '2026-12-25';
// the Knicks played the day before
const schedule = { teams: [], games: [['0022600009', '2026-12-24', 'NYK', 'CHI', '2026-12-24T23:00:00Z', '', '100-90'], ['0022600010', DAY, 'SAS', 'NYK', `${DAY}T17:00:00Z`, '', '93-91']] };

test('BT-331: the breakdown, the legs under it, and a row that opens its bets', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live bets are not the test’s');
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  // only this test's bets reach the page, whatever else the database holds
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book === tag) });
  });
  let asked = 0;
  page.on('request', (r) => void (asked += r.url().includes('/api/player-sides') ? 1 : 0));
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00-03:00'));
  const leg = (selection: string, result = 'pending') => ({ sport: 'NBA', game: 'Spurs @ Knicks', market: '', selection, odds: 2, result });
  const make = (selection: string, over = {}) => createBet(request, { book: tag, placedDate: DAY, gameDate: DAY, legs: [leg(selection)], ...over });
  await make('Knicks ML', { result: 'lost' });
  const brunson = await make('Brunson 30+ pts', { result: 'won' });
  const wemby = await make('Wembanyama 15+ pts', { result: 'won' });
  await make('', { type: 'combination', betText: 'two', result: 'lost', legs: [leg('Knicks ML', 'lost'), leg('over 150.5', 'won')] });
  try {
    await page.goto('/analytics');
    const by = page.getByRole('tablist', { name: 'Break down by' });
    await expect(by).toBeVisible();
    expect(asked).toBe(0);
    await by.getByRole('tab', { name: 'Back-to-back' }).click();
    const table = page.getByRole('table', { name: 'By back-to-back', exact: true });
    await expect(table.locator('thead')).toContainText('Back-to-back (NBA only)');
    await expect(table.getByTestId('row-open')).toHaveText(['His side on its 2nd night', 'Against a side on its 2nd night', 'Mixed']);
    await expect(page.getByTestId('b2b-reading')).toHaveCount(0);
    const lines = table.locator('tbody tr');
    await expect(lines.nth(0)).toContainText('1W/1L');
    await expect(lines.nth(1)).toContainText('1W/0L');
    const legs = page.getByRole('table', { name: 'Leg record by back-to-back' }).getByTestId('b2b-leg-row');
    await expect(legs).toHaveCount(2);
    await expect(legs.nth(0)).toContainText('His side on its 2nd night');
    await expect(legs.nth(1)).toContainText('No side');
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-331.png`, fullPage: true });
    expect(asked).toBe(1);

    await lines.nth(1).click();
    await expect(page).toHaveURL(/b2b=against/);
    await expect(page.locator(`tr[data-bet-id="${wemby.id}"]`)).toBeVisible();
    await expect(page.locator(`tr[data-bet-id="${brunson.id}"]`)).toHaveCount(0);
    await expect(page.locator('[data-testid=filter-chip][data-group=b2b]')).toContainText('Back-to-back: Against a side on its 2nd night');
    // opened anew by its address
    await page.reload();
    await expect(page.getByTestId('bet-row')).toHaveCount(1);
    await expect(page.locator(`tr[data-bet-id="${wemby.id}"]`)).toBeVisible();
  } finally {
    // a notice left open would be on every later test's page
    const { resultNotes } = (await (await request.get('/api/units')).json()) as { resultNotes: ResultNote[] };
    const left = resultNotes.filter((n) => !n.seen).map((n) => n.id);
    if (left.length) await request.put('/api/results', { data: { seen: left } });
  }
});
