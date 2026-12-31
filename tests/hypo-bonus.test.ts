// BT-354: hypothetical bonus: a balance of its own inside the H$, paid by the bonus rules, for H$ batches and bets only.
import { describe, expect, it } from 'vitest';
import { autoBankable } from '@/lib/autoBank';
import { bankroll, bookBalance, validateEntry, type MoneyEntry } from '@/lib/bankroll';
import { editPatch, formFromBet, withMoney } from '@/lib/form';
import { batchesToTie, bonusPlay, missionOfBatch, missionsToTie } from '@/lib/missionBonus';
import { canGoApart } from '@/lib/missionLog';
import { missionCopies } from '@/lib/missionCopy';
import { missionRuns, missionTotal } from '@/lib/missionStats';
import { claimEntry, validateMission, type Mission } from '@/lib/missions';
import { boxesOf, nameIndex, newDraft, draftBoxes, paidWith, readTask, writeTask } from '@/lib/missionText';
import { ownProfit, realStake, winReturn } from '@/lib/money';
import { ticketMoney, validateBatch, type PPBatch } from '@/lib/pp';
import { bonusWarning } from '@/lib/ppBonus';
import { canBank, canBeRungOne } from '@/lib/rollover';
import { summarize } from '@/lib/stats';
import { NO_UNITS } from '@/lib/units';
import { validateBet } from '@/lib/validate';
import { bet } from './helpers';

const TODAY = '2026-12-31';
const mission = (id: string, over: Record<string, unknown> = {}): Mission => {
  const v = validateMission({ book: 'Old Book', counts: 'hypothetical', task: id, target: 2000, startDate: '2026-12-29', endDate: '2027-01-05', rewardAmount: 1000, rewardMoney: 'hypothetical', hypoBonus: true, claimEntryId: `e-${id}`, ...over });
  if (!v.ok) throw new Error(v.error);
  return { ...v.value, id, createdAt: '2026-12-29T00:00:00Z', updatedAt: '' };
};
const claimOf = (m: Mission): MoneyEntry => {
  const v = validateEntry(claimEntry(m, TODAY));
  if (!v.ok) throw new Error(v.error);
  return { ...v.value, id: m.claimEntryId!, createdAt: '', updatedAt: '' };
};
const entry = (over: Record<string, unknown>): MoneyEntry => {
  const v = validateEntry({ money: 'hypothetical', amount: 500, book: 'Old Book', date: '2026-12-01', ...over });
  if (!v.ok) throw new Error(v.error);
  return { ...v.value, id: JSON.stringify(over), createdAt: '', updatedAt: '' };
};
const legs = [
  { id: 'a', selection: 'a', odds: 3, tier: 'mm', result: 'won' },
  { id: 'b', selection: 'b', odds: 5, tier: 'mm', result: 'lost' },
  { id: 'c', selection: 'c', odds: 9, tier: 'mm', result: 'pending' },
];
const batch = (on: { leg: string; bonus?: boolean }[] = [], over: Record<string, unknown> = {}): PPBatch => {
  const v = validateBatch({ name: 'b', placedDate: TODAY, book: 'Old Book', stake: 100, money: 'hypothetical', bonus: 1000, legs, tickets: on.map((t, i) => ({ id: `t${i}`, number: i + 1, legIds: [t.leg], placed: true, bonus: t.bonus ?? true })), ...over });
  if (!v.ok) throw new Error(v.error);
  return { ...v.value, id: 'b', createdAt: '2026-12-31T00:00:00Z', updatedAt: '' };
};
const m = mission('m');
const on = (over: Parameters<typeof bet>[0]) => bet({ money: 'hypothetical', hypoBonus: true, book: 'Old Book', placedDate: TODAY, stake: 100, odds: 3, ...over });

