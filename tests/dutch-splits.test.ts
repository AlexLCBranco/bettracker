// BT-330: the Dutches tab for one number of splits, and a row per number.
import { describe, expect, it } from 'vitest';
import { countBets } from '@/lib/dutch';
import { dutchHitReport } from '@/lib/hits';
import { dutchStats, dutchTypeRows, onlyDutchSplits, onlyDutchType, splitSizes } from '@/lib/dutchStats';
import { applyGroups } from '@/lib/groupFilter';
import type { Result } from '@/lib/types';
import { bet, dutchBets } from './helpers';

/** A dutch of `n` splits at `n + 1` each, 10 on each; its first one won, or none. */
const of = (n: number, won: boolean, id = `d${n}${won}`) => dutchBets(id, Array.from({ length: n }, (_, i) => ({ odds: n + 1, stake: 10, result: (won && i === 0 ? 'won' : 'lost') as Result })));
// a dutch placed as a rollover's next leg is in no dutch figure
const shot = [bet({ rolloverId: 'r', banked: true, result: 'won', odds: 1.3 }), ...of(2, true, 'leg').map((b) => ({ ...b, rolloverId: 'r', placedDate: '2026-11-21' }))];
const all = [...of(2, true), ...of(3, true), ...of(3, false), ...of(4, false), ...of(5, true), bet({ result: 'won' }), ...shot];

describe('BT-330', () => {
  it('a row per number of splits, 4 and 5 apart', () => {
    expect(dutchStats(all).bySplits.map((r) => [r.key, r.label, r.bets, r.profit])).toEqual([
      ['2', '2 splits', 1, 10],
      ['3', '3 splits', 2, -20],
      ['4', '4 splits', 1, -40],
      ['5', '5 splits', 1, 10],
    ]);
    expect(splitSizes(all)).toEqual(['2', '3', '4', '5']);
    expect(splitSizes([bet(), ...of(11, true), ...of(2, true)])).toEqual(['2', '11']);
  });
  it('for 3 splits, every figure counts those dutches only', () => {
    const three = onlyDutchSplits(all, '3');
    const s = dutchStats(three);
    expect(s).toMatchObject({ settled: 2, wins: 1, losses: 1, wagered: 60, profit: -20, splitHits: 1, splitMisses: 5 });
    expect(s.bySplits.map((r) => r.key)).toEqual(['3']);
    for (const rows of [s.byLevel, s.byOdds, dutchTypeRows(three)]) expect(rows.reduce((n, r) => n + r.bets, 0)).toBe(2);
    expect(dutchHitReport(three)).toMatchObject({ settled: 2, noneHit: 1 });
    // with the type switch too, and nothing else taken out
    expect(dutchStats(onlyDutchType(three, 'single')).settled + dutchStats(onlyDutchType(three, 'multi')).settled).toBe(2);
    expect(three.filter((b) => !b.dutchId || b.rolloverId)).toHaveLength(4);
    expect(onlyDutchSplits(all, null)).toBe(all);
  });
  it('each row opens its dutches', () => {
    for (const r of dutchStats(all).bySplits) expect(countBets(applyGroups(all, [{ kind: 'dutchSplits', key: r.key }])).count).toBe(r.bets);
  });
});
