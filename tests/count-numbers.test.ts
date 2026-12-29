// BT-284: "Number them": the numbers of a record end on the record's own count.
import { describe, expect, it } from 'vitest';
import { countNumbers, numbersByRow } from '@/lib/countNumbers';
import { countBets, countedAs } from '@/lib/dutch';
import { rowKeys, tabDays } from '@/lib/view';
import { countBehind } from '@/lib/who';
import type { Bet, Ladder } from '@/lib/types';
import { bet, dutchBets } from './helpers';

const L: Ladder = { goalRungs: null, goalAmount: null, taken: false };
const on = (d: string, over: Partial<Bet>) => bet({ gameDate: d, placedDate: d, createdAt: `${d}T12:00:00.000Z`, ...over });
const none = { from: '', to: '' };

const from = { ...L, from: ['w1'] };
const mix: Bet[] = [
  on('2026-11-06', { id: 'lost-late', result: 'lost' }),
  // a lost ladder started on a won bet: that bet is a win of its own day, the ladder is nothing
  on('2026-11-05', { id: 'w2', rolloverId: 'lad', ladder: from, result: 'lost', stake: 200 }),
  on('2026-11-04', { id: 'solo-late', result: 'won' }),
  // a dutch whose split started a shot: one bet, on its shot's day
  ...dutchBets('d-shot', [
    { result: 'won', odds: 3, rolloverId: 's', gameDate: '2026-11-01', placedDate: '2026-11-01', createdAt: '2026-11-01T10:00:00.000Z' },
    { result: 'lost', odds: 3, gameDate: '2026-11-01', placedDate: '2026-11-01', createdAt: '2026-11-01T10:00:01.000Z' },
  ]),
  on('2026-11-03', { id: 's2', rolloverId: 's', stake: 300, odds: 2, result: 'won' }),
  on('2026-11-02', { id: 'w1', rolloverId: 'lad', ladder: from, result: 'won' }),
  ...dutchBets('d-lost', [0, 1].map(() => ({ result: 'lost' as const, gameDate: '2026-11-02', placedDate: '2026-11-02' }))),
  on('2026-11-01', { id: 'void', result: 'void' }),
  on('2026-10-30', { id: 'solo-early', result: 'won' }),
  on('2026-10-30', { id: 'open' }),
];

describe('countNumbers', () => {
  it('numbers solos, a dutch and a ladder’s first rung oldest first, ending on the record’s number', () => {
    const c = countBets(mix);
    const won = countNumbers(mix, 'won');
    expect(won).toEqual([
      { n: 1, key: 'bet:solo-early', row: 'bet:solo-early', rung: false },
      { n: 2, key: 'bet:w1', row: 'rollover:lad', rung: true },
      { n: 3, key: 'dutch:d-shot', row: 'dutch:d-shot', rung: false },
      { n: 4, key: 'bet:solo-late', row: 'bet:solo-late', rung: false },
    ]);
    expect(won.at(-1)!.n).toBe(c.wins);
    const lost = countNumbers(mix, 'lost');
    expect(lost.map((x) => x.row)).toEqual(['dutch:d-lost', 'bet:lost-late']);
    expect(lost.at(-1)!.n).toBe(c.losses);
  });

  it('is the same once the page is filtered to them, and every number has a row in the table', () => {
    for (const kind of ['won', 'lost'] as const) {
      const shown = countedAs(mix, kind);
      expect(countNumbers(shown, kind)).toEqual(countNumbers(mix, kind));
      const keys = rowKeys(tabDays(shown, 'all', '2026-11-07'));
      for (const x of countNumbers(shown, kind)) expect(keys).toContain(x.row);
    }
  });

  it('runs down the table with no gap, a shot under its dutch having none', () => {
    const plain = mix.filter((b) => b.rolloverId !== 'lad');
    const at = numbersByRow(countedAs(plain, 'won'), 'real', 'won');
    expect(rowKeys(tabDays(countedAs(plain, 'won'), 'all', '2026-11-07')).map((k) => at.get(k)?.[0]?.n)).toEqual([3, 2, undefined, 1]);
  });

  it('goes by the record’s dates: a first rung of another period has no number', () => {
    const range = { from: '2026-11-03', to: '2026-11-30' };
    const inIt = mix.filter((b) => b.gameDate >= range.from || b.rolloverId === 'lad');
    expect(countNumbers(inIt, 'won', range).map((x) => x.key)).not.toContain('bet:w1');
    expect(countNumbers(inIt, 'won', range)).toHaveLength(countBets(inIt, range).wins);
  });

  it('counts each kind of money on its own', () => {
    const at = numbersByRow([on('2026-11-01', { id: 'r', result: 'won' }), on('2026-11-02', { id: 'h', result: 'won', money: 'hypothetical' })], 'both', 'won');
    expect([at.get('bet:r')![0]!.n, at.get('bet:h')![0]!.n]).toEqual([1, 1]);
  });
});

it('Analytics lists the same bets, the newest with the record’s number, their won–lost being the record’s', () => {
  const c = countBets(mix);
  const won = countBehind(mix, 'won', none, new Map());
  expect(won.title).toBe(`Won · ${c.wins} bets`);
  expect(won.lines.map((l) => [l.n, l.key])).toEqual([[4, 'bet:solo-late'], [3, 'dutch:d-shot'], [2, 'bet:w1'], [1, 'bet:solo-early']]);
  expect(won.lines.every((l) => l.net.length === 1)).toBe(true);
  expect([won.all.wins, won.all.losses]).toEqual([c.wins, 0]);
  const lost = countBehind(mix, 'lost', none, new Map());
  expect([lost.lines[0]!.n, lost.all.losses]).toEqual([c.losses, c.losses]);
});
