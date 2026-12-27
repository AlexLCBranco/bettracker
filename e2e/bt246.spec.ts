// BT-246: a night is over: its moneylines are filled in, settled or corrected, the notice waits until it is closed, and
// Undo puts a bet back for good. The schedule, with its scores, is the test's own.
import type { ResultNote } from '../src/lib/results';
import { createBet, expect, saved, test } from './helpers';

const DAY = '2026-12-27';
const game = (id: string, away: string, home: string, score = '', ot = '') => [`00226009${id}`, DAY, away, home, `${DAY}T23:30:00Z`, '', score, ot];
const before = { teams: [], games: [game('01', 'BOS', 'LAL'), game('02', 'NYK', 'MIA')] };
const final = { teams: [], games: [game('01', 'BOS', 'LAL', '118-112'), game('02', 'NYK', 'MIA', '127-118', 'OT')] };

test('BT-246: results come in, are said until closed, and each can be undone', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live bets are not the test’s');
  let schedule = before;
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  // only this test's bets reach the page, whatever else the database holds
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book === tag) });
  });
  await page.clock.setFixedTime(new Date('2026-12-28T12:00:00-03:00'));
  const make = (selection: string, on: string, over = {}) => createBet(request, { book: tag, placedDate: DAY, gameDate: DAY, legs: [{ sport: 'NBA', game: on, market: 'ML', selection, odds: 2 }], ...over });
  const open = await make('Celtics ML', 'Celtics @ Lakers');
  const wrong = await make('Heat ML', 'Knicks @ Heat', { result: 'won', situation: 'live' });
  const typed = await make('Lakers ML', 'Celtics @ Lakers', { situation: 'live', legs: [{ sport: 'NBA', game: 'Celtics @ Lakers', market: 'ML', selection: 'Lakers ML', odds: 2, actual: 'my words' }] });
  const spread = await make('Celtics -3.5', 'Celtics @ Lakers', { legs: [{ sport: 'NBA', game: 'Celtics @ Lakers', market: 'Spread', selection: 'Celtics -3.5', odds: 2 }] });
  const row = (id: string) => page.locator(`tr[data-bet-id="${id}"]`);
  const notice = page.getByTestId('results-in');
  const line = (name: string) => notice.getByTestId('result-line').filter({ hasText: name });
  const result = async (id: string) => ((await (await request.get('/api/bets')).json()) as { id: string; result: string; legs: { actual: string }[] }[]).filter((b) => b.id === id).map((b) => [b.result, b.legs[0]!.actual])[0];
  try {
    // no score yet: nothing
    await page.goto('/');
    await page.getByRole('tab', { name: /^All/ }).click();
    await expect(row(open.id)).toBeVisible();
    await expect(notice).toHaveCount(0);

    schedule = final;
    await page.reload();
    await expect(notice.getByTestId('result-line')).toHaveCount(3);
    await expect(line('Celtics ML')).toContainText('Settled: Won');
    await expect(line('Celtics ML')).toContainText('118-112 · won by 6');
    await expect(line('Heat ML')).toContainText('Corrected: Won → Lost');
    await expect(line('Heat ML')).toContainText('118-127 OT · lost by 9 in OT');
    await expect(line('Lakers ML')).toContainText('Settled: Lost');
    await saved(page);
    expect(await result(open.id)).toEqual(['won', '118-112']);
    expect(await result(wrong.id)).toEqual(['lost', '118-127 OT']);
    expect(await result(typed.id)).toEqual(['lost', 'my words']);
    expect(await result(spread.id)).toEqual(['pending', '']);

    // still there on the next visit; the rows say the margin
    await page.reload();
    await expect(notice.getByTestId('result-line')).toHaveCount(3);
    await page.getByRole('tab', { name: /^All/ }).click();
    await expect(row(open.id).getByTestId('actual')).toContainText('→ 118-112 · won by 6');
    await expect(row(open.id).getByTestId('close-mark')).toHaveCount(1);
    await expect(row(wrong.id).getByTestId('actual')).toContainText('lost by 9 in OT');
    await expect(row(wrong.id).getByTestId('close-mark')).toHaveCount(0);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-246.png` });

    // one line undone, then all of them; none is touched again
    await notice.getByRole('button', { name: 'Undo: Heat ML' }).click();
    await expect(line('Heat ML')).toContainText('Undone');
    await saved(page);
    expect(await result(wrong.id)).toEqual(['won', '']);
    await notice.getByRole('button', { name: 'Undo all' }).click();
    await expect(line('Celtics ML')).toContainText('Undone');
    await saved(page);
    expect(await result(open.id)).toEqual(['pending', '']);
    expect(await result(typed.id)).toEqual(['pending', 'my words']);
    await notice.getByRole('button', { name: 'Got it' }).click();
    await expect(notice).toHaveCount(0);
    await page.reload();
    await page.getByRole('tab', { name: /^All/ }).click();
    await expect(row(open.id)).toBeVisible();
    await expect(notice).toHaveCount(0);
    expect(await result(open.id)).toEqual(['pending', '']);
  } finally {
    // a notice left open would be on every later test's page
    const { resultNotes } = (await (await request.get('/api/units')).json()) as { resultNotes: ResultNote[] };
    const left = resultNotes.filter((n) => !n.seen).map((n) => n.id);
    if (left.length) await request.put('/api/results', { data: { seen: left } });
  }
});
