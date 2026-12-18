// BT-124: the odds box's "Add to a banked bet" list: the banked shots, newest first, each with the total odds the
// typed odds would reach and that total's tier (the same as Banked's "what if"); ladders are left out.
import { describe, expect, it } from 'vitest';
import { bankChoices } from '@/lib/bankInto';
import { whatIf } from '@/lib/rollover';
import { bet } from './helpers';

const shot = (id: string, date: string, stake: number, odds: number, betText = id) =>
  bet({ id, betText, stake, odds, result: 'won', rolloverId: id, banked: true, placedDate: date, gameDate: date, createdAt: `${date}T10:00:00Z` });

describe('bankChoices', () => {
  it('nothing banked: no choices', () => {
    expect(bankChoices([], 1.2)).toEqual([]);
    expect(bankChoices([bet({ result: 'won' })], 1.2)).toEqual([]);
  });
  it('totals and tiers per shot, newest first, the same numbers as what if', () => {
    const bets = [shot('a', '2026-01-01', 100, 1.55), shot('b', '2026-01-05', 50, 1.3)];
    const c = bankChoices(bets, 1.2);
    expect(c.map((x) => x.item.rolloverId)).toEqual(['b', 'a']);
    expect(c[1]!.label).toBe('a');
    expect(c[1]!.item.amount).toBe(155);
    expect(c[1]!.result.odds).toBeCloseTo(1.86, 2);
    expect(c[1]!.result.tier).toBe('Shot');
    expect(c[1]!.result).toEqual(whatIf({ odds: 1.55, banked: 155, stake: 100 }, 1.2));
    expect(c[0]!.result.odds).toBeCloseTo(1.56, 2);
    expect(c[0]!.result.tier).toBe('Pepsi');
    expect(bankChoices(bets, 1.05)[1]!.result.tier).toBe('Pepsi');
  });
  it('each tier the total can land in', () => {
    const bets = [shot('a', '2026-01-01', 100, 1.1)];
    const tier = (n: number) => bankChoices(bets, n)[0]!.result.tier;
    expect([tier(1.1), tier(1.3), tier(1.5), tier(1.7)]).toEqual(['Mini', 'Semi', 'Pepsi', 'Shot']);
  });
});
