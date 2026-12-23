// BT-173: what banking did: each banked win by the odds it was banked at, and the same bets with the line elsewhere.
import { describe, expect, it } from 'vitest';
import { bankingReport, BANK_RANGES } from '@/lib/banking';
import { summarize } from '@/lib/stats';
import type { Bet } from '@/lib/types';
import { bet, leg } from './helpers';

let n = 0;
const at = () => `2026-11-20T10:00:${String(++n).padStart(3, '0')}Z`;
const sport = (s: string) => ({ legs: [leg({ sport: s })] });
/** 100 won at `odds`, banked; `next`: its next bet's odds and result (none: still waiting). */
const shot = (odds: number, next?: [number, Bet['result']], over: Partial<Bet> = {}): Bet[] => {
  const rolloverId = `ro-${++n}`;
  return [
    bet({ rolloverId, stake: 100, odds, result: 'won', banked: !next, createdAt: at(), ...over }),
    ...(next ? [bet({ rolloverId, stake: Math.round(odds * 10000) / 100, odds: next[0], result: next[1], createdAt: at(), ...over })] : []),
  ];
};
const row = (bets: Bet[], label: string) => bankingReport(bets)[0]!.rows.find((r) => r.label.startsWith(label))!;

const every = [
  ...shot(1.2, [1.5, 'won']), // +80, kept +20
  ...shot(1.4, [1.3, 'lost']), // -100, kept +40
  ...shot(1.55, [1.2, 'won']), // +86, kept +55
  ...shot(1.65, [1.2, 'lost']), // -100, kept +65
  ...shot(1.7, [1.1, 'won']), // +87, kept +70
  ...shot(1.79, [1.1, 'lost']), // -100, kept +79
];

describe('one row per range', () => {
  it('the ranges, Mini and Semi named; past them only when something was banked there', () => {
    expect(BANK_RANGES.map((r) => r.label)).toEqual(['Under 1.10', '1.10–1.32 (Mini)', '1.33–1.50 (Semi)', '1.51–1.59', '1.60–1.69', '1.70–1.79', '1.80+']);
    expect(bankingReport(every)[0]!.rows.map((r) => r.label)).toEqual(['1.10–1.32 (Mini)', '1.33–1.50 (Semi)', '1.51–1.59', '1.60–1.69', '1.70–1.79']);
    expect(row([...every, ...shot(1.9, [1.1, 'won'])], '1.80+').banked).toBe(1);
  });
  it('won and lost, the net as it was, and had each been kept', () => {
    expect(row(every, '1.10')).toMatchObject({ banked: 1, won: 1, lost: 0, conversion: 1, net: 80, kept: 20, diff: 60 });
    expect(row(every, '1.33')).toMatchObject({ banked: 1, won: 0, lost: 1, conversion: 0, net: -100, kept: 40, diff: -140 });
    expect(row(every, '1.51')).toMatchObject({ net: 86, kept: 55, diff: 31 });
    expect(row(every, '1.60')).toMatchObject({ net: -100, kept: 65 });
    expect(row(every, '1.70')).toMatchObject({ banked: 2, won: 1, lost: 1, conversion: 0.5, net: -13, kept: 149, diff: -162 });
    const { total } = bankingReport(every)[0]!;
    expect(total).toMatchObject({ banked: 6, won: 3, lost: 3, net: -47, kept: 329 });
    // the page's own net of the same bets
    expect(total.net).toBe(summarize(every).netProfit);
  });
  it('waiting ones and ones still playing are apart, in no figure', () => {
    const b = bankingReport([...every, ...shot(1.2), ...shot(1.6), ...shot(1.2, [1.5, 'pending'])])[0]!;
    expect([b.waiting, b.playing]).toEqual([2, 1]);
    expect(b.total).toEqual(bankingReport(every)[0]!.total);
  });
  it('a ladder, a plain win and a bet that is not in a rollover are no banked wins', () => {
    const ladder = shot(1.5, [1.5, 'won'], { ladder: { goalRungs: null, goalAmount: null, taken: true } });
    expect(bankingReport([...ladder, bet({ result: 'won', odds: 1.5 })])).toEqual([]);
  });
  it('a win banked from a dutch: the whole dutch, its lost split in the money', () => {
    const lost = bet({ dutchId: 'd', stake: 100, odds: 3, result: 'lost' });
    const [first, next] = shot(3.2, [1.2, 'won']);
    const bets = [lost, { ...first!, dutchId: 'd' }, next!];
    // 200 in, 320 back (1.60), then 384
    expect(row(bets, '1.60')).toMatchObject({ banked: 1, won: 1, net: 184, kept: 120 });
    expect(bankingReport(bets)[0]!.total.net).toBe(summarize(bets).netProfit);
  });
});

describe('where the line sits', () => {
  const lines = (bets: Bet[]) => bankingReport(bets)[0]!.lines;
  it('1.70 keeps the wins from there up; 1.80 is as it was', () => {
    expect(lines(every).slice(0, 2)).toEqual([
      { line: 1.7, now: false, net: 80 - 100 + 86 - 100 + 149 },
      { line: 1.8, now: true, net: -47 },
    ]);
  });
  it('2.00 never invents a figure: the wins that were not rolled are counted instead', () => {
    const plain = [
      bet({ odds: 1.8, result: 'won' }),
      bet({ odds: 1.99, result: 'won' }),
      bet({ odds: 1.9, result: 'lost' }),
      // not in it: other odds, pending, bonus money, a ladder
      bet({ odds: 2, result: 'won' }),
      bet({ odds: 1.79, result: 'won' }),
      bet({ odds: 1.9 }),
      bet({ odds: 1.9, result: 'won', money: 'bonus' }),
      ...shot(1.9, undefined, { ladder: { goalRungs: null, goalAmount: null, taken: false } }),
      // a dutch at 1.80–1.99 is one win
      bet({ dutchId: 'x', odds: 3.8, stake: 50, result: 'won' }),
      bet({ dutchId: 'x', odds: 3.8, stake: 50, result: 'lost' }),
    ];
    const two = lines([...every, ...plain])[2]!;
    expect(two.net).toBeNull();
    expect(two.notRolled).toEqual({ wins: 3, losses: 1, winRate: 0.75, from: 1.8, to: 1.99 });
  });
  it('2.00 with no such win: nothing is unknown, the net stands', () => {
    expect(lines([...every, bet({ odds: 1.9, result: 'lost' })])[2]).toEqual({ line: 2, now: false, net: -47 });
  });
});

describe('by sport', () => {
  it('everything first, then each sport, most banked first; one sport alone is one block', () => {
    const bets = [...shot(1.2, [1.5, 'won'], sport('Tennis')), ...shot(1.4, [1.3, 'lost'], sport('Basketball')), ...shot(1.4, [1.5, 'won'], sport('Basketball')), bet({ odds: 1.9, result: 'won', ...sport('Tennis') })];
    const r = bankingReport(bets);
    expect(r.map((b) => [b.label, b.total.banked, b.lines[2]!.net === null])).toEqual([['All sports', 3, true], ['Basketball', 2, false], ['Tennis', 1, true]]);
    expect(bankingReport(bets.slice(0, 2)).map((b) => b.label)).toEqual(['Tennis']);
  });
});
