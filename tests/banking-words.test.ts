// BT-206: the Banked wins tab explains itself: the verdict, what the next bets needed, each rollover, the 1u comparison.
import { describe, expect, it } from 'vitest';
import { bankingReport, bankVerdict, lineText } from '@/lib/banking';
import { netBoxes } from '@/lib/headline';
import type { Bet } from '@/lib/types';
import { asUnitBets } from '@/lib/units';
import { bet, dutchBets } from './helpers';

let n = 0;
const at = () => `2026-11-20T10:00:${String(++n).padStart(3, '0')}Z`;
/** 100 won at `odds` and rolled whole, bet after bet. */
const shot = (odds: number, next: [number, Bet['result']][], over: Partial<Bet> = {}): Bet[] => {
  const rolloverId = `ro-${++n}`;
  let stake = 100;
  return ([[odds, 'won'], ...next] as [number, Bet['result']][]).map(([o, result], i) => {
    const b = bet({ rolloverId, stake, odds: o, result, banked: !next.length && i === 0, createdAt: at(), ...over });
    stake = Math.round(stake * o * 100) / 100;
    return b;
  });
};
const all = (bets: Bet[], unit: number | null = 10) => bankingReport(bets, () => unit)[0]!;
const row = (bets: Bet[], label: string, unit: number | null = 10) => all(bets, unit).rows.find((r) => r.label.startsWith(label))!;
const say = (x: number, signed = false) => `${x < 0 ? '-' : signed && x > 0 ? '+' : ''}${Math.abs(x)}`;
const verdict = (bets: Bet[]) => bankVerdict(all(bets), say);

describe('the verdict', () => {
  it('cost, and the range almost all of it came from', () => {
    // 1.55 lost: -155; 1.2 lost: -120 and won: +100
    expect(verdict([...shot(1.55, [[1.2, 'lost']]), ...shot(1.2, [[1.2, 'lost']]), ...shot(1.2, [[1.84, 'won']])])).toBe('Rolling cost you 174.2 compared with stopping. Almost all of it came from wins at 1.51–1.59.');
  });
  it('paid', () => {
    expect(verdict([...shot(1.2, [[2, 'won']]), ...shot(1.4, [[1.5, 'won']])])).toBe('Rolling paid you 190 compared with stopping. Most of it came from wins at 1.10–1.32.');
  });
  it('no second sentence when no range stands out', () => {
    expect(verdict([...shot(1.2, [[1.5, 'lost']]), ...shot(1.4, [[1.5, 'lost']]), ...shot(1.55, [[1.5, 'lost']])])).toBe('Rolling cost you 415 compared with stopping.');
  });
  it('a range that cost more than the whole is said with its own figure', () => {
    expect(verdict([...shot(1.55, [[1.2, 'lost']]), ...shot(1.2, [[1.5, 'won']])])).toBe('Rolling cost you 95 compared with stopping. The wins at 1.51–1.59 alone cost 155; the others paid some of it back.');
  });
  it('one range only, nothing over yet, and no difference', () => {
    expect(verdict(shot(1.4, [[1.5, 'lost']]))).toBe('Rolling cost you 140 compared with stopping. All of it came from wins at 1.33–1.50.');
    expect(verdict(shot(1.4, []))).toBeNull();
    expect(verdict(shot(1.4, [[1.5, 'void']]))).toBe('Rolling made the same as stopping would have.');
  });
});

describe('what the next bets needed', () => {
  it('the odds rolled onto, a second next bet multiplied in, and 1 / those odds, averaged', () => {
    const r = row([...shot(1.2, [[1.5, 'won']]), ...shot(1.2, [[1.25, 'won'], [1.6, 'lost']])], '1.10');
    expect(r).toMatchObject({ banked: 2, conversion: 0.5 });
    expect(r.nextOdds).toBeCloseTo((1.5 + 2) / 2);
    expect(r.needed).toBeCloseTo((1 / 1.5 + 1 / 2) / 2);
  });
  it('a next bet that was a dutch counts at its combined odds; a void one asked for nothing', () => {
    const [first] = shot(1.2, []);
    const next = dutchBets('leg', [{ stake: 60, odds: 3, result: 'won' }, { stake: 60, odds: 3, result: 'lost' }]).map((b) => ({ ...b, rolloverId: first!.rolloverId, createdAt: at() }));
    const r = row([{ ...first!, banked: false }, ...next], '1.10');
    expect(r.nextOdds).toBeCloseTo(1.5);
    expect(r.shots[0]!.next).toMatchObject([{ result: 'won' }]);
    // 20 kept, and 1 unit of 10 on it at 1.50
    expect(r.flat).toBe(25);
    expect(row(shot(1.4, [[1.5, 'void']]), '1.33')).toMatchObject({ nextOdds: null, needed: null });
  });
});

