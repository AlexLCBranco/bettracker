// BT-180: waiting ladder amounts joined into one, and money added to a ladder that is running. Added money is money put in,
// never profit, wherever it came from and whichever rung it went on.
import { describe, expect, it } from 'vitest';
import { bankroll, heldFor, type MoneyEntry } from '@/lib/bankroll';
import { rowCard } from '@/lib/cards';
import { allAdds, joinedAdds, readAdded, withAdded } from '@/lib/ladderAdds';
import { goalBars } from '@/lib/ladderBars';
import { oneLadder, listLadders } from '@/lib/ladderCard';
import { inLadders, ladderItems, ladderLine, ladderRecord } from '@/lib/ladderLog';
import { unmarked, withLadderWins } from '@/lib/ladderMoney';
import { addsWaiting, joinSeeds, readSeed, seedParts, startingSeeds, takesMoney, waitingSeeds, waitingWins, type LadderSeed } from '@/lib/ladderSeed';
import { planFromLadder, DEFAULT_PLAN } from '@/lib/ladderSim';
import { laddersByWin, laddersFrom, winNames } from '@/lib/ladderStart';
import { formatMoney } from '@/lib/money';
import { chainAsBet, chainSummary, chainWouldPay, collapseRollovers, detachPlan, ladderNext, ladderOf, ladderProgress, ladderStrip } from '@/lib/rollover';
import { countRows } from '@/lib/dutch';
import { summarize } from '@/lib/stats';
import { buildExport, parseImport } from '@/lib/transfer';
import type { Bet, LadderAdd } from '@/lib/types';
import { asUnitBets, atCurrentUnit, toStoredPatch } from '@/lib/units';
import { bet, dutchBets } from './helpers';

const L = { goalRungs: null, goalAmount: null, taken: false };
const at = (n: number) => `2026-12-0${n}T10:00:00.000Z`;
const seed = (over: Partial<LadderSeed> = {}): LadderSeed => ({ id: 's1', amount: 50, money: 'real', book: '', source: null, goalRungs: null, goalAmount: null, createdAt: at(3), ...over });
const piece = (over: Partial<LadderAdd> = {}): LadderAdd => ({ id: 's1', amount: 50, book: '', source: null, createdAt: at(3), ...over });
const rung = (n: number, over: Partial<Bet> = {}) => bet({ id: `r${n}`, rolloverId: 'lad', ladder: L, stake: 100, odds: 2, createdAt: at(n), ...over });
const m = (n: number) => formatMoney(n).replace(/\s/g, ' ');
/** 100 won at 2.00, 50 added, 250 on the second rung. */
const two = (over: Partial<Bet> = {}) => [rung(1, { result: 'won' }), rung(2, { stake: 250, ladder: { ...L, added: [piece()] }, ...over })];
const waiting = (seeds: LadderSeed[], bets: Bet[]) => waitingSeeds(seeds, bets, laddersByWin(bets));

