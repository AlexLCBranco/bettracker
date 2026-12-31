// BT-244: the day's answer for the whiteboard says each leg apart, with its game and result, and the picks planned for the day.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import type { NbaSchedule } from '@/lib/boxScore';
import { dayCards } from '@/lib/dayCards';
import type { Bet } from '@/lib/types';
import { bet, dutchBets, leg } from './helpers';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-legs-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'test.db').replace(/\\/g, '/')}`;
process.env.NBA_SCHEDULE_FILE = 'tests/fixtures/nba-schedule.json';
const db = await import('@/lib/server/db');
const { validateBet } = await import('@/lib/validate');
const { GET } = await import('@/app/api/cards/route');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const D1 = '2026-11-20';
const D2 = '2026-11-21';
const schedule: NbaSchedule = { teams: [], games: [['g-okc', D1, 'OKC', 'DEN'], ['g-mem', D2, 'MEM', 'LAC'], ['g-mia', D2, 'MIA', 'CHI']] };
const shai = [leg({ sport: 'NBA', game: 'Thunder @ Nuggets', selection: 'Shai 30 pts' })];
const grizzlies = [leg({ sport: 'NBA', game: 'Grizzlies @ Clippers', selection: 'Grizzlies ML' })];
const of = (bets: Bet[]) => dayCards(D2, { bets, schedule }).cards[0]!.legs.map((l) => [l.text, l.game, l.gameIds.join(), l.day, l.result, l.odds]);

it('a rollover with a won leg on another game and a pending one on this game', () => {
  const roll = [bet({ rolloverId: 'r', banked: true, result: 'won', odds: 1.5, betText: 'Shai 30 pts', gameDate: D1, legs: shai }), bet({ rolloverId: 'r', odds: 1.8, betText: 'Grizzlies ML', gameDate: D2, createdAt: '2026-11-21T10:00:00.000Z', legs: grizzlies })];
  const legs = [['Shai 30 pts', 'Thunder @ Nuggets', 'g-okc', D1, 'won', '1.50'], ['Grizzlies ML', 'Grizzlies @ Clippers', 'g-mem', D2, 'pending', '1.80']];
  expect(of(roll)).toEqual(legs);
  // under the first leg's day it is a card that moved on, with the same legs
  expect(dayCards(D1, { bets: roll, schedule }).movedOn[0]!.legs.map((l) => [l.text, l.result])).toEqual([['Shai 30 pts', 'won'], ['Grizzlies ML', 'pending']]);
  // the fields from before are as they were
  expect(dayCards(D2, { bets: roll }).cards[0]).toMatchObject({ title: 'Shai 30 pts + Grizzlies ML', settled: false, lines: [{ result: 'won' }, { result: 'pending' }] });
});

it('a combination, a dutch, and a ladder rung of a dutch with a single leg next to it', () => {
  const heat = leg({ sport: 'NBA', game: 'Heat @ Bulls', selection: 'Heat ML', odds: 2.1 });
  const half = bet({ type: 'combination', gameDate: D2, legs: [{ ...grizzlies[0]!, result: 'won', odds: 1.9 }, heat] });
  expect(of([half])).toEqual([['Grizzlies ML', 'Grizzlies @ Clippers', 'g-mem', D2, 'won', '1.90'], ['Heat ML', 'Heat @ Bulls', 'g-mia', D2, 'pending', '2.10']]);
  const dutch = dutchBets('d', [{ gameDate: D2, result: 'won', odds: 3, legs: grizzlies }, { gameDate: D2, result: 'void', odds: 4, legs: [heat] }]);
  expect(of(dutch).map((l) => [l[0], l[4], l[5]])).toEqual([['Grizzlies ML', 'won', '3.00'], ['Heat ML', 'void', '4.00']]);
  const ladder = { goalRungs: null, goalAmount: null, taken: false };
  const split = (selection: string) => ({ type: 'combination' as const, gameDate: D2, rolloverId: 'l', ladder, legs: [leg({ sport: 'NBA', game: 'Heat @ Bulls', selection, odds: 3 }), leg({ sport: 'NBA', game: 'Grizzlies @ Clippers', selection: 'Grizzlies ML', result: 'won', odds: 1.5 })] });
  expect(of(dutchBets('d2', [split('Bam 20 pts'), split('Coby 20 pts')])).map((l) => [l[0], l[2], l[4]])).toEqual([['Bam 20 pts', 'g-mia', 'pending'], ['Coby 20 pts', 'g-mia', 'pending'], ['Grizzlies ML', 'g-mem', 'won']]);
  // no schedule: the game is there by name only
  expect(dayCards(D2, { bets: [half] }).cards[0]!.legs[0]).toMatchObject({ game: 'Grizzlies @ Clippers', gameIds: [] });
});

it('the planned picks: with the game they carry or the one sure for them, else none; a placed one is gone', async () => {
  // 0022600006 in the saved schedule: Cavaliers @ 76ers on that day
  const DAY = '2026-10-22';
  const pick = (id: string, n: number, over = {}) => db.savePlannedBet({ id, selection: `${id} ML`, odds: null, date: DAY, createdAt: `2026-10-20T12:00:0${n}.000Z`, ...over });
  const make = async (over: Record<string, unknown>) => {
    const v = validateBet({ stake: 10, odds: 2, result: 'pending', placedDate: DAY, gameDate: DAY, betText: 'x', legs: [], ...over });
    if (!v.ok) throw new Error(v.error);
    return db.createBet(v.value);
  };
  await make({ placedDate: '2026-10-05', gameDate: '2026-10-05', result: 'won', legs: [{ sport: 'NBA', game: 'Sixers @ Magic', selection: 'Maxey 25 pts' }] });
  await make({ placedDate: '2026-10-08', gameDate: '2026-10-08', result: 'won', legs: [{ sport: 'NBA', game: 'Sixers @ Heat', selection: 'Maxey 20 pts' }] });
  await pick('Cavs', 1, { odds: 1.8 });
  await pick('board', 2, { selection: 'Mitchell 30 pts', game: 'Cavs @ Sixers' });
  await pick('player', 3, { selection: 'Maxey 30 pts' });
  // BT-361: never bet on; the saved players file says 76ers, and has two Edwards
  await pick('roster', 4, { selection: 'LeBron 25 pts' });
  await pick('shared', 4, { selection: 'Edwards 25 pts' });
  await pick('unsure', 4, { selection: 'Somebody 10 pts' });
  await pick('placed', 5, { selection: 'Embiid 30 pts' });
  await pick('other', 6, { date: '2026-10-23' });
  const became = await make({ betText: 'Embiid 30 pts' });
  await db.deletePlannedBet('placed', { bet: became.id });

  const ask = async () => (await (await GET(new Request(`http://localhost/bets/api/cards?date=${DAY}`))).json()) as ReturnType<typeof dayCards>;
  const { planned, cards } = await ask();
  expect(planned.map((p) => [p.id, p.game, p.gameIds.join(), p.odds])).toEqual([
    ['Cavs', 'Cavaliers @ 76ers', '0022600006', '1.80'],
    ['board', 'Cavs @ Sixers', '0022600006', ''],
    ['player', 'Cavaliers @ 76ers', '0022600006', ''],
    ['roster', 'Cavaliers @ 76ers', '0022600006', ''],
    ['shared', '', '', ''],
    ['unsure', '', '', ''],
  ]);
  expect(planned.every((p) => p.planned)).toBe(true);
  // no card among the bets'
  expect(cards.map((c) => c.title)).toEqual(['Embiid 30 pts']);
});

it('a pick whose day is over says so, with no way to place it', () => {
  const plan = { planned: [{ id: 'p', selection: 'Heat ML', odds: null, date: D2, createdAt: '' }], past: [], sameNames: {} };
  const on = (today: string) => dayCards(D2, { bets: [], schedule, plan: { ...plan, today } }).planned[0]!;
  expect(on(D2)).toMatchObject({ state: 'waiting', gameIds: ['g-mia'], place: '/bets?place=p' });
  expect(on('2026-11-22')).toMatchObject({ state: 'not-placed' });
  expect(on('2026-11-22').place).toBeUndefined();
});
