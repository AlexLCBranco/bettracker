// BT-172: "Banked as wins": the net plus what each banked win still waiting has made, never the same money twice.
import { describe, expect, it } from 'vitest';
import { filterBets, NO_FILTERS } from '@/lib/filters';
import { headline } from '@/lib/headline';
import type { Bet } from '@/lib/types';
import { bet } from './helpers';

let n = 0;
/** A shot's bets, each placed after the one before. */
const chain = (id: string, ...legs: Partial<Bet>[]) => legs.map((l) => bet({ rolloverId: id, createdAt: `2026-11-20T10:00:${String(++n).padStart(2, '0')}Z`, ...l }));
const won = (over: Partial<Bet> = {}) => ({ result: 'won' as const, stake: 100, odds: 1.5, ...over });
const loose = bet({ result: 'won', stake: 50, odds: 2 }); // +50
const real = (bets: Bet[]) => headline([loose, ...bets], 'real', false)[0]!;

describe('net with every banked win counted as won', () => {
  it('one waiting: its own win on top of a net that has none of it', () => {
    const g = real(chain('a', won({ banked: true })));
    expect(g.summary.netProfit).toBe(50);
    expect(g.bankedAsWins).toEqual({ net: 100, money: null, count: 1 });
  });
  it('two legs won and banked again: what both made, once', () => {
    const g = real(chain('a', won(), won({ stake: 150, odds: 1.1, banked: true })));
    expect(g.bankedAsWins).toMatchObject({ net: 115, count: 1 });
  });
  it('rolled on and won, lost or still playing: in the net already (or pending), so no line', () => {
    const next = { stake: 150, odds: 1.4 };
    expect(real(chain('a', won(), { ...next, result: 'won' }))).toMatchObject({ summary: { netProfit: 160 }, bankedAsWins: null });
    expect(real(chain('a', won(), { ...next, result: 'lost' }))).toMatchObject({ summary: { netProfit: -50 }, bankedAsWins: null });
    expect(real(chain('a', won(), next))).toMatchObject({ summary: { netProfit: 50 }, bankedAsWins: null });
  });
  it('none banked: no line; a ladder waiting for its next rung is not a banked win', () => {
    expect(real([]).bankedAsWins).toBeNull();
    expect(real(chain('l', won({ ladder: { goalRungs: null, goalAmount: null, taken: false } }))).bankedAsWins).toBeNull();
  });
  it('a dutch’s banked split: the dutch’s own net, its lost split being in the net already', () => {
    const g = real([bet({ dutchId: 'd', stake: 40, odds: 3, result: 'lost' }), ...chain('a', { dutchId: 'd', stake: 60, odds: 2.5, result: 'won', banked: true })]);
    expect(g.summary.netProfit).toBe(10);
    expect(g.bankedAsWins!.net).toBe(100); // 50 + (150 - 100)
  });
  it('each kind of money on its own; H$ in units with its money beside', () => {
    const hypo = { money: 'hypothetical' as const, unitSize: 50 };
    const [r, h] = headline([loose, ...chain('a', won({ banked: true })), ...chain('b', won({ ...hypo, banked: true })), bet({ ...hypo, stake: 50, result: 'lost' })], 'both', false);
    expect(r!.bankedAsWins).toEqual({ net: 100, money: null, count: 1 });
    expect(h!.summary.netProfit).toBe(-1);
    expect(h!.bankedAsWins).toEqual({ net: 0, money: 0, count: 1 });
  });
  it('follows the period', () => {
    const bets = [loose, ...chain('a', won({ banked: true, gameDate: '2026-11-10' }))];
    const at = (from: string) => headline(filterBets(bets, { ...NO_FILTERS, from }), 'real', false)[0]!.bankedAsWins;
    expect(at('2026-11-15')).toBeNull();
    expect(at('2026-11-01')).toMatchObject({ net: 100 });
  });
});
