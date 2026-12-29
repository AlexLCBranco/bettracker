// BT-309: a mission's bonus and the PP batch it was played on: which link holds, what is offered, what it paid.
import { describe, expect, it } from 'vitest';
import { batchesToTie, bonusPlay, missionOfBatch, missionsToTie, usesBonus } from '@/lib/missionBonus';
import { validateMission, type Mission } from '@/lib/missions';
import { validateBatch, type PPBatch } from '@/lib/pp';

const mission = (id: string, over: Record<string, unknown> = {}): Mission => {
  const v = validateMission({ book: 'Bet365', task: id, target: 40, startDate: '2026-12-01', endDate: '2026-12-10', rewardAmount: 25, claimEntryId: `e-${id}`, ...over });
  if (!v.ok) throw new Error(v.error);
  return { ...v.value, id, createdAt: '2026-12-01T00:00:00Z', updatedAt: '' };
};
const legs = [
  { id: 'a', selection: 'a', odds: 3, tier: 'mm', result: 'won' },
  { id: 'b', selection: 'b', odds: 5, tier: 'mm', result: 'lost' },
  { id: 'c', selection: 'c', odds: 9, tier: 'mm', result: 'pending' },
  { id: 'v', selection: 'v', odds: 2, tier: 'mm', result: 'void' },
];
/** One PP per leg given, stake 10. */
const batch = (id: string, on: { leg: string; bonus?: boolean; placed?: boolean }[] = [], over: Record<string, unknown> = {}): PPBatch => {
  const v = validateBatch({ name: id, placedDate: '2026-12-12', book: 'Bet365', stake: 10, money: 'bonus', legs, tickets: on.map((t, i) => ({ id: `t${i}`, number: i + 1, legIds: [t.leg], placed: t.placed ?? true, bonus: t.bonus })), ...over });
  if (!v.ok) throw new Error(v.error);
  return { ...v.value, id, createdAt: `2026-12-12T00:00:0${id.length}Z`, updatedAt: '' };
};
const m = mission('m');
const from = { bonusFrom: 'm' };

describe('what the bonus paid', () => {
  it('not tied, nothing placed, running, settled', () => {
    expect(bonusPlay(m, [batch('b')])).toEqual({ amount: 25, batch: null, state: 'none', paid: 0 });
    expect(bonusPlay(m, [batch('b', [{ leg: 'a', placed: false }, { leg: 'v' }], from)])).toMatchObject({ batch: { id: 'b' }, state: 'waiting' });
    expect(bonusPlay(m, [batch('b', [{ leg: 'a' }, { leg: 'c' }], from)])).toMatchObject({ state: 'running', paid: 0 });
    // the winnings only: 10 at 3.00 = 20
    expect(bonusPlay(m, [batch('b', [{ leg: 'a' }, { leg: 'b' }], from)])).toMatchObject({ state: 'paid', paid: 20 });
  });

  it('only the PPs on the bonus: his own neither pay nor keep it running', () => {
    const mixed = batch('b', [{ leg: 'a', bonus: true }, { leg: 'a' }, { leg: 'c' }], { ...from, money: 'real', bonus: 10 });
    expect(bonusPlay(m, [mixed])).toMatchObject({ state: 'paid', paid: 20 });
  });

  it('only a claimed bonus has one', () => {
    expect(bonusPlay(mission('m', { claimEntryId: null }), [])).toBeNull();
    expect(bonusPlay(mission('m', { rewardMoney: 'real' }), [])).toBeNull();
  });
});

describe('the link', () => {
  it('holds only while both sides are there, and the batch uses a real bonus', () => {
    const b = batch('b', [], from);
    expect(missionOfBatch(b, [m], [b])?.id).toBe('m');
    expect(missionOfBatch(b, [], [b])).toBeNull();
    expect(missionOfBatch(b, [mission('m', { claimEntryId: null })], [b])).toBeNull();
    const play = batch('b', [], { ...from, money: 'hypothetical', bonus: 10 });
    expect(usesBonus(play)).toBe(false);
    expect(missionOfBatch(play, [m], [play])).toBeNull();
    expect(bonusPlay(m, [play])!.batch).toBeNull();
  });

  it('one mission, one batch: the first made', () => {
    const [first, second] = [batch('b', [], from), batch('bb', [], from)];
    expect(missionOfBatch(first, [m], [second, first])?.id).toBe('m');
    expect(missionOfBatch(second, [m], [second, first])).toBeNull();
  });

  it('a batch is offered the claimed bonuses at its book not on another one, newest first', () => {
    const all = [m, mission('new', { startDate: '2026-12-05', book: 'bet365' }), mission('open', { claimEntryId: null }), mission('real', { rewardMoney: 'real' }), mission('far', { book: 'Betano' }), mission('used')];
    const b = batch('b', [], from);
    const bs = [b, batch('bb', [], { bonusFrom: 'used' })];
    expect(missionsToTie('Bet365', 'b', all, bs).map((x) => x.id)).toEqual(['new', 'm']);
    expect(missionsToTie('Bet365', null, all, bs).map((x) => x.id)).toEqual(['new']);
    // its own stays there when the batch's book is changed
    expect(missionsToTie('Superbet', 'b', all, bs).map((x) => x.id)).toEqual(['m']);
  });

  it('a mission is offered the bonus batches at its book with no mission yet', () => {
    const bs = [batch('b', [], from), batch('bb'), batch('bbb', [], { placedDate: '2026-12-14', bonusFrom: 'gone' }), batch('x', [], { money: 'real' }), batch('y', [], { book: 'Betano' })];
    expect(batchesToTie(m, [m], bs).map((b) => b.id)).toEqual(['bbb', 'bb']);
  });
});
