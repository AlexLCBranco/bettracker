// Every way a ladder starts: any win, or any amount, in any money; with its first bet now or later.
import { describe, expect, it } from 'vitest';
import { bankroll, heldFor, type MoneyEntry } from '@/lib/bankroll';
import { readSource, winKey } from '@/lib/betSource';
import { dayCards } from '@/lib/dayCards';
import { ladderItems, ladderRecord } from '@/lib/ladderLog';
import { withLadderWins } from '@/lib/ladderMoney';
import { betWins, pickWins, readyWins } from '@/lib/ladderReady';
import { readSeed, waitingSeeds, type LadderSeed } from '@/lib/ladderSeed';
import { betWinOrigin, laddersByWin, winInfo } from '@/lib/ladderStart';
import { summarize } from '@/lib/stats';
import { buildExport, parseImport } from '@/lib/transfer';
import type { Bet } from '@/lib/types';
import { bet, dutchBets } from './helpers';

const L = { goalRungs: null, goalAmount: null, taken: false };
const shot = (over: Partial<Bet> = {}) => [
  bet({ rolloverId: 's', stake: 100, odds: 1.5, result: 'won', betText: 'a', createdAt: '2026-12-01T10:00:00Z' }),
  bet({ rolloverId: 's', stake: 150, odds: 1.2, result: 'won', betText: 'b', createdAt: '2026-12-02T10:00:00Z', ...over }),
];
const source = { kind: 'bet-win', of: 'rollover', id: 's' } as const;
const rung = (over: Partial<Bet> = {}) => bet({ rolloverId: 'lad', ladder: L, stake: 180, result: 'lost', source, createdAt: '2026-12-03T10:00:00Z', ...over });

describe('won rollovers and one-sided dutches', () => {
  it('a finished rollover that won offers all it paid; one open, lost or a ladder does not', () => {
    expect(betWins(shot())).toMatchObject([{ key: 'rollover-win:s', amount: 180, from: { prefill: { stake: '180', money: 'real' }, source } }]);
    for (const over of [{ banked: true }, { result: 'lost' as const }, { result: 'pending' as const }, { ladder: L }]) expect(betWins(shot(over))).toEqual([]);
  });
  it('a dutch won on one side in profit offers that payout; a losing or pending one, and a double win, do not', () => {
    const two = (a: Partial<Bet>, b: Partial<Bet>) => dutchBets('d', [a, b].map((x) => ({ stake: 50, odds: 3, ...x })));
    expect(betWins(two({ result: 'won' }, { result: 'lost' }))).toMatchObject([{ key: 'dutch-win:d', amount: 150 }]);
    expect(betWins(two({ result: 'won', money: 'bonus' }, { result: 'lost', money: 'bonus' }))).toMatchObject([{ amount: 100, from: { prefill: { money: 'real' } } }]);
    expect(betWins(two({ result: 'won', odds: 1.5 }, { result: 'lost' }))).toEqual([]);
    expect(betWins(two({ result: 'won' }, { result: 'pending' }))).toEqual([]);
    expect(betWins(two({ result: 'won' }, { result: 'won' }))).toEqual([]);
  });
  it('the ladder links to it and moves no money: both count what their bets made', () => {
    const all = withLadderWins([...shot(), rung()]);
    expect(summarize(all).netProfit).toBe(80 - 180);
    expect(readyWins(betWins(all), all, [])).toEqual([]);
    expect(laddersByWin(all).get(winKey(source))).toBe('lad');
    expect(betWinOrigin([rung()], all, {})).toMatchObject({ key: 'rollover:s', name: 'a + b', warning: null });
    expect(betWinOrigin([rung()], [rung()], {})).toBeNull();
    expect(winInfo(source, { bets: all, batches: [], notes: {} })).toMatchObject({ what: 'rollover', paid: 180, ladder: 'lad' });
    expect(ladderRecord(ladderItems(all)).from.find((f) => f.kind === 'win')).toMatchObject({ started: 1, lost: 1 });
  });
  it('a source is read back; a broken one is none', () => {
    expect(readSource(JSON.stringify(source))).toEqual(source);
    expect(readSource({ ...source, of: 'x' })).toBeNull();
  });
});

describe('the wins to pick from', () => {
  it('single wins in any money and cash-outs in profit, with what rides; newest first', () => {
    const bets = [
      bet({ id: 'r', result: 'won', gameDate: '2026-12-01' }),
      bet({ id: 'b', result: 'won', money: 'bonus', odds: 3, gameDate: '2026-12-02' }),
      bet({ id: 'h', result: 'won', money: 'hypothetical', gameDate: '2026-12-03' }),
      bet({ id: 'c', result: 'cash-out', cashout: 130, gameDate: '2026-12-04' }),
      bet({ id: 'x', result: 'cash-out', cashout: 90 }),
      bet({ id: 'p' }),
    ];
    expect(pickWins([], bets).map((w) => [w.bet!.id, w.amount, w.money, w.what])).toEqual([
      ['c', 130, 'real', 'Cash-out'],
      ['h', 200, 'hypothetical', 'Single'],
      ['b', 200, 'real', 'Single'],
      ['r', 200, 'real', 'Single'],
    ]);
  });
});

