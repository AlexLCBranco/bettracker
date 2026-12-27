// BT-246: the results that came in, saved: the bets change with their note, Undo puts them back, and nothing is done twice.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { planResults, type ResultNote } from '@/lib/results';
import type { Bet } from '@/lib/types';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-results-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'x.db').replace(/\\/g, '/')}`;

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const DAY = '2026-12-27';
const schedule: NbaSchedule = { teams: [], games: [['g1', DAY, 'BOS', 'LAL', '', '', '118-112'], ['g2', DAY, 'NYK', 'MIA', '', '', '100-90']] };
type Answer = { bets: Bet[]; notes: ResultNote[] };

it('settles, keeps the note for the next visit, undoes, and never settles again', async () => {
  const { POST: create } = await import('@/app/api/bets/route');
  const { POST, PUT } = await import('@/app/api/results/route');
  const units = await import('@/app/api/units/route');
  const { getBet, listBets } = await import('@/lib/server/db');
  const req = (method: string, body: unknown) => new Request('http://x/api', { method, body: JSON.stringify(body) });
  const make = async (selection: string, game: string, over = {}) =>
    (await (await create(req('POST', { stake: 10, odds: 2, result: 'pending', placedDate: DAY, gameDate: DAY, book: 'B', legs: [{ sport: 'NBA', game, market: 'ML', selection, odds: 2 }], ...over }) as never)).json()) as Bet;
  const send = async (notes: ResultNote[]) => (await (await POST(req('POST', { notes }))).json()) as Answer;
  const put = async (body: unknown) => (await (await PUT(req('PUT', body))).json()) as Answer;
  const kept = async () => ((await (await units.GET()).json()) as { resultNotes: ResultNote[] }).resultNotes;
  const plan = async () => planResults(await listBets(), { schedule, teams: teamIndex(), notes: await kept() });

  // banked by itself on its win, as when he settles it by hand (BT-87)
  const won = await make('Celtics ML', 'Celtics @ Lakers', { bankOnWin: true, odds: 1.5 });
  const wrong = await make('Heat ML', 'Knicks @ Heat', { result: 'won', situation: 'live' });
  const notes = await plan();
  expect(notes).toHaveLength(2);

  // one of them was edited meanwhile: only the other is done, and the next look does it
  const stale = notes.map((n) => (n.bets[0]!.id === wrong.id ? { ...n, bets: n.bets.map((b) => ({ ...b, stamp: 'old' })) } : n));
  const first = await send(stale);
  expect(first.notes).toHaveLength(1);
  expect(await getBet(won.id)).toMatchObject({ result: 'won', banked: true, legs: [{ actual: '118-112' }] });
  expect(await getBet(wrong.id)).toMatchObject({ result: 'won', legs: [{ actual: '' }] });
  await send(await plan());
  expect(await getBet(wrong.id)).toMatchObject({ result: 'lost', legs: [{ actual: '90-100' }] });
  expect(await kept()).toHaveLength(2);
  expect(await plan()).toEqual([]);
  // the same notes sent twice (another tab) do nothing
  expect(await send(notes)).toEqual({ bets: [], notes: [] });

  // undo: as it was, and left alone from now on
  const id = (b: Bet) => notes.find((n) => n.bets[0]!.id === b.id)!.id;
  const back = await put({ undo: [id(won)] });
  expect(back.bets[0]).toMatchObject({ id: won.id, result: 'pending', banked: false, rolloverId: null, legs: [{ actual: '' }] });
  expect(await plan()).toEqual([]);

  // seen: off the notice, still remembered
  await put({ seen: (await kept()).map((n) => n.id) });
  expect((await kept()).every((n) => n.seen)).toBe(true);
  expect(await plan()).toEqual([]);
  expect((await POST(req('POST', { notes: [{}] }))).status).toBe(400);
  expect((await PUT(req('PUT', {}))).status).toBe(400);
});
