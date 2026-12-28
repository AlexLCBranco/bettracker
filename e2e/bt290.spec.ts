// BT-290: a "More" bet saved during the game: "got 13 of 5 · 20 → 33 · 14 min post · at Q3 4:12 (est)", the long words in the hover.
import type { ResultNote } from '../src/lib/results';
import { createBet, expect, saved, test } from './helpers';

const DAY = '2026-12-25';
const schedule = { teams: [], games: [['0022600010', DAY, 'SAS', 'NYK', `${DAY}T17:00:00Z`, '', '93-91']] };

test('BT-290: the minutes and the moment of the bet, in a few words', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live bets are not the test’s');
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  // saved an hour and a half after the tip-off
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    const mine = ((await res.json()) as { book: string }[]).filter((b) => b.book === tag);
    await route.fulfill({ response: res, json: mine.map((b) => ({ ...b, createdAt: `${DAY}T18:30:00Z` })) });
  });
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00-03:00'));
  await createBet(request, { book: tag, betText: 'Wembanyama 5 more pts', situation: 'live', part: 'more', had: 2, placedDate: DAY, gameDate: DAY, legs: [{ sport: 'NBA', game: 'Spurs @ Knicks', market: '', selection: 'Wembanyama 5 more pts', odds: 2 }] });
  try {
    await page.goto('/');
    await page.getByRole('tab', { name: /^All/ }).click();
    const had = page.getByTestId('bet-row').getByTestId('had');
    await expect(had).toHaveText(/^ · got \d+ of 5 · 2 → \d+ · \d+ min post · at Q[1-4] \d+:\d\d \(est\)$/);
    await expect(had.getByTestId('minutes')).toHaveAttribute('title', /^Played \d+ min after the bet was placed \(estimated from the time you saved the bet\)\. Placed at Q/);
    await saved(page);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-290.png` });
    // kept on the bet
    await page.reload();
    await expect(had).toHaveText(/ min post · at Q[1-4] \d+:\d\d \(est\)$/);
    await page.getByTestId('results-in').getByRole('button', { name: 'Got it' }).click();
    await saved(page);
  } finally {
    const { resultNotes } = (await (await request.get('/api/units')).json()) as { resultNotes: ResultNote[] };
    const left = resultNotes.filter((n) => !n.seen).map((n) => n.id);
    if (left.length) await request.put('/api/results', { data: { seen: left } });
  }
});
