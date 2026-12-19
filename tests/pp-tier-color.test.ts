// BT-127: each tier of a batch has its own border colour, never a result's (green, red) or a warning's (amber), and the
// key lists only the tiers that are on a PP.
import { describe, expect, it } from 'vitest';
import { DEFAULT_TIERS, type PPLeg, type PPTicket } from '@/lib/pp';
import { tierBorder, tierKey } from '@/lib/ppTierColor';

const leg = (id: string, tier: string): PPLeg => ({ id, sport: '', game: '', market: '', selection: id, odds: 2, tier, result: 'pending', actual: '', note: '', parts: [] });
const ticket = (number: number, legIds: string[]): PPTicket => ({ id: `t${number}`, number, legIds, placed: true, oddsOverride: null, stake: null });
const withMajors = (n: number) => [DEFAULT_TIERS[0]!, ...Array.from({ length: n }, (_, i) => ({ id: `m${i}`, name: `Major ${i + 1}` })), DEFAULT_TIERS[2]!];

describe('tier border', () => {
  it('every tier differs, with many Major levels too, and none looks like a result or a warning', () => {
    const tiers = withMajors(12);
    const all = tiers.map((t) => tierBorder(tiers, t.id));
    expect(new Set(all).size).toBe(tiers.length);
    for (const c of all) expect(c).not.toMatch(/emerald|green|lime|red|rose|amber|orange|yellow/);
  });
  it('a new Major level or a new name leaves the other colours alone', () => {
    const renamed = withMajors(2).map((t) => ({ ...t, name: `${t.name} x` }));
    for (const id of ['mm', 'm0', 'shot']) expect(tierBorder(renamed, id)).toBe(tierBorder(withMajors(1), id));
  });
  it('a tier that is not in the batch gets the plain grey border', () => expect(tierBorder(DEFAULT_TIERS, 'gone')).toBe('border-zinc-700'));
});

describe('tier key', () => {
  it("lists the tiers on a PP, in order, by the batch's own names", () => {
    const tiers = DEFAULT_TIERS.map((t) => (t.id === 'mm' ? { ...t, name: 'Lock' } : t));
    const legs = [leg('s', 'shot'), leg('a', 'mm'), leg('b', 'major')];
    // the Major is in the pool but on no PP
    expect(tierKey({ tiers, legs, tickets: [ticket(1, ['a', 's'])] }).map((k) => k.tier.name)).toEqual(['Lock', 'PP shot']);
    expect(tierKey({ tiers, legs, tickets: [] })).toEqual([]);
  });
});