describe('two waiting amounts joined', () => {
  const D = (dutch: string) => ({ kind: 'dutch-win', dutch }) as const;
  const wins = () => [...dutchBets('A', [0, 1].map(() => ({ stake: 50, odds: 3, result: 'won' as const }))), ...dutchBets('B', [0, 1].map(() => ({ stake: 40, odds: 5, result: 'won' as const })))];
  const a = seed({ id: 'a', amount: 150, source: D('A'), book: 'Bet365' });
  const b = seed({ id: 'b', amount: 200, source: D('B'), book: 'Betano', goalAmount: 900 });
  const one = joinSeeds(a, b, 'j')!;

  it('are one of the sum, each piece keeping where it came from', () => {
    expect(joinSeeds(seed({ id: 'x', amount: 1747.52 }), seed({ id: 'y', amount: 1747.52 }), 'z')!.amount).toBe(3495.04);
    expect(one).toMatchObject({ id: 'j', amount: 350, source: D('A'), goalAmount: 900 });
    expect(seedParts(one).map((p) => [p.amount, p.book, p.source])).toEqual([[150, 'Bet365', D('A')], [200, 'Betano', D('B')]]);
    expect(winNames(seedParts(one), { bets: wins(), batches: [], notes: { B: { dutchId: 'B', name: 'The other', label: '' } as never } })).toMatch(/ and The other$/);
    expect(readSeed(JSON.parse(JSON.stringify(one)))).toEqual(one);
    // a third, joined to the two
    const three = joinSeeds(seed({ id: 't', amount: 10 }), one, 'k')!;
    expect([three.amount, three.source, seedParts(three).length]).toEqual([360, D('A'), 3]);
    expect(seedParts(three).reduce((s, p) => s + p.amount, 0)).toBe(360);
  });
  it('never mix money', () => {
    expect(joinSeeds(a, { ...b, money: 'hypothetical' }, 'j')).toBeNull();
    expect(joinSeeds(a, a, 'j')).toBeNull();
  });
  it('move the same money joined or apart, and undone or removed it is all back', () => {
    const net = (seeds: LadderSeed[]) => summarize(withLadderWins(wins(), seeds)).netProfit;
    expect([net([]), net([a, b]), net([one])]).toEqual([520, 170, 170]);
    expect(waitingWins([one], [])).toEqual([['dutch:A', 'j'], ['dutch:B', 'j']]);
  });
  it('a ladder started with them loses none of his own money, and both wins are on it', () => {
    const first = bet({ rolloverId: 'j', ladder: withAdded(L, one.added!), stake: 350, odds: 2, source: one.source, result: 'lost' });
    const all = withLadderWins([...wins(), first], [one]);
    expect(waiting([one], all)).toEqual([]);
    expect(chainSummary(all.filter((x) => x.rolloverId === 'j'))).toMatchObject({ outcome: 'lost', stake: 350, given: 350, profit: 0 });
    expect(summarize(all).netProfit).toBe(520 - 350);
    expect([...laddersByWin(all)]).toEqual([['dutch:A', 'j'], ['dutch:B', 'j']]);
    // a first stake typed smaller than the joined money never gives back more than it had
    const small = withLadderWins([...wins(), { ...first, stake: 100 }]);
    expect(chainSummary(small.filter((x) => x.rolloverId === 'j')).profit).toBe(0);
    expect(summarize(small).netProfit).toBe(520 - 100);
  });
  it('each leaves the balance of its own book', () => {
    const entry = (book: string): MoneyEntry => ({ id: book, money: 'real', direction: 'in', amount: 1000, book, date: '2026-12-01', note: '', expiry: null, createdAt: 'x', updatedAt: 'x' });
    const roll = bankroll([entry('Bet365'), entry('Betano')], [], '2026-12-20', [], [one]);
    expect(roll.real.books.map((x) => x.balance)).toEqual([850, 800]);
    expect([heldFor(roll, one, 'real', 'Bet365'), heldFor(roll, one, 'real', 'Betano')]).toEqual([150, 200]);
  });
});

