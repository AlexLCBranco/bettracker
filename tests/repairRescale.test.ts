// One-time repair (2026-11-28): the bad "Rescale bets" write cut every hypothetical amount to about a third. The
// planner puts back the originals: singles and dutch totals to whole numbers, splits by the dutch tool, rollover stakes
// from the previous payout, and touches nothing else.
import { describe, expect, it } from 'vitest';
import { bet } from './helpers';
import { planRestore, RESCALE_WRITE_AT as AT } from '@/lib/repairRescale';

const hit = (over: Parameters<typeof bet>[0]) => bet({ money: 'hypothetical', unitSize: 100, updatedAt: AT, ...over });
const stakes = (bs: ReturnType<typeof bet>[]) => Object.fromEntries(planRestore(bs).map((p) => [p.id, p.restored]));

describe('planRestore', () => {
  it('a 33,34 single goes back to 100; a cash-out 43,34 to 130', () => {
    const a = hit({ stake: 33.34, odds: 1.9, result: 'won' });
    const b = hit({ stake: 33.34, odds: 1.62, result: 'cash-out', cashout: 43.34 });
    expect(stakes([a, b])).toEqual({ [a.id]: { stake: 100, cashout: null }, [b.id]: { stake: 100, cashout: 130 } });
  });
  it('a dutch goes back to its 100 total, split as the dutch tool split it (47,41 / 52,59, not 47,40)', () => {
    const a = hit({ stake: 17.53, odds: 3.2, dutchId: 'd1' });
    const b = hit({ stake: 15.8, odds: 3.55, dutchId: 'd1' });
    const c = hit({ stake: 16.66, odds: 4.16, dutchId: 'd2' });
    const d = hit({ stake: 16.66, odds: 4.16, dutchId: 'd2' });
    const r = stakes([a, b, c, d]);
    expect([r[a.id]!.stake, r[b.id]!.stake, r[c.id]!.stake, r[d.id]!.stake]).toEqual([52.59, 47.41, 50, 50]);
  });
  it('a rollover bet takes the previous payout: 100 @1,65 won → 165; 153 cashed out at 170 → 170', () => {
    const a = hit({ stake: 33.34, odds: 1.65, result: 'won', rolloverId: 'r1', banked: true, createdAt: '2026-11-25T01:00:00Z' });
    const b = hit({ stake: 55, odds: 1.23, result: 'won', rolloverId: 'r1', createdAt: '2026-11-25T02:00:00Z' });
    const c = hit({ stake: 33.34, odds: 1.53, result: 'won', rolloverId: 'r2', banked: true, createdAt: '2026-11-25T01:00:00Z' });
    const d = hit({ stake: 51, odds: 1.28, result: 'cash-out', cashout: 56.66, rolloverId: 'r2', banked: true, createdAt: '2026-11-25T02:00:00Z' });
    const e = hit({ stake: 56.66, odds: 1.23, result: 'won', rolloverId: 'r2', createdAt: '2026-11-25T03:00:00Z' });
    const r = stakes([e, d, c, b, a]);
    expect(r[b.id]!.stake).toBe(165);
    expect(r[d.id]).toEqual({ stake: 153, cashout: 170 });
    expect(r[e.id]!.stake).toBe(170);
  });
  it('a whole dutch is restored even when only one split rolls on', () => {
    const a = hit({ stake: 20.32, odds: 2.88, result: 'won', dutchId: 'd', rolloverId: 'r', banked: true });
    const b = hit({ stake: 13.01, odds: 4.5, result: 'lost', dutchId: 'd' });
    const r = stakes([a, b]);
    expect(r[a.id]!.stake + r[b.id]!.stake).toBeCloseTo(100, 6);
  });
  it('leaves bets edited since, real money and other write times alone; nothing hit → nothing planned', () => {
    const later = hit({ stake: 33.34, updatedAt: '2026-11-28T23:00:00.000Z' });
    const real = bet({ money: 'real', stake: 33.34, updatedAt: AT });
    expect(planRestore([later, real])).toEqual([]);
  });
});
