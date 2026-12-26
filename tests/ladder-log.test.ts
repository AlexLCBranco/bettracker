// BT-139: the Ladders page's lists and record, worked out from the bets.
import { describe, expect, it } from 'vitest';
import { breakdown } from '@/lib/analytics';
import { chainPill } from '@/lib/cards';
import { countBets } from '@/lib/dutch';
import { inLadders, isPlaying, ladderGroups, ladderItems, ladderLine, ladderRecord } from '@/lib/ladderLog';
import { withLadderWins } from '@/lib/ladderMoney';
import { chainSummary, ladderProgress, ladderReport } from '@/lib/rollover';
import { byMoney } from '@/lib/scope';
import { summarize } from '@/lib/stats';
import { asUnitBets } from '@/lib/units';
import type { Bet, Ladder } from '@/lib/types';
import { bet, dutchBets } from './helpers';

const L = (over: Partial<Ladder> = {}): Ladder => ({ goalRungs: null, goalAmount: null, taken: false, ...over });
/** One ladder; `over` goes on every rung, `day` is its last rung's. */
const ladder = (id: string, rungs: Partial<Bet>[], over: Partial<Bet> = {}, day = '2026-11-20'): Bet[] =>
  rungs.map((r, i) => bet({ rolloverId: id, ladder: L(), gameDate: i === rungs.length - 1 ? day : '2026-11-01', createdAt: `2026-11-20T12:00:0${i}Z`, betText: `${id} ${i + 1}`, ...over, ...r }));

const taken = ladder('taken', [{ stake: 100, result: 'won' }, { stake: 200, result: 'won', ladder: L({ taken: true, goalRungs: 2 }) }], { ladder: L({ goalRungs: 2 }) }, '2026-11-22');
const lost = ladder('lost', [{ stake: 50, result: 'won' }, { stake: 100, result: 'lost' }], {}, '2026-11-24');
const even = ladder('even', [{ stake: 30, result: 'void', ladder: L({ taken: true }) }], {}, '2026-11-23');
const waiting = ladder('waiting', [{ stake: 10, odds: 3, result: 'won' }]);
const riding = ladder('riding', [{ stake: 10, result: 'won' }, { stake: 20, result: 'pending' }]);
const fromPP = ladder('pp', [{ stake: 1000, result: 'lost' }], { source: { kind: 'pp-win', batch: 'b', ticket: 't' } }, '2026-11-25');
// both splits at 3.00 win: one payout (150) is kept, the other rides and is lost
const double = [...dutchBets('d', [{ stake: 50, odds: 3, result: 'won' }, { stake: 50, odds: 3, result: 'won' }]), ...ladder('dutch', [{ stake: 150, result: 'lost' }], { source: { kind: 'dutch-win', dutch: 'd' } }, '2026-11-26')];
const practice = ladder('practice', [{ stake: 70, result: 'won', ladder: L({ taken: true }) }], { money: 'hypothetical' }, '2026-11-27');
const shot = [bet({ rolloverId: 'shot', stake: 100, odds: 1.5, result: 'won', banked: true })];
const real = [...taken, ...lost, ...even, ...waiting, ...riding, ...fromPP, ...double];
const all = withLadderWins([...real, ...practice, ...shot, bet({ result: 'won' })]);
const ids = (x: { id: string }[]) => x.map((i) => i.id);

describe('the lists', () => {
  it('every ladder and nothing else: playing ones apart, finished newest first', () => {
    const items = ladderItems(all, 'real');
    expect(ids(items.filter(isPlaying)).sort()).toEqual(['riding', 'waiting']);
    expect(ids(items.filter((x) => !isPlaying(x)))).toEqual(['dutch', 'pp', 'lost', 'even', 'taken']);
    expect(ladderItems([bet(), ...shot])).toEqual([]);
  });
  it('the money filter: a practice ladder is never with the real ones', () => {
    expect(ids(ladderItems(all, 'hypothetical'))).toEqual(['practice']);
    expect(ids(ladderItems(all, 'real'))).not.toContain('practice');
    expect(ladderItems(all, 'bonus')).toEqual([]);
    expect(ladderItems(all)).toHaveLength(8);
  });
  it("a row's line: what rides, what waits, what it came to", () => {
    const line = (b: Bet[]) => ladderLine(chainSummary(b), ladderProgress(b), String);
    expect(line(riding)).toBe('Win → 40 · Lose → dead');
    expect(line(waiting)).toBe('30 won, waiting for rung 2');
    expect(line(taken)).toBe('2 rungs climbed · 100 in, 400 out');
    expect(line(lost)).toBe('1 rung climbed · 50 in, 0 out');
  });
});