describe('money added to a running ladder', () => {
  it('between rungs: the next stake grows by it', () => {
    const bets = withLadderWins([rung(1, { result: 'won' })], [seed({ into: 'lad' })]);
    const s = chainSummary(bets);
    expect(s).toMatchObject({ outcome: 'open', banked: 250, waits: 50, stake: 100 });
    expect(ladderNext(bets, m)).toBe('next rung: R$ 250,00');
    expect(ladderStrip(bets, m)).toBe('R$ 100,00 → R$ 200,00 + R$ 50,00 → next rung: R$ 250,00');
    expect(ladderLine(s, ladderProgress(bets), m)).toBe('R$ 200,00 won + R$ 50,00 added, waiting for rung 2');
    expect(unmarked(bets)[0]).not.toHaveProperty('waits');
  });
  it('during an open rung: it waits, and joins the rung after it', () => {
    const seeds = [seed({ into: 'lad' })];
    const bets = withLadderWins([rung(1)], seeds);
    expect(chainSummary(bets)).toMatchObject({ outcome: 'pending', waits: 50, stake: 100, profit: 0 });
    expect(ladderNext(bets, m)).toBe('next: R$ 200,00 @ 2.00 + R$ 50,00');
    expect(ladderLine(chainSummary(bets), ladderProgress(bets), m)).toBe('Win → R$ 250,00 · Lose → dead');
    const won = withLadderWins([{ ...bets[0]!, result: 'won' }], seeds);
    expect(chainSummary(won).banked).toBe(250);
    // placed: the rung has it, and nothing waits; that rung deleted, it waits again
    expect(waiting(seeds, two())).toEqual([]);
    expect(addsWaiting(waiting(seeds, two().slice(0, 1)), two().slice(0, 1)).get('lad')).toEqual(seeds);
  });
  it('is never profit: won, lost, even, and still going', () => {
    const profit = (over: Partial<Bet>) => chainSummary(two(over)).profit;
    const taken = { ladder: { ...L, taken: true, added: [piece()] } };
    expect(profit({ result: 'lost' })).toBe(-150);
    expect(profit({ result: 'won', ...taken })).toBe(500 - 150);
    // 100 made 200; the 50 only came back
    expect(profit({ result: 'void', ...taken })).toBe(100);
    expect(profit({ result: 'pending' })).toBe(0);
    for (const over of [{ result: 'lost' as const }, { result: 'won' as const, ...taken }, { result: 'void' as const, ...taken }]) {
      const all = two(over);
      const sum = summarize(all);
      expect([sum.netProfit, sum.settledStake, countRows(all).count]).toEqual([chainSummary(all).profit, 150, 1]);
      expect(ladderRecord(ladderItems(all)).netProfit).toBe(chainSummary(all).profit);
      const once = collapseRollovers(all);
      expect(collapseRollovers(once)).toEqual(once);
    }
    expect(chainAsBet(two()).stake * chainAsBet(two()).odds).toBeCloseTo(500);
    expect(chainWouldPay(two({ result: 'lost' }))).toBe(500);
  });
  it('waiting when the rung loses or the money is taken, it was never on it: it is a line of its own again', () => {
    const seeds = [seed({ into: 'lad' })];
    for (const last of [rung(1, { result: 'lost' }), rung(1, { result: 'won', ladder: { ...L, taken: true } })]) {
      const bets = withLadderWins([last], seeds);
      expect(chainSummary(bets).profit).toBe(last.result === 'lost' ? -100 : 100);
      expect(startingSeeds(waiting(seeds, bets), bets)).toEqual(seeds);
    }
    expect(startingSeeds(waiting(seeds, []), [])).toEqual(seeds);
  });
  it('from a dutch, what the bets made is the same total whether it waits, plays or loses', () => {
    const source = { kind: 'dutch-win', dutch: 'D' } as const;
    const dutch = dutchBets('D', [0, 1].map(() => ({ stake: 25, odds: 2, result: 'won' as const, createdAt: at(1) })));
    const s = seed({ source, into: 'lad' });
    const net = (bets: Bet[]) => summarize(withLadderWins([...dutch, ...bets], [s])).netProfit;
    expect(net([rung(1)])).toBe(0);
    expect(withLadderWins([...dutch, rung(1)], [s])[1]!.toLadder).toEqual({ amount: 50, ladder: 'lad' });
    const lost = two({ result: 'lost', ladder: { ...L, added: [piece({ source })] } });
    // the dutch keeps 0 of its 50, the ladder lost his own 100
    expect(net(lost)).toBe(50 - 150);
    expect(chainSummary(withLadderWins([...dutch, ...lost], [s]).filter((b) => b.rolloverId))).toMatchObject({ given: 50, profit: -100 });
    expect(laddersByWin(lost).get('dutch:D')).toBe('lad');
  });
  it('a PP whose win was added is on that ladder too', () => {
    const source = { kind: 'pp-win', batch: 'b1', ticket: 't7' } as const;
    expect([...laddersFrom(two({ ladder: { ...L, added: [piece({ source })] } }), 'b1')]).toEqual([['t7', 'lad']]);
  });
  it('is known by every later rung, so taking one out loses nothing and makes no profit', () => {
    const added = [piece()];
    const three = [...two({ result: 'won' }), rung(3, { stake: 500, result: 'won', ladder: { ...L, taken: true, added } })];
    expect(chainSummary(three).profit).toBe(1000 - 150);
    expect(joinedAdds(three)).toEqual([{ add: added[0], at: 1 }]);
    expect(ladderOf(three).added).toEqual(added);
    const without = three.filter((b) => b.id !== 'r2');
    expect(chainSummary(without).profit).toBe(1000 - 150);
    expect(detachPlan(three, three[1]!)[0]!.patch.ladder).toBeNull();
    // the first one out: the next is the start, and its whole stake is what was put in
    expect(chainSummary(three.slice(1)).profit).toBe(1000 - 250);
  });
  it('counts toward the goal as money in it, and in what the ladders hold', () => {
    const goal = { ...L, goalAmount: 500 };
    const bets = withLadderWins([rung(1, { result: 'won', ladder: goal })], [seed({ into: 'lad' })]);
    expect(goalBars(bets)).toMatchObject([{ value: 250, percent: 50 }]);
    expect(goalBars(withLadderWins([rung(1, { ladder: goal })], [seed({ into: 'lad' })]))).toMatchObject([{ value: 100, next: 0.5 }]);
    for (const b of [bets, withLadderWins([rung(1)], [seed({ into: 'lad' })])]) expect(inLadders(b, [seed({ into: 'lad' })], 'real')).toEqual({ ladders: 1, amounts: [{ money: 'real', amount: b === bets ? 250 : 150 }] });
  });
  it('is out of the bankroll once: while it waits, and on the rung', () => {
    const entry: MoneyEntry = { id: 'e', money: 'real', direction: 'in', amount: 1000, book: 'Bet365', date: '2026-11-01', note: '', expiry: null, createdAt: 'x', updatedAt: 'x' };
    const s = seed({ into: 'lad' });
    const total = (bets: Bet[]) => bankroll([entry], bets, '2026-12-20', [], waiting([s], bets)).real.total;
    expect(total([rung(1)])).toBe(1000 - 150);
    expect(total(withLadderWins(two(), [s]))).toBe(1000 - 150);
    expect(total(two({ result: 'lost' }))).toBe(1000 - 150);
  });
  it('only goes on a ladder of its own money', () => {
    expect(takesMoney([rung(1)])).toBe('real');
    expect(takesMoney([rung(1, { money: 'hypothetical', result: 'won' })])).toBe('hypothetical');
    for (const over of [{ result: 'lost' as const }, { ladder: null }, { result: 'won' as const, ladder: { ...L, taken: true } }]) expect(takesMoney([rung(1, over)])).toBeNull();
    // bonus: its winnings go on as real money, so only while the bonus itself rides on
    expect(takesMoney([rung(1, { money: 'bonus' })])).toBeNull();
    expect(takesMoney([rung(1, { money: 'bonus', result: 'won' })])).toBeNull();
    expect(takesMoney([rung(1, { money: 'bonus', result: 'void' })])).toBe('bonus');
    const h = seed({ into: 'lad', money: 'hypothetical' });
    expect(chainSummary(withLadderWins([rung(1)], [h])).waits).toBe(0);
    expect(startingSeeds([h], [rung(1)])).toEqual([h]);
  });
});

