// BT-247: a night is over: a player's number comes from the box score, his bets settle, and the ones the app could not read are
// said and left alone. The schedule is the test's own; the box score is the saved one the local server reads (BOX_SCORES_DIR).
import type { ResultNote } from '../src/lib/results';
import { createBet, expect, saved, test } from './helpers';

const DAY = '2026-12-25';
const schedule = { teams: [], games: [['0022600010', DAY, 'SAS', 'NYK', `${DAY}T17:00:00Z`, '', '93-91']] };

test('BT-247: player bets are filled in and settled from the box score, and the unread ones are left', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live bets are not the test’s');
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  // only this test's bets reach the page, whatever else the database holds
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book === tag) });
  });
  let asked = 0;
  page.on('request', (r) => void (asked += r.url().includes('/api/box-scores') ? 1 : 0));
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00-03:00'));
  const make = (selection: string, over = {}) => createBet(request, { book: tag, placedDate: DAY, gameDate: DAY, legs: [{ sport: 'NBA', game: 'Spurs @ Knicks', market: '', selection, odds: 2 }], ...over });
  const won = await make('Brunson 30+ pts');
  const lost = await make('Brunson 35+ pts');
  const part = await make('Wembanyama 15+ pts', { part: '4q' });
  const unread = await make('Wembx 10+ reb');
  const notice = page.getByTestId('results-in');
  const line = (name: string) => notice.getByTestId('result-line').filter({ hasText: name });
  const result = async (id: string) => ((await (await request.get('/api/bets')).json()) as { id: string; result: string; legs: { actual: string }[] }[]).filter((b) => b.id === id).map((b) => [b.result, b.legs[0]!.actual])[0];
  try {
    await page.goto('/');
    await expect(notice.getByTestId('result-line')).toHaveCount(4);
    await expect(line('Brunson 30+ pts')).toContainText('Settled: Won');
    await expect(line('Brunson 30+ pts')).toContainText('32 pts');
    await expect(line('Brunson 35+ pts')).toContainText('Settled: Lost');
    await expect(line('Wembanyama 15+ pts')).toContainText('18 pts in the 4Q');
    await expect(line('Wembx')).toContainText('Left to you');
    await expect(line('Wembx')).toContainText('could not read: no such name in the box score');
    await expect(line('Wembx').getByRole('button', { name: /^Undo/ })).toHaveCount(0);
    await saved(page);
    expect(await result(won.id)).toEqual(['won', '32 pts']);
    expect(await result(lost.id)).toEqual(['lost', '32 pts']);
    expect(await result(part.id)).toEqual(['won', '18 pts']);
    expect(await result(unread.id)).toEqual(['pending', '']);
    await page.getByRole('tab', { name: /^All/ }).click();
    await expect(page.locator(`tr[data-bet-id="${lost.id}"]`)).toContainText('32 pts');
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-247.png` });

    // undone for good; the unread one has nothing to undo; and no box score is asked for again
    await notice.getByRole('button', { name: 'Undo all' }).click();
    await expect(line('Brunson 30+ pts')).toContainText('Undone');
    await expect(line('Wembx')).toContainText('Left to you');
    await saved(page);
    expect(await result(won.id)).toEqual(['pending', '']);
    await notice.getByRole('button', { name: 'Got it' }).click();
    await expect(notice).toHaveCount(0);
    await saved(page);
    expect(asked).toBe(1);
    await page.reload();
    await page.getByRole('tab', { name: /^All/ }).click();
    await expect(page.locator(`tr[data-bet-id="${won.id}"]`)).toBeVisible();
    await expect(notice).toHaveCount(0);
    expect(await result(won.id)).toEqual(['pending', '']);
    expect(asked).toBe(1);
  } finally {
    // a notice left open would be on every later test's page
    const { resultNotes } = (await (await request.get('/api/units')).json()) as { resultNotes: ResultNote[] };
    const left = resultNotes.filter((n) => !n.seen).map((n) => n.id);
    if (left.length) await request.put('/api/results', { data: { seen: left } });
  }
});
