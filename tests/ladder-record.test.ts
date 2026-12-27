// BT-251: ladders are in no normal record (W, L, win rate, bet count); a line says how each ended, on the day it did.
import { describe, expect, it } from 'vitest';
import { angleBlocks, breakdown, partBySport } from '@/lib/analytics';
import { calendarMonth } from '@/lib/calendar';
import { betCountText } from '@/lib/dayPanel';
import { countBets, countedAs, groupRows, inNormalRecord, recordBets } from '@/lib/dutch';
import { headline } from '@/lib/headline';
import { endPieces, ladderEnds } from '@/lib/ladderEnds';
import { ladderItems, ladderRecord, recordLine } from '@/lib/ladderLog';
import { withLadderWins } from '@/lib/ladderMoney';
import { marketRecords } from '@/lib/marketRecord';
import { filterBets, NO_FILTERS } from '@/lib/filters';
import { summarize } from '@/lib/stats';
import { weekTotals } from '@/lib/table';
import { tabDays } from '@/lib/view';
import type { Bet, Ladder } from '@/lib/types';
import { bet } from './helpers';

const DAY = '2026-11-20';
const L: Ladder = { goalRungs: null, goalAmount: null, taken: false };
const on = (gameDate: string, over: Partial<Bet>) => bet({ gameDate, placedDate: gameDate, createdAt: `${gameDate}T12:00:00.000Z`, ...over });
const chain = (id: string, last: Partial<Bet>, first: Partial<Bet> = {}, days = [DAY, DAY]) => [
  on(days[0]!, { id: `${id}1`, rolloverId: id, ladder: L, stake: 100, odds: 2, result: 'won', ...first }),
  on(days[1]!, { id: `${id}2`, rolloverId: id, ladder: first.ladder ?? L, stake: 200, odds: 2, createdAt: `${days[1]}T13:00:00.000Z`, ...last }),
];
const dead = chain('dead', { result: 'lost' });
const taken = chain('taken', { result: 'won', ladder: { ...L, taken: true } });
const cashed = chain('cashed', { result: 'cash-out', cashout: 150 });
const alive = chain('alive', {});
const losses = [on(DAY, { result: 'lost' }), on(DAY, { result: 'lost' })];
/** A won bet made rung 1. */
const fromWin = (last: Partial<Bet>, days?: string[]) => chain('w', last, { ladder: { ...L, from: ['w1'] } }, days);
const said = (bets: Bet[]) => endPieces(ladderEnds(bets)).map((p) => p.text);
const band = (bets: Bet[], date = DAY) => tabDays(bets, 'all', DAY).find((d) => d.date === date)!;
const cell = (bets: Bet[], date = DAY) => calendarMonth(bets, '2026-11', DAY).weeks.flatMap((w) => w.days).find((d) => d.date === date)!;

describe('the rule', () => {
  it('is one function over a row: only a ladder is out', () => {
    const shot = [on(DAY, { rolloverId: 's', result: 'won' }), on(DAY, { rolloverId: 's', result: 'won' })];
    expect(groupRows([...losses, ...shot, ...dead]).map(inNormalRecord)).toEqual([true, true, true, false]);
    expect(recordBets([...losses, ...shot])).toHaveLength(4);
    expect(recordBets([...losses, ...dead])).toEqual(losses);
  });
  it('two lost bets and a dead ladder: 0W-2L and "1 ladder death", the net as it was', () => {
    const all = [...losses, ...dead];
    for (const r of [band(all).record, cell(all), summarize(all), countBets(all)]) expect(r).toMatchObject({ wins: 0, losses: 2 });
    expect([band(all).count, cell(all).bets, summarize(all).betCount]).toEqual([2, 2, 2]);
    expect([said(all), endPieces(band(all).ends)[0]!.text, endPieces(cell(all).ends)[0]!.text]).toEqual([['1 ladder death'], '1 ladder death', '1 ladder death']);
    expect([band(all).nets[0]!.value, cell(all).net, summarize(all).netProfit]).toEqual([-300, -300, -300]);
    const [w] = [...weekTotals(tabDays(all, 'all', DAY)).values()];
    expect(w).toMatchObject({ count: 2, record: { wins: 0, losses: 2 }, ends: [{ id: 'dead', end: 'dead' }] });
  });
  it('a won, a cashed or a running ladder adds nothing; what is open is still open', () => {
    const all = [...losses, ...taken, ...cashed, ...alive];
    expect(countBets(all)).toMatchObject({ count: 2, wins: 0, losses: 2, pending: 1 });
    expect(said(all)).toEqual(['1 ladder won', '1 ladder cashed']);
    expect(said([...dead, ...chain('dead2', { result: 'lost' })])).toEqual(['2 ladder deaths']);
    expect(countedAs(all, 'won')).toEqual([]);
    expect(countedAs([...losses, ...dead], 'lost')).toEqual(losses);
  });
  it('a day with nothing but a ladder is not an empty day', () => {
    expect(cell(dead)).toMatchObject({ bets: 0, ladders: 1, wins: 0, losses: 0, net: -100 });
    expect([betCountText(0, 1), betCountText(0), betCountText(2, 1)]).toEqual(['1 ladder', '0 bets', '2 bets']);
  });
});

