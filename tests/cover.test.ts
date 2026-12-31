// BT-344: a cash-out below its stake covered from a banked win.
import { describe, expect, it } from 'vitest';
import { dutchBankPlan } from '@/lib/autoBank';
import { bankroll, type MoneyEntry } from '@/lib/bankroll';
import { betResultLabel } from '@/lib/cashout';
import { canUncover, coverJSON, coverOffers, coveredText, gaveText, readCover, withOffer } from '@/lib/cover';
import { countBets } from '@/lib/dutch';
import { unmarked, withLadderWins } from '@/lib/ladderMoney';
import { profit } from '@/lib/money';
import { bankedItems, chainSummary, collapseRollovers } from '@/lib/rollover';
import { splitRefusal } from '@/lib/splitShot';
import { mirrorPatch } from '@/lib/twice';
import { atCurrentUnit, NO_UNITS, toStoredPatch } from '@/lib/units';
import { validateBet } from '@/lib/validate';
import type { Bet } from '@/lib/types';
import { bet } from './helpers';

const NO = { ...NO_UNITS, real: 100 };
const out = (over: Partial<Bet> = {}) => bet({ id: 'out', betText: 'Maxey 2 4q pts', stake: 100, odds: 1.7, unitSize: 100, result: 'cash-out', cashout: 90, gameDate: '2026-12-30', placedDate: '2026-12-30', ...over });
const win = (over: Partial<Bet> = {}) => bet({ id: 'win', betText: 'Jokic 5 ast', stake: 100, odds: 1.5, unitSize: 100, result: 'won', rolloverId: 'ro-1', banked: true, gameDate: '2026-12-29', placedDate: '2026-12-29', ...over });
const name = (b: Bet) => b.betText;
const net = (bets: Bet[]) => Math.round(collapseRollovers(bets).reduce((t, b) => t + (b.result === 'pending' ? 0 : profit(b)), 0) * 100) / 100;
/** The bets with the first banked win offered taken. */
const covered = (bets: Bet[]) => {
  const marked = withLadderWins(bets);
  const o = coverOffers(marked[0]!, marked, NO)[0]!;
  return withLadderWins([{ ...bets[0]!, cover: withOffer(bets[0]!, o) }, ...bets.slice(1)]);
};

describe('the transfer', () => {
  it('the cash-out is even, the banked win is at 1.40, and both say it', () => {
    const [a, w] = covered([out(), win()]);
    expect(profit(a!)).toBe(0);
    expect(betResultLabel(a!)).toBe('Even · covered 0,1u');
    const s = chainSummary([w!]);
    expect(s).toMatchObject({ outcome: 'open', banked: 140 });
    expect(s.odds).toBeCloseTo(1.4);
    expect(s.needs).toBe(1.29);
    expect(bankedItems([a!, w!])[0]).toMatchObject({ amount: 140, needs: 1.29 });
    expect(coveredText(a!, [a!, w!], name)).toBe('Covered 0,1u from Jokic 5 ast');
    expect(gaveText(w!, [a!, w!], name)).toBe('1.50 → 1.40 · covered Maxey 2 4q pts cash-out');
  });

  it('the day no longer shows the loss, and the money is the same once the win is closed', () => {
    const plain = [out(), win()];
    expect(net(withLadderWins(plain))).toBe(-10);
    expect(net(covered(plain))).toBe(0);
    const closed = [out(), win({ banked: false })];
    const cover = [{ bet: 'win', amount: 10 }];
    expect(net(withLadderWins(closed))).toBe(40);
    expect(net(withLadderWins([out({ cover }), closed[1]!]))).toBe(40);
  });

  it('counts as even, not as a loss or a cash-out', () => {
    expect(countBets(covered([out(), win()]))).toMatchObject({ wins: 0, losses: 0, pending: 1, other: { even: 1 } });
  });

  it('one field undoes both sides; a win that is gone or lost gives nothing', () => {
    const cover = [{ bet: 'win', amount: 10 }];
    expect(withLadderWins([out({ cover: null }), win()]).every((b) => !b.covered && !b.gave)).toBe(true);
    expect(profit(withLadderWins([out({ cover })])[0]!)).toBe(-10);
    expect(profit(withLadderWins([out({ cover }), win({ result: 'lost', banked: false })])[0]!)).toBe(-10);
    const raw = [out({ cover }), win()];
    const marked = withLadderWins(raw);
    expect(unmarked(marked)).toEqual(raw);
    expect(canUncover(marked[0]!, marked)).toBe(true);
  });

  it('goes on with the next bet at the smaller figure', () => {
    const next = win({ id: 'next', stake: 140, odds: 1.5, banked: false, createdAt: '2026-12-31T10:00:00.000Z' });
    const bets = withLadderWins([out({ cover: [{ bet: 'win', amount: 10 }] }), win({ banked: false, createdAt: '2026-12-29T10:00:00.000Z' }), next]);
    expect(chainSummary(bets.slice(1))).toMatchObject({ outcome: 'won', profit: 110 });
    expect(chainSummary(bets.slice(1)).odds).toBeCloseTo(2.1);
    expect(canUncover(bets[0]!, bets)).toBe(false);
  });
});