describe('the record', () => {
  const r = ladderRecord(ladderItems(all, 'real'));
  it('won and lost; a ladder lost at 0 money is a loss; open ones are in neither', () => {
    expect(r).toMatchObject({ started: 7, playing: 2, won: 1, lost: 3, even: 1, winRate: 1 / 4, netProfit: 300 - 50 - 1000 });
    const zero = ladderItems(all, 'real').find((x) => x.id === 'dutch')!;
    expect(zero.summary).toMatchObject({ outcome: 'lost', profit: 0, given: 150 });
    expect(ladderRecord([])).toMatchObject({ started: 0, won: 0, lost: 0, winRate: null, netProfit: 0 });
  });
  it('BT-228: one ended by a cash-out is counted apart, out of the win rate, its money in the net', () => {
    const cashed = ladder('cashed', [{ stake: 100, result: 'won' }, { stake: 200, result: 'cash-out', cashout: 150 }]);
    const t = ladderRecord(ladderItems([...taken, ...lost, ...riding, ...cashed]));
    expect(t).toMatchObject({ started: 4, playing: 1, won: 1, lost: 1, cashed: 1, even: 0, winRate: 1 / 2, netProfit: 300 - 50 + 50 });
    expect(t.from.find((f) => f.kind === 'bet')).toMatchObject({ won: 1, lost: 1, cashed: 1 });
    const word = (b: Bet[]) => chainPill(chainSummary(b)).label.replace(/\s/g, ' ');
    expect([riding, waiting, lost, cashed, taken, even].map(word)).toEqual(['Alive R$ 20,00', 'Alive R$ 30,00', 'Dead', 'Cashed R$ 150,00', 'Won', 'Even']);
    expect(chainPill(chainSummary(cashed.map((b) => ({ ...b, unitSize: 100 }))), true).label).toBe('Cashed 1,5u');
    // a rollover keeps its words
    expect(chainPill(chainSummary(shot)).label).toBe('Open');
  });
  it("BT-229: a dutch's extra win that died on a ladder: 1000 on a dutch, both sides pay 2000, one goes on a ladder and is lost", () => {
    const dutch = dutchBets('D', [{ stake: 500, odds: 4, result: 'won', unitSize: 1000 }, { stake: 500, odds: 4, result: 'won', unitSize: 1000 }]);
    const on = (...rungs: Partial<Bet>[]) => ladder('L', rungs, { source: { kind: 'dutch-win', dutch: 'D' }, unitSize: 1000 });
    const bets = withLadderWins([...dutch, ...on({ stake: 2000, result: 'lost' })]);
    expect(summarize(bets).netProfit).toBe(1000);
    const t = ladderRecord(ladderItems(bets));
    expect(t).toMatchObject({ lost: 1, netProfit: 0, winsLost: 2000, netWithWins: -2000 });
    expect(t.from.map((f) => f.winsLost)).toEqual([2000, 0, 0, 0]);
    // the same in units, bets of two unit sizes
    const u = asUnitBets(ladderItems(bets).flatMap((x) => x.bets))!;
    expect(ladderRecord(ladderItems(u.bets)).winsLost / u.per).toBe(2);
    // his own stake; a win that is still riding, and one that was taken
    expect(ladderRecord(ladderItems(lost))).toMatchObject({ netProfit: -50, winsLost: 0, netWithWins: -50 });
    expect(ladderRecord(ladderItems(withLadderWins([...dutch, ...on({ stake: 2000 })])))).toMatchObject({ winsLost: 0, netWithWins: 0 });
    expect(ladderRecord(ladderItems(withLadderWins([...dutch, ...on({ stake: 2000, result: 'won', ladder: L({ taken: true }) })])))).toMatchObject({ winsLost: 0, netProfit: 4000, netWithWins: 4000 });
  });
  it('by where they came from, also when the PP or the dutch is gone', () => {
    expect(r.from.map((f) => [f.kind, f.started, f.playing, f.won, f.lost, f.netProfit])).toEqual([
      ['dutch', 1, 0, 0, 1, 0],
      ['pp', 1, 0, 0, 1, -1000],
      ['win', 0, 0, 0, 0, 0],
      ['bet', 5, 2, 1, 1, 250],
    ]);
    const alone = ladderRecord(ladderItems(withLadderWins(all.filter((b) => b.dutchId !== 'd')), 'real'));
    expect(alone.from[0]).toMatchObject({ kind: 'dutch', started: 1, lost: 1, netProfit: -150 });
  });
  it("the moved figures are those Analytics' tab had: the same report over the filtered bets", () => {
    for (const scope of ['real', 'bonus', 'hypothetical', 'both'] as const) expect(ladderRecord(ladderItems(all, scope)).report).toEqual(ladderReport(byMoney(all, scope)));
    expect(r.report).toMatchObject({ started: 7, withGoal: 1, reachedGoal: 1, netProfit: r.netProfit, best: { rolloverId: 'taken', profit: 300, rungs: 2 } });
  });
  it("agrees with Analytics' Type breakdown", () => {
    const row = breakdown(byMoney(all, 'real'), 'type').find((x) => x.key === 'ladder')!;
    expect([row.bets, row.pending, row.wins, row.losses, row.profit]).toEqual([r.started, r.playing, r.won, r.lost, r.netProfit]);
    expect(countBets(ladderItems(all, 'real').flatMap((x) => x.bets))).toMatchObject({ wins: r.won, losses: r.lost, pending: r.playing });
  });
  it('"All" shows real and hypothetical side by side, never added', () => {
    const groups = ladderGroups(ladderItems(all), 'both');
    expect(groups.map((g) => [g.money, g.items.length, ladderRecord(g.items).netProfit])).toEqual([
      ['real', 7, r.netProfit],
      ['hypothetical', 1, 70],
    ]);
    expect(ladderGroups(ladderItems(all, 'hypothetical'), 'hypothetical').map((g) => g.money)).toEqual(['hypothetical']);
  });
});