describe('a won bet that was made rung 1', () => {
  it('stays one win, whatever the ladder does', () => {
    for (const last of [{ result: 'lost' }, { result: 'won' }, {}] as Partial<Bet>[]) expect(countBets(fromWin(last))).toMatchObject({ count: 1, wins: 1, losses: 0 });
    const all = fromWin({ result: 'lost' });
    expect(band(all)).toMatchObject({ count: 1, record: { wins: 1, losses: 0 }, ends: [{ end: 'dead' }] });
    expect(cell(all)).toMatchObject({ bets: 1, wins: 1, losses: 0, net: -100 });
    // the money is the ladder's
    expect(summarize(all)).toMatchObject({ netProfit: -100, totalWagered: 100, winRate: 1 });
    expect(countedAs(all, 'won')).toEqual(all);
  });
  it('on its own day, the ladder on the day it ended; a period with only one of them has only that', () => {
    const all = [...fromWin({ result: 'lost' }, ['2026-11-17', DAY]), on('2026-11-17', { result: 'lost' })];
    expect(cell(all, '2026-11-17')).toMatchObject({ bets: 2, wins: 1, losses: 1, ends: [] });
    expect(cell(all)).toMatchObject({ bets: 0, ladders: 1, wins: 0, losses: 0, ends: [{ end: 'dead' }] });
    expect(band(all, '2026-11-17')).toMatchObject({ count: 2, record: { wins: 1, losses: 1 }, ends: [] });
    expect(band(all)).toMatchObject({ count: 0, record: { wins: 0, losses: 0 } });
    const last = { from: DAY, to: DAY };
    const [g] = headline(filterBets(all, { ...NO_FILTERS, ...last }), 'real', false, last);
    expect(g).toMatchObject({ summary: { wins: 0, losses: 0, betCount: 0, netProfit: -100 }, ends: [{ end: 'dead' }] });
    const first = { from: '2026-11-17', to: '2026-11-17' };
    expect(headline(filterBets(all, { ...NO_FILTERS, ...first }), 'real', false, first)[0]).toMatchObject({ summary: { wins: 1, losses: 1 }, ends: [] });
  });
  it('in the week of its win, with no other bet that day', () => {
    const all = [...fromWin({ result: 'lost' }, ['2026-11-17', DAY])];
    expect([...weekTotals(tabDays(all, 'all', DAY)).values()][0]).toMatchObject({ count: 1, record: { wins: 1, losses: 0 } });
  });
  it('a bet the picks were only copied from is counted once, as itself', () => {
    const src = on(DAY, { id: 'src', result: 'won' });
    expect(countBets([src, ...chain('c', { result: 'lost' }, { ladder: { ...L, from: ['src'] } })])).toMatchObject({ count: 1, wins: 1, losses: 0 });
  });
});

describe('Analytics', () => {
  const all = [on(DAY, { result: 'won' }), ...losses, ...dead, ...taken];
  it('no ladder in the win rate; the money as it was', () => {
    expect(summarize(all)).toMatchObject({ betCount: 3, winRate: 1 / 3, netProfit: 100 - 200 - 100 + 300 });
  });
  it('every breakdown: the money in the row, the ladder in no count; the Type row has its own record', () => {
    for (const d of ['sport', 'market', 'book', 'situation', 'part', 'odds'] as const) {
      const rows = breakdown(all, d).filter((r) => !r.parent);
      expect([d, rows.reduce((s, r) => s + r.bets, 0), rows.reduce((s, r) => s + r.wins, 0), rows.reduce((s, r) => s + r.profit, 0)]).toEqual([d, 3, 1, 100]);
      expect(rows.flatMap((r) => r.ends ?? []).map((e) => e.end).sort()).toEqual(['dead', 'won']);
    }
    const type = breakdown(all, 'type');
    expect(type.find((r) => r.key === 'ladder')).toMatchObject({ own: true, bets: 2, wins: 1, losses: 1, profit: 200 });
    expect(type.find((r) => r.key === 'solo')).toMatchObject({ bets: 3, wins: 1, losses: 2 });
    const [sport] = partBySport(all);
    expect([sport!.total.bets, sport!.rows[0]!.bets, sport!.total.profit]).toEqual([3, 3, 100]);
  });
  it('the won bet made rung 1 is a solo win, its money in the Ladder row', () => {
    const type = breakdown(fromWin({ result: 'lost' }), 'type');
    expect(type.map((r) => [r.key, r.bets, r.wins, r.losses, r.profit]).sort()).toEqual([['ladder', 1, 0, 1, -100], ['solo', 1, 1, 0, 0]]);
  });
  it('an angle bet that became a rung is one win of its choice', () => {
    const angle = { reason: 'r', choice: 'ML' as const, board: 'b' };
    const [b] = angleBlocks(fromWin({ result: 'lost' }).map((x) => (x.id === 'w1' ? { ...x, angle } : x)) as Bet[]);
    expect(b!.rows[0]).toMatchObject({ bets: 1, wins: 1, losses: 0, profit: -100 });
  });
});

it('the Ladders page has its record as before, and the ladder box says it', () => {
  const all = withLadderWins([...losses, ...dead, ...taken, ...cashed, ...alive]);
  const r = ladderRecord(ladderItems(all, 'real'));
  expect(r).toMatchObject({ started: 4, playing: 1, won: 1, lost: 1, cashed: 1, winRate: 0.5 });
  expect(recordLine(r)).toBe('Ladders: 1 won · 1 dead · 1 cashed');
  expect(recordLine(ladderRecord([]))).toBe('');
});

it("the rail's record of a market has no ladder, its net has", () => {
  const [m] = marketRecords({ kind: 'bet', bet: bet() }, [...losses, ...dead], [...losses, ...dead], new Map());
  expect(m).toMatchObject({ bets: 2, wins: 0, losses: 2, net: [{ profit: -300 }] });
});
