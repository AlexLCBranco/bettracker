// BT-257: what the box scores say, saved on the legs: only on the pick it was read for, kept by later edits, gone with an undo.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { slimBox } from '@/lib/playerBox';
import { planFacts, planResults, type FactFound, type ResultNote } from '@/lib/results';
import type { Bet } from '@/lib/types';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-found-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'x.db').replace(/\\/g, '/')}`;
afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const DAY = '2026-12-25';
const schedule: NbaSchedule = { teams: [], games: [['0022600010', DAY, 'SAS', 'NYK', '', '', '93-91']] };
const boxes = { '0022600010': slimBox(JSON.parse(readFileSync('tests/fixtures/box-scores/0022600010.json', 'utf8')))! };

it('saves them with the results, and undo takes them off again', async () => {
  const { POST: create } = await import('@/app/api/bets/route');
  const { POST, PUT } = await import('@/app/api/results/route');
  const { getBet, listBets } = await import('@/lib/server/db');
  const req = (method: string, body: unknown) => new Request('http://x/api', { method, body: JSON.stringify(body) });
  const make = async (selection: string, actual: string, result: string) =>
    (await (await create(req('POST', { stake: 10, odds: 2, result, placedDate: DAY, gameDate: DAY, book: 'B', legs: [{ sport: 'NBA', game: 'Spurs @ Knicks', market: '', selection, odds: 2, actual }] }) as never)).json()) as Bet;
  const send = async (body: { notes: ResultNote[]; found: FactFound[] }) => (await (await POST(req('POST', body))).json()) as { bets: Bet[]; notes: ResultNote[] };
  const ctx = { schedule, teams: teamIndex(), boxes, notes: [] as ResultNote[] };

  const open = await make('Wembanyama 40+ pts', '', 'pending');
  const typed = await make('Brunson 25+ pts', '24 pts', 'lost');
  const bets = await listBets();
  const found = planFacts(bets, ctx);
  const { notes } = await send({ notes: planResults(bets, ctx), found });
  expect(notes).toHaveLength(2);
  const line = '10-24 FG · 42% · 2-6 3P · 19-22 FT · 4 TO';
  expect(await getBet(open.id)).toMatchObject({ result: 'won', legs: [{ actual: '41 pts', facts: { box: [line] } }] });
  // told, not corrected
  expect(await getBet(typed.id)).toMatchObject({ result: 'lost', legs: [{ actual: '24 pts', facts: { says: '32 pts' } }] });
  expect(planFacts(await listBets(), { ...ctx, notes })).toEqual([]);
  // sent twice, or for a pick that is not that any more: nothing
  expect((await send({ notes: [], found })).bets).toEqual([]);
  expect((await send({ notes: [], found: found.map((f) => ({ ...f, selection: 'another' })) })).bets).toEqual([]);

  await PUT(req('PUT', { undo: notes.filter((n) => n.bets[0]!.id === open.id).map((n) => n.id) }));
  const back = (await getBet(open.id))!;
  expect(back).toMatchObject({ result: 'pending', legs: [{ actual: '' }] });
  expect(back.legs[0]!.facts?.box).toBeUndefined();
});
