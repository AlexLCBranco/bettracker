// BT-149: the two halves of a split shot are drawn as one row while they are the same.
import { describe, expect, it } from 'vitest';
import { groupRows, rowKey } from '@/lib/dutch';
import { halvesLine } from '@/lib/shotRow';
import { halfTexts, planJoin, planSplit, type SwapPlan } from '@/lib/splitShot';
import { dayGroups, mergeHalves } from '@/lib/table';
import type { Bet } from '@/lib/types';
import { bet, dutchBets } from './helpers';

const run = (all: Bet[], p: SwapPlan): Bet[] => {
  if (!p.ok) throw new Error(p.error);
  const out = new Set([...p.put.map((b) => b.id), ...p.gone]);
  return [...all.filter((b) => !out.has(b.id)), ...p.put];
};
const drawn = (all: Bet[], notes = {}) => dayGroups(groupRows(all)).flatMap((d) => mergeHalves(d.rows, all, notes));
const shape = (all: Bet[], notes = {}) => drawn(all, notes).map((x) => `${x.row.kind}${x.twin ? ' x2' : ''}`);
const shot0 = [bet({ money: 'hypothetical', unitSize: 1000, stake: 2000, odds: 1.7, result: 'won', rolloverId: 'r', banked: true })];
const split = () => run(shot0, planSplit('r', shot0));

const second = (all: Bet[]) => all.find((b) => b.splitFrom!.n === 2)!;
const plain = (s: string) => s.replace(/\u00a0/g, ' ');

describe('BT-149: two halves in one row', () => {
  it('the same: one row for both, the first half in front, counted as two still', () => {
    const now = split();
    const [one, ...rest] = drawn(now);
    expect(rest).toEqual([]);
    expect(rowKey(one!.row)).toBe('rollover:r');
    expect(rowKey(one!.twin!)).toBe(`rollover:${second(now).rolloverId}`);
    expect(dayGroups(groupRows(now))[0]!.count).toBe(2);
    const [a, b] = [now.filter((x) => x.rolloverId === 'r'), [second(now)]];
    expect(plain(halvesLine('H$ 2.000,00 @ 1.70 → H$ 3.400,00', a, b, now))).toBe('Split shot H$ 2.000,00 @ 1.70 → H$ 3.400,00 · each half banked H$ 1.700,00, needs 1.06+');
  });

  it('any difference: two rows', () => {
    const now = split();
    const half = second(now);
    const but = (over: Partial<Bet>) => now.map((b) => (b.id === half.id ? { ...b, ...over } : b));
    expect(shape(but({}))).toEqual(['rollover x2']);
    expect(shape([...now, bet({ rolloverId: 'r', stake: 1700, odds: 1.2, money: 'hypothetical' })])).toHaveLength(2);
    expect(shape(but({ rolloverId: null, banked: false }))).toHaveLength(2);
    expect(shape(but({ result: 'cash-out', cashout: 1500 }))).toHaveLength(2);
    expect(shape(but({ label: 'mine' }))).toHaveLength(2);
    expect(shape(but({ gameDate: '2026-01-01' }))).toHaveLength(2);
    expect(shape(now.filter((b) => b.id !== half.id))).toEqual(['rollover']);
    expect(shape(now, { r: { dutchId: 'r', label: 'a label' } })).toHaveLength(2);
    expect(shape(run(now, planJoin('r', now)))).toEqual(['rollover']);
    // both closed the same way are the same still
    expect(shape(now.map((b) => ({ ...b, rolloverId: null, banked: false })))).toEqual(['bet x2']);
  });

  it('a split dutch: one block, each row beside its own; three parts are never one', () => {
    const d = dutchBets('d', [{ stake: 1000, odds: 3.4, result: 'won', rolloverId: 'r', banked: true, unitSize: 1000 }, { stake: 1000, odds: 3.4, result: 'lost', unitSize: 1000 }]);
    const now = run(d, planSplit('r', d));
    expect(shape(now)).toEqual(['dutch x2', 'rollover x2']);
    expect(shape(run(now, planSplit('r', now)))).toHaveLength(6);
  });

  it('an amount is each half’s, never added up', () => {
    expect(halfTexts('0,5u', '0,5u')).toEqual(['0,5u ×2']);
    expect(halfTexts('16,67', '16,66')).toEqual(['16,67', '+ 16,66']);
  });
});
