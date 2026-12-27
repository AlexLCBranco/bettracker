// BT-245: the answer for one ladder has all the whiteboard's ladder board shows: rungs with bets, legs, games and notes, the picks planned and the bets skipped.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import type { NbaSchedule } from '@/lib/boxScore';
import { listLadders, oneLadder } from '@/lib/ladderCard';
import { checkSkipped, type SkippedBet } from '@/lib/skippedBets';
import { stampOf } from '@/lib/stamp';
import type { Ladder } from '@/lib/types';
import { bet, leg } from './helpers';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-board-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'test.db').replace(/\\/g, '/')}`;
process.env.NBA_SCHEDULE_FILE = 'tests/fixtures/nba-schedule.json';
const db = await import('@/lib/server/db');
const { validateBet } = await import('@/lib/validate');
const { GET } = await import('@/app/api/ladders/route');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const [D1, D2, D3] = ['2026-11-20', '2026-11-21', '2026-11-22'];
const schedule: NbaSchedule = { teams: [], games: [['g-okc', D1, 'OKC', 'DEN'], ['g-mem', D2, 'MEM', 'LAC'], ['g-mia', D3, 'MIA', 'CHI']] };
const ladder: Ladder = { goalRungs: null, goalAmount: 1000, taken: false, planned: [{ id: 'p-none', selection: 'Somebody 20 pts', odds: null, date: '' }, { id: 'p-heat', selection: 'Heat ML', odds: 1.8, date: D3 }] };
const on = (n: number, over: object) => bet({ rolloverId: 'l1', ladder, createdAt: `2026-11-2${n}T10:00:00.000Z`, ...over });
const okc = (selection: string) => [leg({ sport: 'NBA', game: 'Thunder @ Nuggets', selection })];
const bets = [
  on(0, { id: 'a', dutchId: 'd1', stake: 50, odds: 3, result: 'won', gameDate: D1, betText: 'Shai 30 pts', legs: okc('Shai 30 pts'), preAnalysis: 'split note' }),
  on(0, { id: 'b', dutchId: 'd1', stake: 50, odds: 3, result: 'lost', gameDate: D1, betText: 'Jokic 30 pts', legs: okc('Jokic 30 pts') }),
  on(1, { id: 'c', stake: 150, odds: 1.8, gameDate: D2, betText: 'Grizzlies ML', legs: [leg({ sport: 'NBA', game: 'Grizzlies @ Clippers', selection: 'Grizzlies ML' })], postAnalysis: 'after' }),
];
const skip = (over: object = {}): SkippedBet => {
  const v = checkSkipped({ id: 's1', why: 'Odds melted', ladder: 'l1', after: 'a', result: 'won', createdAt: '2026-11-20T13:00:00.000Z', bet: { ...bet({ betText: 'Clippers ML', gameDate: D2, legs: [leg({ sport: 'NBA', game: 'Grizzlies @ Clippers', selection: 'Clippers ML' })] }), stake: null, odds: null }, ...over });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};
const input = { bets, schedule, skippedBets: [skip()], dutchNotes: { d1: { dutchId: 'd1', label: '', name: '', preAnalysis: 'both are hot', liveAnalysis: 'never sent', postAnalysis: '' } } };

it('a dutch rung, a rung being played, a planned pick and a skipped bet', () => {
  const l = oneLadder('l1', input)!.ladder;
  expect(l.board).toBe('https://gauntlet-home.vercel.app/?ladder=l1');
  expect(l.chat).toBe('https://selfchat.alexlcb.workers.dev/?ramble=ladder%3Al1');
  expect(l.rungs.map((r) => [r.number, r.result, r.day, r.pill.label, r.money, r.bets.map((b) => `${b.id} ${b.result}`)])).toEqual([[1, 'won', D1, 'Lives', 'real', ['a won', 'b lost']], [2, 'pending', D2, 'Pending', 'real', ['c pending']]]);
  expect(l.rungs[0]!.legs.map((x) => [x.bet, x.text, x.game, x.gameIds, x.result])).toEqual([['a', 'Shai 30 pts', 'Thunder @ Nuggets', ['g-okc'], 'won'], ['b', 'Jokic 30 pts', 'Thunder @ Nuggets', ['g-okc'], 'lost']]);
  expect(l.rungs[1]!.legs).toMatchObject([{ bet: 'c', gameIds: ['g-mem'], day: D2, result: 'pending' }]);
  // whose note each is, with what saves it back
  expect(l.rungs[0]!.notes).toEqual({ of: { kind: 'dutch', id: 'd1' }, pre: { text: 'both are hot', stamp: stampOf('both are hot') }, post: { text: '', stamp: stampOf('') } });
  expect(l.rungs[1]!.notes).toBeUndefined();
  expect(l.rungs.flatMap((r) => r.bets).map((b) => [b.notes.of.kind, b.notes.of.id, b.notes.pre.text, b.notes.post.text])).toEqual([['bet', 'a', 'split note', ''], ['bet', 'b', '', ''], ['bet', 'c', '', 'after']]);
  expect(JSON.stringify(l)).not.toContain('never sent');
  expect(l.planned).toEqual([
    { id: 'p-heat', text: 'Heat ML', game: 'Heat @ Bulls', gameIds: ['g-mia'], odds: '1.80', day: D3 },
    { id: 'p-none', text: 'Somebody 20 pts', game: '', gameIds: [], odds: '', day: '' },
  ]);
  expect(l.skipped).toMatchObject([{ id: 's1', text: 'Clippers ML', why: 'Odds melted', result: 'won', label: 'Woulda won', after: 1, day: D2, odds: '', stake: '', legs: [{ gameIds: ['g-mem'], result: 'won', odds: '' }] }]);
});

it('the rest of the answer is as it was, the list has none of it, and a ladder with no bet yet has empty lists', () => {
  const { ladder: l, api } = oneLadder('l1', input)!;
  expect(api).toBe(1);
  expect(l).toMatchObject({ status: { state: 'alive', amount: 150 }, bars: [{ bar: { goal: 1000 } }] });
  expect(l.rows.map((r) => r.kind)).toEqual(['rung', 'leg', 'leg', 'skipped', 'rung', 'leg', 'planned', 'planned']);
  expect(Object.keys(listLadders(input).ladders[0]!)).not.toContain('rungs');
  const waiting = { id: 'w 1', amount: 500, money: 'real' as const, book: '', source: null, goalRungs: null, goalAmount: null, createdAt: '2026-11-21T12:00:00.000Z' };
  expect(oneLadder('w 1', { bets: [], ladderSeeds: [waiting] })!.ladder).toMatchObject({ state: 'waiting', rungs: [], planned: [], skipped: [], board: 'https://gauntlet-home.vercel.app/?ladder=w%201' });
});

it('GET: a planned pick on a player gets the game his earlier bets say; one nothing is known of gets none', async () => {
  const add = async (over: object) => {
    const v = validateBet({ stake: 100, odds: 2, result: 'pending', placedDate: '2026-10-20', gameDate: '2026-10-20', book: '', betText: 'x', legs: [], ...over });
    if (!v.ok) throw new Error(v.error);
    return db.createBet(v.value);
  };
  // two games of the same team say which one he is on
  await add({ betText: 'Cade 25 pts', placedDate: '2026-10-10', gameDate: '2026-10-10', legs: [{ sport: 'NBA', game: 'Pistons @ Heat', selection: 'Cade 25 pts' }] });
  await add({ betText: 'Cade 20 pts', placedDate: '2026-10-08', gameDate: '2026-10-08', legs: [{ sport: 'NBA', game: 'Pistons @ Bulls', selection: 'Cade 20 pts' }] });
  await add({ rolloverId: 'ro', ladder: { goalRungs: null, goalAmount: null, taken: false, planned: [{ id: 'p1', selection: 'Cade 30 pts', odds: 2, date: '2026-10-20' }, { id: 'p2', selection: 'Nobody 30 pts', odds: 2, date: '2026-10-20' }] }, betText: 'Rung', preAnalysis: 'why' });
  const { ladder: l } = await (await GET(new Request('http://localhost/bets/api/ladders?id=ro'))).json();
  expect(l.planned.map((p: { id: string; gameIds: string[] }) => [p.id, p.gameIds])).toEqual([['p1', ['0022600001']], ['p2', []]]);
  expect(l.rungs[0].bets[0].notes.pre.text).toBe('why');
});