describe('where else it shows', () => {
  it('hypothetical money follows the unit size there and back', () => {
    const b = rung(2, { money: 'hypothetical', unitSize: 100, stake: 250, ladder: { ...L, added: [piece({ amount: 100 / 3 })] } });
    const shown = atCurrentUnit(b, 150);
    expect(shown.ladder!.added![0]!.amount).toBeCloseTo(50);
    expect(toStoredPatch({ ladder: shown.ladder }, b, 150).ladder!.added![0]!.amount).toBeCloseTo(100 / 3, 9);
    const units = asUnitBets(two({ result: 'lost' }).map((x) => ({ ...x, unitSize: 50 })))!;
    expect(chainSummary(units.bets).profit / units.per).toBe(-3);
  });
  it('on the whiteboard: the rung says it, and the line what is next', () => {
    const texts = (s: string) => s.replace(/\s/g, ' ');
    const card = oneLadder('lad', { bets: two() })!.ladder;
    expect(card.rows.filter((r) => r.kind === 'rung').map((r) => texts(r.note))).toEqual(['', '+ R$ 50,00 added']);
    expect(texts(card.stake)).toBe('R$ 150,00');
    const open = listLadders({ bets: [rung(1, { result: 'won' })], ladderSeeds: [seed({ into: 'lad' })] }).ladders;
    expect(open.map((x) => [x.id, texts(x.line)])).toEqual([['lad', 'next rung: R$ 250,00']]);
    expect(texts(rowCard({ kind: 'rollover', rolloverId: 'lad', bets: two() }, {}).stake)).toBe('R$ 150,00');
  });
  it('in the Sim, the placed rungs come to the same amounts', () => {
    const plan = planFromLadder(two(), DEFAULT_PLAN);
    expect(plan.start * plan.locked[0]!.odds).toBe(250);
  });
  it('is read back from a file; a broken piece is left out', () => {
    expect(readAdded([piece(), { ...piece(), amount: 0 }, { ...piece(), id: '' }, null])).toEqual([piece()]);
    expect(readAdded('x')).toEqual([]);
    expect(allAdds(two())).toEqual([piece()]);
    const s = seed({ into: 'lad', amount: 80, added: [piece({ id: 'p' })] });
    const file = parseImport(JSON.parse(JSON.stringify(buildExport(withLadderWins(two(), []), 'x', undefined, [], [], [], [], [], [], {}, [], [s]))));
    expect(file).toMatchObject({ ok: true, ladderSeeds: [s] });
    expect(file.ok && file.bets.find((b) => b.input.stake === 250)!.input.ladder).toEqual({ ...L, added: [piece()] });
    // pieces worth more than the whole cannot be read
    expect(readSeed({ ...s, amount: 50 })).toBeNull();
  });
});