describe('the claim', () => {
  it('goes in as hypothetical bonus, apart from H$, R$ and B$; undone, nothing is left', () => {
    expect(claimOf(m)).toMatchObject({ money: 'hypothetical', hypoBonus: true, amount: 1000, book: 'Old Book', mission: 'm' });
    const b = bankroll([claimOf(m)], [], TODAY);
    expect(b.hypoBonus.total).toBe(1000);
    expect([b.hypothetical.total, b.real.total, b.bonus.total]).toEqual([null, null, null]);
    expect(bankroll([], [], TODAY).hypoBonus.total).toBeNull();
  });
  it('a mission from before pays H$ as it did; only a hypothetical one can pay hypothetical bonus', () => {
    const old = mission('old', { hypoBonus: undefined });
    expect(old.hypoBonus).toBeUndefined();
    expect(claimOf(old)).not.toHaveProperty('hypoBonus');
    expect(bankroll([claimOf(old)], [], TODAY).hypothetical.total).toBe(1000);
    expect(mission('r', { counts: 'real', rewardMoney: 'bonus' }).hypoBonus).toBeUndefined();
  });
  it('for one game only: it expires on that day, as B$ does', () => {
    const only = mission('o', { only: { game: 'Suns vs Lakers', date: '2027-01-02', situation: '' } });
    expect(claimOf(only).expiry).toBe('2027-01-02');
    expect(bankroll([claimOf(only)], [], '2027-01-03').hypoBonus.total).toBe(0);
  });
});

describe('a bet on it', () => {
  it('pays without the stake, and a loss costs no H$', () => {
    expect(ownProfit(on({ result: 'won' }))).toBe(200);
    expect(ownProfit(on({ result: 'lost' }))).toBe(0);
    expect(winReturn(on({}))).toBe(200);
    expect(realStake(on({}))).toBe(0);
    expect(summarize([on({ result: 'won' }), on({ result: 'lost' })])).toMatchObject({ netProfit: 200, totalWagered: 0, bonusSpent: 0, wins: 1, losses: 1 });
  });
  it('comes out of its balance; what it wins goes to the H$', () => {
    const start = [claimOf(m), entry({})];
    const b = bankroll(start, [on({ result: 'won' }), on({ result: 'lost' }), on({}), on({ result: 'void' })], TODAY);
    expect(b.hypoBonus).toMatchObject({ total: 700, pending: 100 });
    expect(b.hypothetical).toMatchObject({ total: 700, pending: 0 });
    expect([b.real.total, b.bonus.total]).toEqual([null, null]);
  });
  it('wins at a book with no H$ yet: only the winnings are its H$, the plain bets there still need a start', () => {
    const b = bankroll([claimOf(m)], [on({ result: 'won' }), bet({ money: 'hypothetical', book: 'Old Book', placedDate: TODAY, stake: 50, odds: 2, result: 'lost' })], TODAY);
    expect(b.hypothetical).toMatchObject({ total: 200, missing: ['Old Book'] });
  });
  it('is a mark only H$ can have, never in a ladder, a rollover or the banked bets', () => {
    const raw = { ...on({ result: 'won' }), odds: 1.5 };
    expect(validateBet(raw)).toMatchObject({ ok: true, value: { money: 'hypothetical', hypoBonus: true } });
    expect(validateBet({ ...raw, money: 'real' }).ok && 'hypoBonus' in (validateBet({ ...raw, money: 'real' }) as { value: object }).value).toBe(false);
    expect(validateBet({ ...raw, rolloverId: 'r' }).ok).toBe(false);
    expect(canBank(raw)).toBe(false);
    expect(canBank({ ...raw, hypoBonus: undefined })).toBe(true);
    expect(autoBankable(raw)).toBe(false);
    expect(canBeRungOne(raw)).toBe(false);
    expect(canGoApart(raw, [raw], new Map())).toBe(false);
    expect(missionCopies(m, [raw], 10)[0]).not.toHaveProperty('hypoBonus');
  });
  it('an edit to another money takes the mark off', () => {
    const b = on({});
    const f = formFromBet(b);
    expect(f.hypoBonus).toBe(true);
    expect(withMoney(f, 'hypothetical', NO_UNITS).hypoBonus).toBeUndefined();
    const v = validateBet({ ...b, hypoBonus: undefined });
    expect(v.ok && editPatch(b, v.value).hypoBonus).toBe(false);
  });
});

