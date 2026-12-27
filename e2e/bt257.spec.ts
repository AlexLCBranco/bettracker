// BT-257: under "What happened", the numbers behind it, from the saved box score; and a number typed that it has otherwise.
import type { ResultNote } from '../src/lib/results';
import type { Bet } from '../src/lib/types';
import { createBet, expect, saved, test } from './helpers';

const DAY = '2026-12-25';
const schedule = { teams: [], games: [['0022600010', DAY, 'SAS', 'NYK', `${DAY}T17:00:00Z`, '', '93-91']] };

test('BT-257: settled bets show the numbers behind them, and a wrong typed number is told, never corrected by itself', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live bets are not the test’s');
  await page.setViewportSize({ width: 1900, height: 1000 });
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book === tag) });
  });
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00-03:00'));
  const make = (selection: string, actual: string, result: string, over = {}) => createBet(request, { betText: selection, book: tag, placedDate: DAY, gameDate: DAY, result, legs: [{ sport: 'NBA', game: 'Spurs @ Knicks', market: '', selection, odds: 2, actual }], ...over });
  const points = await make('Wembanyama 40+ pts', '41 pts', 'won');
  const assists = await make('Castle 6+ ass', '7 ass', 'won');
  const ml = await make('Spurs ML', '93-91', 'won');
  const over = await make('Brunson 25+ pts', '24 pts', 'lost');
  const low = await make('Brunson 20+ pts', '24 pts', 'won');
  const kept = await make('Wembanyama 10+ reb', '12 reb', 'won');
  const row = (b: { id: string }) => page.locator(`tr[data-bet-id="${b.id}"]`);
  const extras = (b: { id: string }) => row(b).getByTestId('extras');
  const read = async (b: { id: string }) => ((await (await request.get('/api/bets')).json()) as Bet[]).find((x) => x.id === b.id)!;
  const notice = page.getByTestId('results-in');
  try {
    await page.goto('/');
    await page.getByRole('tab', { name: /^All/ }).click();
    await expect(extras(points)).toHaveText('10-24 FG · 42% · 2-6 3P · 19-22 FT · 4 TO');
    await expect(row(points)).toContainText('41 pts');
    await expect(extras(ml)).toContainText('Spurs 28-83 FG · 34%');
    await expect(extras(ml)).toContainText('Knicks 36-85 FG · 42%');
    await expect(extras(assists)).toContainText('5 TO · 35 min');

    // his own number, kept with the pick
    await extras(assists).getByLabel('Potential assists').fill('13');
    await extras(assists).getByLabel('Potential assists').press('Enter');
    await saved(page);
    expect((await read(assists)).legs[0]!.facts).toMatchObject({ pot: 13 });

    // told, first in the notice; nothing changed
    await expect(notice.getByTestId('result-line')).toHaveCount(1);
    await expect(notice.getByTestId('result-line').first()).toContainText('Check this one');
    await expect(notice.getByTestId('result-line').first()).toContainText('You typed 24 pts · box score says 32 pts');
    await expect(row(low).getByTestId('box-check')).toContainText('You typed 24 pts · box score says 32 pts');
    expect(await read(over)).toMatchObject({ result: 'lost', legs: [{ actual: '24 pts' }] });
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-257.png` });

    // "Keep" is not asked again
    await row(kept).getByRole('button', { name: 'Keep 12' }).click();
    await expect(row(kept).getByTestId('box-check')).toHaveCount(0);
    await saved(page);

    // "Use" writes it on both bets on the pick, one undo step
    await row(over).getByRole('button', { name: 'Use 32' }).click();
    await expect(page.getByTestId('box-check')).toHaveCount(0);
    await saved(page);
    expect(await read(over)).toMatchObject({ result: 'won', legs: [{ actual: '32 pts' }] });
    expect(await read(low)).toMatchObject({ result: 'won', legs: [{ actual: '32 pts' }] });
    await page.keyboard.press('Control+z');
    await expect(row(low).getByTestId('box-check')).toBeVisible();
    await saved(page);
    expect(await read(over)).toMatchObject({ result: 'lost', legs: [{ actual: '24 pts' }] });
    expect(await read(low)).toMatchObject({ result: 'won', legs: [{ actual: '24 pts' }] });

    // read from the bets after a reload, not from the box score again; and in the panel at the right
    let asked = 0;
    page.on('request', (r) => void (asked += r.url().includes('/api/box-scores') ? 1 : 0));
    await page.reload();
    await page.getByRole('tab', { name: /^All/ }).click();
    await expect(extras(points)).toHaveText('10-24 FG · 42% · 2-6 3P · 19-22 FT · 4 TO');
    await expect(row(kept).getByTestId('box-check')).toHaveCount(0);
    await expect(extras(assists).getByLabel('Potential assists')).toHaveValue('13');
    await row(points).getByText('Wembanyama 40+ pts').first().click();
    await expect(page.getByTestId('rail-happened')).toContainText('10-24 FG · 42%');
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-257b.png` });
    expect(asked).toBe(0);
  } finally {
    const { resultNotes } = (await (await request.get('/api/units')).json()) as { resultNotes: ResultNote[] };
    const left = resultNotes.filter((n) => !n.seen).map((n) => n.id);
    if (left.length) await request.put('/api/results', { data: { seen: left } });
  }
});
