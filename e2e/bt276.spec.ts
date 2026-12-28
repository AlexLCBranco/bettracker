// BT-276: a nickname is read by itself, and a name no box score has is taught once in "Results are in": every bet with it is
// read then, and the lines that said it could not be are gone.
import type { ResultNote } from '../src/lib/results';
import { createBet, expect, saved, test } from './helpers';

const DAY = '2026-12-25';
const schedule = { teams: [], games: [['0022600010', DAY, 'SAS', 'NYK', `${DAY}T17:00:00Z`, '', '93-91']] };

test('BT-276: "Who is this?" teaches a name, and its three lines are read', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live bets are not the test’s');
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book === tag) });
  });
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00-03:00'));
  // a name of its own, so that no other test's bets have it
  const name = `Vicky${tag.replace(/[^a-z]/g, '')}`;
  const make = (selection: string) => createBet(request, { book: tag, placedDate: DAY, gameDate: DAY, legs: [{ sport: 'NBA', game: 'Spurs @ Knicks', market: '', selection, odds: 2 }] });
  const nick = await make('Wemby 30+ pts');
  const taught = [await make(`${name} 40+ pts`), await make(`${name} 41+ pts`), await make(`${name} 45+ pts`)];
  const notice = page.getByTestId('results-in');
  const lines = (text: string) => notice.getByTestId('result-line').filter({ hasText: text });
  const results = async (ids: string[]) => {
    const all = (await (await request.get('/api/bets')).json()) as { id: string; result: string }[];
    return ids.map((id) => all.find((b) => b.id === id)!.result);
  };
  try {
    await page.goto('/');
    await expect(lines('Wemby 30+ pts')).toContainText('Settled: Won');
    await expect(lines('no such name in the box score')).toHaveCount(3);
    await lines(`${name} 45+ pts`).getByRole('button', { name: `Who is ${name}?` }).click();
    const who = notice.getByRole('group', { name: `Who is ${name}?` });
    await who.getByRole('textbox', { name: 'Find a player' }).fill('wemb');
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-276.png` });
    await who.getByRole('button', { name: 'Victor Wembanyama' }).click();
    await expect(lines(name)).toHaveCount(3);
    await expect(lines(`${name} 45+ pts`)).toContainText('Settled: Lost');
    await expect(lines(`${name} 40+ pts`)).toContainText('41 pts');
    await expect(lines('no such name')).toHaveCount(0);
    await saved(page);
    expect(await results([nick.id, ...taught.map((b) => b.id)])).toEqual(['won', 'won', 'won', 'lost']);
    const { sameNames } = (await (await request.get('/api/units')).json()) as { sameNames: Record<string, string> };
    expect(sameNames[`nba|${name.toLowerCase()}`]).toBe('nba|victor wembanyama');
  } finally {
    await request.put('/api/same-names', { data: { [`nba|${name.toLowerCase()}`]: null } });
    const { resultNotes } = (await (await request.get('/api/units')).json()) as { resultNotes: ResultNote[] };
    const left = resultNotes.filter((n) => !n.seen).map((n) => n.id);
    if (left.length) await request.put('/api/results', { data: { seen: left } });
  }
});