describe('a ladder waiting for its first bet', () => {
  const seed = (over: Partial<LadderSeed> = {}): LadderSeed => ({ id: 'lad', amount: 150, money: 'bonus', book: '', source: null, goalRungs: 3, goalAmount: null, createdAt: '2026-12-19T10:00:00.000Z', ...over });
  it('waits until its ladder, or another from the same win, exists', () => {
    const started = (bets: Bet[]) => waitingSeeds([seed(), seed({ id: 'other', source })], bets, laddersByWin(bets)).map((s) => s.id);
    expect(started([])).toEqual(['lad', 'other']);
    expect(started([rung({ source: null })])).toEqual(['other']);
    expect(started([rung({ rolloverId: 'third' })])).toEqual(['lad']);
  });
  it('is refused without an amount, money or a sane goal', () => {
    expect(readSeed(seed())).toEqual(seed());
    for (const bad of [{ amount: 0 }, { amount: 0.001 }, { money: 'x' }, { goalRungs: 1.5 }, { goalAmount: -1 }, { id: '' }]) expect(readSeed({ ...seed(), ...bad })).toBeNull();
  });
  it('is in the export file and back; older files have none', () => {
    const file = (seeds: LadderSeed[]) => JSON.parse(JSON.stringify(buildExport([], 'x', undefined, [], [], [], [], [], [], {}, [], seeds)));
    expect(parseImport(file([seed()]))).toMatchObject({ ok: true, ladderSeeds: [seed()] });
    expect(parseImport(file([]))).toMatchObject({ ok: true, ladderSeeds: [] });
  });
});

describe('a ladder with no bet yet has its money already', () => {
  const D = { kind: 'dutch-win', dutch: 'D' } as const;
  const seed = (over: Partial<LadderSeed> = {}): LadderSeed => ({ id: 'lad', amount: 150, money: 'real', book: 'Bet365', source: D, goalRungs: null, goalAmount: null, createdAt: '2026-12-19T15:00:00.000Z', ...over });
  const two = () => dutchBets('D', [0, 1].map(() => ({ stake: 50, odds: 3, result: 'won' as const })));
  const first = bet({ rolloverId: 'lad', ladder: L, stake: 150, odds: 2, source: D });
  const entry = (over: Partial<MoneyEntry> = {}): MoneyEntry => ({ id: 'e', money: 'real', direction: 'in', amount: 1000, book: 'Bet365', date: '2026-12-01', note: '', expiry: null, createdAt: 'x', updatedAt: 'x', ...over });
  const roll = (seeds: LadderSeed[], entries = [entry()], bets: Bet[] = []) => bankroll(entries, bets, '2026-12-20', [], seeds);

  it("is off the dutch's win at once, as when its first bet is pending", () => {
    const waiting = withLadderWins(two(), [seed()]);
    expect(summarize(waiting).netProfit).toBe(50);
    expect(waiting.map((b) => b.toLadder)).toEqual([undefined, { amount: 150, ladder: 'lad' }]);
    expect(summarize(withLadderWins([...two(), first], [seed()])).netProfit).toBe(50);
    expect(summarize(withLadderWins(waiting, [])).netProfit).toBe(200);
  });
  it('a part of the win takes that part; other money, or a win that is gone, takes nothing', () => {
    expect(summarize(withLadderWins(two(), [seed({ amount: 60 })])).netProfit).toBe(140);
    expect(summarize(withLadderWins(two(), [seed({ money: 'hypothetical' })])).netProfit).toBe(200);
    const [a, b] = two();
    expect(summarize(withLadderWins([a!, { ...b!, result: 'lost' }], [seed()])).netProfit).toBe(50);
  });
  it("the day's cards say the same", () => {
    const bets = two();
    expect(dayCards(bets[0]!.gameDate, { bets, ladderSeeds: [seed()] }).cards.map((c) => c.net)).toEqual([50]);
  });
  it('is out of the bankroll of its book, in any money', () => {
    expect(roll([seed({ source: null })]).real).toMatchObject({ total: 850, pending: 150, loose: 0, books: [{ balance: 850, pending: 150 }] });
    expect(roll([seed({ source: null, money: 'bonus' })], [entry({ money: 'bonus' })]).bonus).toMatchObject({ total: 850, pending: 150 });
    expect(roll([seed({ source: null, money: 'hypothetical', book: '' })], [entry({ money: 'hypothetical', book: '' })]).hypothetical).toMatchObject({ total: 850, loose: 0 });
  });
  it('with no book it is off the total only; a book with no entry, or a start after it, changes nothing', () => {
    expect(roll([seed({ book: '' })]).real).toMatchObject({ total: 850, pending: 150, loose: 150, missing: [], books: [{ balance: 1000, pending: 0 }] });
    expect(roll([seed({ book: 'Other' })]).real).toMatchObject({ total: 1000, pending: 0, missing: [] });
    expect(roll([seed({ book: '' })], [entry({ date: '2026-12-20' })]).real).toMatchObject({ total: 1000, loose: 0 });
    expect(roll([seed({ book: '' })], []).real).toMatchObject({ total: null, pending: 0 });
  });
  it('its first bet is paid with the money in it, not taken twice', () => {
    const b = roll([seed()]);
    expect(heldFor(b, seed(), 'real', 'bet365')).toBe(150);
    expect(heldFor(b, seed(), 'real', 'Other')).toBe(0);
    expect(heldFor(b, seed(), 'bonus', 'Bet365')).toBe(0);
    expect(heldFor(b, undefined, 'real', 'Bet365')).toBe(0);
  });
});