describe('what is offered', () => {
  const offers = (a: Bet, ...wins: Bet[]) => coverOffers(a, [a, ...wins], NO).map((o) => [o.bet.id, o.takes, o.after]);
  it('never under 1u: only the part that leaves it there, or not at all', () => {
    expect(offers(out(), win())).toEqual([['win', 10, 140]]);
    expect(offers(out({ cashout: 30 }), win())).toEqual([['win', 50, 100]]);
    expect(offers(out(), win({ stake: 50 }))).toEqual([]);
  });
  it('nor under the stake its shot started from', () => {
    expect(offers(out({ cashout: 10 }), win({ stake: 200, odds: 1.2 }))).toEqual([['win', 40, 200]]);
  });
  it('nothing for a bet that is not short, in a dutch or a rollover, or on a bonus; no other money', () => {
    for (const a of [out({ cashout: 100 }), out({ cashout: 115 }), out({ result: 'lost', cashout: null }), out({ dutchId: 'd' }), out({ rolloverId: 'ro-9' }), out({ money: 'bonus' })]) expect(offers(a, win())).toEqual([]);
    expect(offers(out(), win({ money: 'hypothetical' }))).toEqual([]);
    expect(offers(out(), win({ banked: false }))).toEqual([]);
  });
  it('the rest can come from another one', () => {
    const wins = [win(), win({ id: 'two', rolloverId: 'ro-2', gameDate: '2026-12-28' })];
    const a = out({ cashout: 30, cover: [{ bet: 'win', amount: 50 }] });
    const marked = withLadderWins([a, ...wins]);
    expect(betResultLabel(marked[0]!)).toBe('Even-ish cash-out · covered 0,5u');
    const o = coverOffers(marked[0]!, marked, NO);
    expect(o.map((x) => [x.bet.id, x.takes])).toEqual([['two', 20]]);
    const both = withLadderWins([{ ...a, cover: withOffer(a, o[0]!) }, ...wins]);
    expect(profit(both[0]!)).toBe(0);
    expect(both.slice(1).map((b) => b.gave?.amount)).toEqual([50, 20]);
  });
});

describe('the bankroll follows what each book paid', () => {
  const entry = (book: string): MoneyEntry => ({ id: book, date: '2026-12-01', money: 'real', book, direction: 'in', amount: 1000, expiry: null, note: '', createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '' }) as unknown as MoneyEntry;
  const at = (bets: Bet[]) => bankroll([entry('A'), entry('B')], bets, '2026-12-31').real.books.map((b) => b.balance);
  const cover = [{ bet: 'win', amount: 10 }];
  it('closed: exactly as without the cover', () => {
    const bets = [out({ book: 'A' }), win({ book: 'B', banked: false })];
    expect(at(bets)).toEqual([990, 1050]);
    expect(at([{ ...bets[0]!, cover }, bets[1]!])).toEqual([990, 1050]);
  });
  it('rolled on at 140: the 10 left behind is at the win’s book', () => {
    const next = win({ id: 'next', book: 'B', stake: 140, odds: 1.5, banked: false, createdAt: '2026-12-31T10:00:00.000Z' });
    expect(at([out({ book: 'A', cover }), win({ book: 'B', banked: false, createdAt: '2026-12-29T10:00:00.000Z' }), next])).toEqual([990, 1120]);
  });
});

describe('around it', () => {
  it('reads and writes', () => {
    expect(readCover('[{"bet":"a","amount":10},{"bet":"a","amount":5},{"bet":"b","amount":-1},{"x":1}]')).toEqual([{ bet: 'a', amount: 15 }]);
    expect(readCover('no')).toEqual([]);
    expect(coverJSON([])).toBeNull();
    const v = validateBet({ ...out(), cover: [{ bet: 'win', amount: 10 }] });
    expect(v.ok && v.value.cover).toEqual([{ bet: 'win', amount: 10 }]);
  });
  it('a hypothetical one keeps its units when 1u changes', () => {
    const a = out({ money: 'hypothetical', cover: [{ bet: 'win', amount: 10 }] });
    const shown = [a, win({ money: 'hypothetical' })].map((b) => atCurrentUnit(b, 200));
    const marked = withLadderWins(shown);
    expect(betResultLabel(marked[0]!)).toBe('Even · covered 0,1u');
    expect(chainSummary([marked[1]!]).banked).toBe(280);
    expect(toStoredPatch({ cover: shown[0]!.cover }, a, 200).cover).toEqual([{ bet: 'win', amount: 10 }]);
  });
  it('is never put on the twin too, and its win is not split', () => {
    expect(mirrorPatch(out(), out({ id: 'z' }), { cover: [{ bet: 'win', amount: 10 }] })).toBeNull();
    expect(splitRefusal('ro-1', [out({ cover: [{ bet: 'win', amount: 10 }] }), win()])).toContain('covered a cash-out');
    expect(splitRefusal('ro-1', [out(), win()])).toBeNull();
  });
  it('a ticked dutch cashed out above its whole stake banks that split', () => {
    const s = (over: Partial<Bet>) => bet({ dutchId: 'd', bankOnWin: true, stake: 50, odds: 3, ...over });
    expect(dutchBankPlan([s({ id: 'a', result: 'cash-out', cashout: 115 }), s({ id: 'b', result: 'lost' })], () => 0)).toMatchObject([{ id: 'a', patch: { banked: true } }]);
    expect(dutchBankPlan([s({ id: 'a', result: 'cash-out', cashout: 95 }), s({ id: 'b', result: 'lost' })], () => 0)).toEqual([]);
  });
});