describe('stopped, and the next bet made with 1 unit', () => {
  it('the first win kept plus the real next bets, 1 unit on each', () => {
    // +20 kept, +5 on the won one; +40 kept, +2.5 then -10
    const r = all([...shot(1.2, [[1.5, 'won']]), ...shot(1.4, [[1.25, 'won'], [1.6, 'lost']])]).total;
    expect(r).toMatchObject({ net: 80 - 100, kept: 60, flat: 57.5, flatDiff: 77.5 });
  });
  it('a void next bet gives nothing, a cash-out what it really paid for each unit', () => {
    expect(row(shot(1.4, [[1.5, 'void']]), '1.33').flat).toBe(40);
    const [a, b] = shot(1.2, [[2, 'cash-out']]);
    expect(row([a!, { ...b!, cashout: 90 }], '1.10').flat).toBe(20 - 2.5);
  });
  it('with no unit size it is not known, never a guess', () => {
    expect(row(shot(1.2, [[1.5, 'won']]), '1.10', null)).toMatchObject({ net: 80, flat: null, flatDiff: null });
  });
  it('in units the unit is each bet’s own', () => {
    const bets = [...shot(1.2, [[1.5, 'won']], { unitSize: 100 }), ...shot(1.2, [[1.5, 'won']], { unitSize: 50 })];
    const u = asUnitBets(bets)!;
    const t = bankingReport(u.bets, () => u.per)[0]!.total;
    // 0.2u and 0.4u kept, +0.5u on each next bet
    expect(t.flat! / u.per).toBeCloseTo(1.6);
  });
});

it("a row's rollovers: lost ones first, their own figures adding up to the row's", () => {
  const r = row([...shot(1.2, [[1.5, 'won']]), ...shot(1.25, [[1.5, 'lost']]), ...shot(1.3, [[1.1, 'won']])], '1.10');
  expect(r.shots.map((s) => [s.state, s.odds, s.next[0]!.odds])).toEqual([['lost', 1.25, 1.5], ['won', 1.3, 1.1], ['won', 1.2, 1.5]]);
  for (const k of ['net', 'kept', 'diff', 'flat', 'flatDiff'] as const) expect(r.shots.reduce((t, s) => t + s[k]!, 0)).toBeCloseTo(r[k]!);
});

it('a win from a dutch split: its first bet is the whole dutch', () => {
  const [first, next] = shot(3.2, [[1.2, 'won']]);
  const lost = bet({ dutchId: 'd', stake: 100, odds: 3, result: 'lost' });
  expect(row([lost, { ...first!, dutchId: 'd' }, next!], '1.60').shots[0]!.first).toHaveLength(2);
});

describe('the line somewhere else, in words', () => {
  const lines = (bets: Bet[]) => {
    const b = all(bets);
    return b.lines.map((l) => lineText(l, b.total.net, say));
  };
  const rolled = shot(1.75, [[1.2, 'lost']]);
  it('more, now, and the same', () => {
    expect(lines(rolled)).toEqual([{ text: 'Line at 1.70: you would have +75 (175 more)' }, { text: 'Line at 1.80 (now): -100' }, { text: 'Line at 2.00: you would have -100 (the same)' }]);
    expect(lines(shot(1.75, [[1.2, 'won']]))[0]!.text).toBe('Line at 1.70: you would have +75 (35 less)');
  });
  it("can't tell, with the record of those odds", () => {
    const plain = [bet({ odds: 1.9, result: 'won' }), bet({ odds: 1.85, result: 'won' }), bet({ odds: 1.9, result: 'lost' })];
    expect(lines([...rolled, ...plain])[2]).toEqual({ text: "Line at 2.00: can't tell. You never rolled your 2 wins at 1.80–1.99.", record: 'Bets at those odds won 66.7% (2W/1L).' });
    expect(lines([...rolled, plain[0]!])[2]!.text).toContain('your 1 win at');
  });
});

it('the waiting money: per kind of money, the figure of the Net header, in no other figure', () => {
  const over = shot(1.2, [[1.5, 'won']]);
  // one from a dutch the win did not cover: still money banked
  const split = [bet({ dutchId: 'w', stake: 100, odds: 3, result: 'lost' }), ...shot(1.5, [], { dutchId: 'w' })];
  const real = [...over, ...shot(1.4, []), ...shot(1.6, []), ...split];
  const b = all([...real, ...shot(1.3, [], { money: 'hypothetical' })]);
  expect(b.waiting).toBe(4);
  expect(b.waitingMade).toEqual([{ money: 'real', made: 150 }, { money: 'hypothetical', made: 30 }]);
  expect(netBoxes(real, false).banked!.value).toBe(150);
  expect(b.total).toMatchObject({ banked: 1, net: 80 });
});
