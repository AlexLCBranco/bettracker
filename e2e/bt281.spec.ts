// BT-281: "played 9 min after the bet": a bet on the 4Q by itself from the box score, a "More" bet from "Min coming in", typed in
// its row's menu or in the bet window.
import type { ResultNote } from '../src/lib/results';
import { betsTagged, createBet, expect, rowMenu, saved, test } from './helpers';

const DAY = '2026-12-25';
const schedule = { teams: [], games: [['0022600010', DAY, 'SAS', 'NYK', `${DAY}T17:00:00Z`, '', '93-91']] };

test('BT-281: the minutes played after the bet', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live bets are not the test’s');
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book === tag) });
  });
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00-03:00'));
  const make = (selection: string, part: string) => createBet(request, { book: tag, betText: selection, situation: 'live', part, placedDate: DAY, gameDate: DAY, legs: [{ sport: 'NBA', game: 'Spurs @ Knicks', market: '', selection, odds: 2 }] });
  await make('Wembanyama 15 pts', '4q');
  await make('Hart 5 more pts', 'more');
  try {
    await page.goto('/');
    await page.getByRole('tab', { name: /^All/ }).click();
    const row = (text: string) => page.getByTestId('bet-row').filter({ hasText: text });
    await expect(row('Wembanyama 15').getByTestId('had')).toHaveText(/^ ?· got 18 of 15 · played \d+ min after the bet$/);
    await saved(page);
    await page.getByTestId('results-in').getByRole('button', { name: 'Got it' }).click();
    // not known when it was placed: nothing said
    await expect(row('Hart').getByTestId('had')).toHaveCount(0);

    await rowMenu(row('Hart'), 'Had coming in…');
    const editor = row('Hart').getByTestId('had-editor');
    await editor.getByLabel('Min coming in').fill('24');
    await expect(editor).toContainText('played 9 min after the bet');
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-281a.png` });
    await editor.getByLabel('Min coming in').press('Enter');
    await expect(row('Hart').getByTestId('had')).toHaveText('· played 9 min after the bet');
    await saved(page);
    expect((await betsTagged(request, 'Hart')).find((b) => b.book === tag)!.legs[0]!.minIn).toBe(24);

    // in the bet window too, and beside what he had
    await row('Hart').getByRole('button', { name: 'Edit', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Part of game: min coming in')).toHaveValue('24');
    await dialog.getByLabel('Part of game: had coming in').fill('25');
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-281b.png` });
    await dialog.getByRole('button', { name: 'Save changes', exact: true }).click();
    await expect(row('Hart').getByTestId('had')).toHaveText('· needs 5 · has 25 · played 9 min after the bet');
    await saved(page);
    await page.reload();
    await expect(row('Hart').getByTestId('had')).toHaveText('· needs 5 · has 25 · played 9 min after the bet');
    // with what he had, it is read once more and left to him: closed here, or it covers the next tests' buttons
    await page.getByTestId('results-in').getByRole('button', { name: 'Got it' }).click();
    await saved(page);
  } finally {
    const { resultNotes } = (await (await request.get('/api/units')).json()) as { resultNotes: ResultNote[] };
    const left = resultNotes.filter((n) => !n.seen).map((n) => n.id);
    if (left.length) await request.put('/api/results', { data: { seen: left } });
  }
});