describe('a PP batch on it', () => {
  const from = { bonusFrom: 'm' };
  it('is offered to an H$ batch only, at its book; a B$ bonus never to an H$ one', () => {
    const real = mission('real', { counts: 'real', rewardMoney: 'bonus', book: 'Old Book' });
    const all = [m, real];
    expect(missionsToTie('Old Book', null, all, [], [], 'hypothetical').map((x) => x.id)).toEqual(['m']);
    expect(missionsToTie('Old Book', null, all, [], [], 'bonus').map((x) => x.id)).toEqual(['real']);
    expect(missionsToTie('Old Book', null, all, [], [], 'real').map((x) => x.id)).toEqual(['real']);
    expect(missionsToTie('Other', null, all, [], [], 'hypothetical')).toEqual([]);
    expect(batchesToTie(m, all, [batch(), { ...batch([], { money: 'bonus' }), id: 'x' }]).map((b) => b.id)).toEqual(['b']);
    expect(missionOfBatch(batch([], from), all, [batch([], from)])?.id).toBe('m');
  });
  it('takes the balance down, and its wins are H$; the PPs of his own cost H$', () => {
    const entries = [claimOf(m), entry({})];
    const b = bankroll(entries, [], TODAY, ticketMoney([batch([{ leg: 'a' }, { leg: 'b' }, { leg: 'c' }, { leg: 'b', bonus: false }], from)], entries));
    expect(b.hypoBonus).toMatchObject({ total: 700, pending: 100 });
    expect(b.hypothetical.total).toBe(500 + 200 - 100);
  });
  it('a bonus typed by hand, or whose claim was undone, stays a rehearsal: no balance moves', () => {
    const entries = [claimOf(m), entry({})];
    const pps = [{ leg: 'b' }, { leg: 'c' }];
    expect(bankroll(entries, [], TODAY, ticketMoney([batch(pps)], entries))).toMatchObject({ hypoBonus: { total: 1000 }, hypothetical: { total: 500 } });
    const undone = [entry({ hypoBonus: true })];
    expect(bankroll(undone, [], TODAY, ticketMoney([batch(pps, from)], undone)).hypoBonus.total).toBe(500);
  });
  it('warns when more than the balance is typed, only against that balance', () => {
    const at = bookBalance(bankroll([claimOf(m)], [], TODAY), 'hypoBonus', 'Old Book');
    expect(bonusWarning(batch([], { bonus: 1200 }), at).short).toEqual({ have: 1000, by: 200 });
    expect(bonusWarning(batch([], { bonus: 1200 }), null).short).toBeNull();
  });
  it('in the Stats it is not yet played, then worth what it paid, never its face value', () => {
    const run = (batches: PPBatch[]) => missionTotal(missionRuns([m], [], TODAY, [], [m], batches));
    expect(run([])).toMatchObject({ bonus: { hypothetical: 1000 }, paid: null, unplayed: 0, unplayedHypo: 1000, plus: null });
    expect(run([batch([{ leg: 'a' }, { leg: 'b' }], from)])).toMatchObject({ paid: { real: 0, hypothetical: 200 }, unplayedHypo: 0, plus: { hypothetical: 200 } });
    expect(bonusPlay(m, [batch([{ leg: 'a' }], from)])).toMatchObject({ money: 'hypothetical', wins: 'hypothetical', state: 'paid', paid: 200 });
  });
});

describe('the mission window', () => {
  const index = nameIndex({ sport: [], league: [], market: [], game: [] });
  const read = (t: string) => readTask(t, index, TODAY);
  const boxes = { ...boxesOf(undefined, TODAY), counts: 'hypothetical' as const, target: '2000', reward: '1000' };
  it('says which of the two it pays, and reads it back', () => {
    const cash = { ...boxes, rewardMoney: 'hypothetical' as const };
    expect(writeTask(boxes)).toBe('bet H$ 2000 on any sport for a H$ 1000 bonus');
    expect(writeTask(cash)).toBe('bet H$ 2000 on any sport for H$ 1000');
    expect(read(writeTask(boxes)).said.rewardMoney).toBe('bonus');
    expect(read(writeTask(cash)).said.rewardMoney).toBe('hypothetical');
    const back = { ...boxes, lossBack: true, backPct: '10', upTo: '50' };
    expect(writeTask(back)).toContain('10% back in H$ bonus, up to H$ 50');
    expect(read(writeTask(back))).toMatchObject({ said: { backPct: '10', upTo: '50', rewardMoney: 'bonus' }, unread: [] });
    expect(read('lose on any sport, get 10% back in H$, up to H$ 50').said.rewardMoney).toBe('hypothetical');
  });
  it('a mission saved in H$ opens in H$, though its text says "bonus"', () => {
    const old = mission('old', { hypoBonus: undefined, task: writeTask(boxes) });
    expect(paidWith(draftBoxes(newDraft(old, TODAY, undefined, read), read))).toEqual({ money: 'hypothetical', hypoBonus: false });
    expect(paidWith(draftBoxes(newDraft(mission('n', { task: writeTask(boxes) }), TODAY, undefined, read), read))).toEqual({ money: 'hypothetical', hypoBonus: true });
  });
});
