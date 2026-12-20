// A dutch made on the fly: bets logged one by one joined into a dutch afterwards (Make dutch), and taken apart again.
import { describe, expect, it } from 'vitest';
import { countBets, groupRows, type BetRow } from '@/lib/dutch';
import { dutchJoinPlan } from '@/lib/dutchJoin';
import { bet, dutchBets } from './helpers';

const row = (b: ReturnType<typeof bet>): BetRow => ({ kind: 'bet', bet: b });
const error = (rows: BetRow[]) => {
  const p = dutchJoinPlan(rows);
  return p.ok ? null : p.error;
};

describe('Make dutch', () => {
  const trae = bet({ betText: 'Trae Young 1 more ass', odds: 3.4, result: 'won' });
  const davis = bet({ betText: 'Davis 1 4q ass', odds: 3.5, result: 'won' });

  it('two logged bets become a new dutch; nothing but the id changes', () => {
    const p = dutchJoinPlan([row(trae), row(davis)]);
    expect(p).toEqual({ ok: true, dutchId: null, join: [trae, davis], size: 2 });
  });

  it('joined, they are one row and count as one bet', () => {
    const joined = [trae, davis].map((b) => ({ ...b, dutchId: 'd1' }));
    expect(groupRows(joined)).toHaveLength(1);
    expect(countBets(joined)).toMatchObject({ count: 1, wins: 1 });
    expect(countBets([trae, davis])).toMatchObject({ count: 2, wins: 2 });
  });

  it('more bets join the dutch ticked with them', () => {
    const d = dutchBets('d9', [{}, {}]);
    const p = dutchJoinPlan([{ kind: 'dutch', dutchId: 'd9', bets: d }, row(trae)]);
    expect(p).toMatchObject({ ok: true, dutchId: 'd9', join: [trae], size: 3 });
  });

  it('refuses what cannot be a dutch', () => {
    expect(error([row(trae)])).toMatch(/at least two/);
    const two = (id: string) => ({ kind: 'dutch' as const, dutchId: id, bets: dutchBets(id, [{}, {}]) });
    expect(error([two('a'), two('b')])).toMatch(/Two dutches/);
    expect(error([two('a')])).toMatch(/Tick the bets/);
    expect(error([row(trae), row(bet({ rolloverId: 'r1' }))])).toMatch(/Rollovers and ladders/);
    expect(error([row(trae), row(bet({ ladder: { goalRungs: null, goalAmount: null, taken: false } }))])).toMatch(/Rollovers and ladders/);
    expect(error([row(trae), { kind: 'rollover', rolloverId: 'r1', bets: [bet({ rolloverId: 'r1' })] }])).toMatch(/Rollovers and ladders/);
    expect(error([row(trae), row(bet({ money: 'bonus' }))])).toMatch(/one money/);
  });
});
