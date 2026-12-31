// BT-352: bets of the log put on an H$ mission as copies, each with a stake of its own.
import { describe, expect, it } from 'vitest';
import { copyMisses, missionCopies, shareOut } from '@/lib/missionCopy';
import { missionProgress, validateMission, type Mission } from '@/lib/missions';
import { splitLog } from '@/lib/missionLog';
import { bet, dutchBets } from './helpers';

const mission = (over: Record<string, unknown> = {}): Mission => {
  const v = validateMission({ book: 'Bet365', task: 'bet H$ 2000', counts: 'hypothetical', target: 2000, startDate: '2026-12-29', endDate: '2027-01-05', rewardAmount: 1000, minOdds: 1.8, ...over });
  if (!v.ok) throw new Error(v.error);
  return { ...v.value, id: 'h', createdAt: '2026-12-29T00:00:00Z', updatedAt: '' };
};
const on = { money: 'hypothetical' as const, book: 'Bet365', placedDate: '2026-12-30', gameDate: '2026-12-30' };

describe('shareOut', () => {
  it('keeps the proportions and adds up to the total, to the cent', () => {
    expect(shareOut(500, [696.05, 303.95])).toEqual([348.03, 151.97]);
    expect(shareOut(100, [1, 1, 1])).toEqual([33.33, 33.33, 33.34]);
    expect(shareOut(0.02, [1, 1, 1]).reduce((s, x) => s + x, 0)).toBeCloseTo(0.02);
  });
});

describe('missionCopies', () => {
  it('two solos and two dutches of 1000 at 500 each are 2000 of 2000, and the log is as it was', () => {
    const m = mission();
    const groups = [
      [bet({ ...on, stake: 1000, odds: 1.98, result: 'won' })],
      [bet({ ...on, stake: 1000, odds: 1.83, result: 'won' })],
      dutchBets('a', [{ ...on, stake: 450.26, odds: 3.15, result: 'lost' }, { ...on, stake: 549.74, odds: 2.58, result: 'won', banked: true, rolloverId: 'r' }]),
      dutchBets('b', [{ ...on, stake: 696.05, odds: 2.62, result: 'lost' }, { ...on, stake: 303.95, odds: 6, result: 'lost' }]),
    ];
    const log = groups.flat();
    const was = structuredClone(log);
    const copies = groups.flatMap((g) => missionCopies(m, g, 500));
    expect(log).toEqual(was);
    const p = missionProgress(m, [...log, ...copies], '2026-12-31');
    expect([p.value, p.state, p.bets.length]).toEqual([2000, 'done', 6]);
    expect(splitLog([...log, ...copies], [m]).log).toEqual(log);
    expect(copies.map((c) => c.result)).toEqual(log.map((b) => b.result));
    expect(copies.some((c) => c.banked || c.bankOnWin || c.rolloverId)).toBe(false);
    expect(new Set([...log, ...copies].map((b) => b.id)).size).toBe(12);
    expect(copies[2]!.dutchId).toBe(copies[3]!.dutchId);
    expect(['a', 'b']).not.toContain(copies[2]!.dutchId);
  });

  it('a cash-out follows the new stake; ties to other bets stay behind', () => {
    const [c] = missionCopies(mission(), [bet({ ...on, stake: 1000, result: 'cash-out', cashout: 1150, pair: { id: 'p', n: 1 }, again: ['x'] })], 500);
    expect([c!.stake, c!.cashout]).toEqual([500, 575]);
    expect('pair' in c! || 'again' in c!).toBe(false);
  });

  it('goes by when the original was saved on a mission with a due hour', () => {
    const m = mission({ endDate: '2026-12-30', endTime: '18:00' });
    // 17:00 and 20:00 on the owner's clock
    const early = bet({ ...on, createdAt: '2026-12-30T20:00:00Z' });
    const late = bet({ ...on, createdAt: '2026-12-30T23:00:00Z' });
    expect(copyMisses(m, missionCopies(m, [early], 5))).toEqual([[]]);
    expect(copyMisses(m, missionCopies(m, [late], 5))).toEqual([['placed after it ends']]);
  });

  it('only the side of a dutch that breaks a condition is refused', () => {
    const m = mission({ minStake: 200 });
    const d = dutchBets('d', [{ ...on, stake: 700, odds: 2.6 }, { ...on, stake: 300, odds: 6 }]);
    expect(copyMisses(m, missionCopies(m, d, 500)).map((x) => x.length)).toEqual([0, 1]);
  });
});