describe('the money in ladders now', () => {
  const g = { goalRungs: null, goalAmount: null, taken: false };
  const r = (id: string, over: Partial<Bet>) => bet({ rolloverId: id, ladder: g, stake: 100, odds: 2, ...over });
  const seed = (id: string, money: Bet['money'], amount: number) => ({ id, money, amount, book: '', source: null, goalRungs: null, goalAmount: null, createdAt: '2026-12-20T12:00:00.000Z' });
  it('what rides, what a won rung holds and what waits for a first bet; not a lost or taken ladder, nor a plain bet or rollover', () => {
    const bets = [
      r('won', { result: 'won' }),
      r('two', { result: 'won', createdAt: '2026-12-01T10:00:00Z' }), r('two', { stake: 200, createdAt: '2026-12-02T10:00:00Z' }),
      r('lost', { result: 'lost' }),
      r('taken', { result: 'won', ladder: { ...g, taken: true } }),
      bet({ stake: 7 }), bet({ stake: 9, rolloverId: 'shot' }),
    ];
    expect(inLadders(bets, [seed('s', 'real', 50)], 'real')).toEqual({ ladders: 3, amounts: [{ money: 'real', amount: 450 }] });
    expect(inLadders(bets.slice(3), [], 'real')).toEqual({ ladders: 0, amounts: [] });
  });
  it('money types are never added together; a bonus rung won holds its winnings as real money', () => {
    const bets = [r('b', { money: 'bonus' }), r('bw', { money: 'bonus', odds: 3, result: 'won' }), r('h', { money: 'hypothetical' })];
    const seeds = [seed('s', 'hypothetical', 3500), seed('sb', 'bonus', 10)];
    expect(inLadders(bets, seeds, 'real').amounts).toEqual([{ money: 'real', amount: 200 }, { money: 'bonus', amount: 110 }]);
    expect(inLadders(bets, seeds, 'hypothetical')).toEqual({ ladders: 2, amounts: [{ money: 'hypothetical', amount: 3600 }] });
  });
});
