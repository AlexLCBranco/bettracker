// A ladder built like a parlay over time: logged bets put together, or one more leg on the rung being played.
import { describe, expect, it } from 'vitest';
import type { BetRow } from '@/lib/dutch';
import { asLegs, joinPlan, ladderLegCount, pendingStarts, playingRung, withLeg } from '@/lib/ladderLegs';
import { canBeRungOne } from '@/lib/rollover';
import { legResultChanges } from '@/lib/settle';
import type { Bet, Ladder, Leg } from '@/lib/types';
import { validateBet } from '@/lib/validate';
import { bet } from './helpers';

const L: Ladder = { goalRungs: 4, goalAmount: null, taken: false };
const leg = (selection: string, odds: number, over: Partial<Leg> = {}): Leg => ({ id: selection, sport: 'NBA', game: '', market: '', selection, odds, result: 'pending', actual: '', ...over });
const solo = (id: string, text: string, odds: number, over: Partial<Bet> = {}) =>
  bet({ id, money: 'hypothetical', stake: 100, odds, result: 'pending', betText: text, legs: [leg(text, odds, { result: over.result ?? 'pending' })], createdAt: `2026-12-19T12:00:0${id}Z`, ...over });
const row = (b: Bet): BetRow => ({ kind: 'bet', bet: b });
const ladderRow = (bets: Bet[]): BetRow => ({ kind: 'rollover', rolloverId: 'l1', bets });
const ok = (rows: BetRow[]) => {
  const p = joinPlan(rows);
  if (!p.ok) throw new Error(p.error);
  return p;
};
const error = (rows: BetRow[]) => {
  const p = joinPlan(rows);
  return p.ok ? null : p.error;
};
const three = [solo('1', 'Blazers ML', 1.58), solo('2', 'Flagg 8 ass', 1.72), solo('3', 'Jokic 8 ass', 1.64)];

describe('bets already logged become one ladder', () => {
  it('one stake, the odds multiplied, each bet a leg', () => {
    const p = ok(three.map(row));
    expect(p).toMatchObject({ kind: 'start', legs: 3, odds: 4.46, stake: 100, stakeFree: true });
    expect(p.into!.id).toBe('1');
    expect(p.gone.map((b) => b.id)).toEqual(['2', '3']);
    const saved = validateBet({ ...p.into!, ...p.patch, rolloverId: 'l1' });
    expect(saved).toMatchObject({ ok: true, value: { type: 'combination', odds: 4.46, stake: 100, result: 'pending', betText: 'Blazers ML + Flagg 8 ass + Jokic 8 ass', ladder: { taken: false } } });
  });
  it('one miss ends it, though the others are still playing; all won wins it', () => {
    const p = ok(three.map(row));
    const b = { ...p.into!, ...p.patch, legs: p.patch.legs!.map((l, i) => ({ ...l, id: String(i) })) } as Bet;
    expect(legResultChanges([b], b.id, 1, 'lost')[0]!.result).toBe('lost');
    const one = { ...b, legs: b.legs.map((l, i) => (i ? { ...l, result: 'won' as const } : l)) };
    expect(legResultChanges([b], b.id, 1, 'won')[0]!.result).toBe('pending');
    expect(legResultChanges([one], b.id, 0, 'won')[0]!.result).toBe('won');
  });
  it('keeps a leg already won, the notes, the latest game day and a combination’s own price', () => {
    const combo = bet({ id: '4', money: 'hypothetical', type: 'combination', odds: 3, result: 'pending', betText: 'a + b', preAnalysis: 'two', gameDate: '2026-12-21', legs: [leg('a', 2), leg('b', 2)], createdAt: '2026-12-19T12:00:04Z' });
    const p = ok([row({ ...three[0]!, result: 'won', legs: [leg('Blazers ML', 1.58, { result: 'won' })], preAnalysis: 'one' }), row(combo)]);
    expect(p).toMatchObject({ legs: 3, odds: 4.74 });
    expect(p.patch).toMatchObject({ result: 'pending', preAnalysis: 'one\n\ntwo', gameDate: '2026-12-21' });
    expect(p.patch.legs!.map((l) => l.result)).toEqual(['won', 'pending', 'pending']);
  });
  it('says why it cannot', () => {
    expect(error([row(three[0]!), row({ ...three[1]!, money: 'real' })])).toBe('The bets are not in the same money');
    expect(error([row(three[0]!), row({ ...three[1]!, result: 'lost' })])).toContain('Flagg 8 ass is settled');
    expect(error([row(three[0]!), { kind: 'dutch', dutchId: 'd', bets: [three[1]!, three[2]!] }])).toContain('Dutches');
    expect(error([row({ ...three[0]!, pictures: { pre: 1 } }), row({ ...three[1]!, pictures: { post: 1 } })])).toContain('pictures');
  });
  it('or only their picks are copied: the bets stay, notes and labels are not taken', () => {
    const p = joinPlan([row({ ...three[0]!, preAnalysis: 'mine', label: 'x', pictures: { pre: 1 } }), row({ ...three[1]!, pictures: { pre: 1 } })], true);
    expect(p).toMatchObject({ ok: true, kind: 'start', keep: true, into: null, legs: 2, patch: { preAnalysis: '', label: '', odds: 2.72, type: 'combination' } });
    const one = joinPlan([row(three[0]!)], true);
    expect(one).toMatchObject({ ok: true, legs: 1, patch: { type: 'solo', odds: 1.58, betText: 'Blazers ML' } });
  });
  it('keeps the bet with the pictures', () => expect(ok([row(three[0]!), row({ ...three[1]!, pictures: { pre: 1 } })]).into!.id).toBe('2'));
});

describe('adding to a ladder', () => {
  const rung = solo('1', 'Blazers ML', 1.58, { rolloverId: 'l1', ladder: L, stake: 50 });
  it('still playing: one more leg, same stake', () => {
    expect(playingRung([rung])!.id).toBe('1');
    const p = withLeg(rung, { selection: 'Flagg 8 ass', odds: 1.72 });
    expect(p).toMatchObject({ type: 'combination', odds: 2.72, betText: 'Blazers ML + Flagg 8 ass' });
    expect(p.legs).toHaveLength(2);
    expect(ladderLegCount([{ ...rung, ...p } as Bet])).toBe(2);
  });
  it('still playing: ticked bets go on the rung, its stake and goal stay', () => {
    const p = ok([ladderRow([rung]), row(three[1]!), row(three[2]!)]);
    expect(p).toMatchObject({ kind: 'rung', stake: 50, stakeFree: false, odds: 4.46 });
    expect(p.patch.stake).toBeUndefined();
    expect(p.patch.ladder).toEqual(L);
    expect(p.gone).toHaveLength(2);
  });
  it('waiting: ticked bets are the next rung with the whole payout', () => {
    const p = ok([ladderRow([{ ...rung, result: 'won' }]), row(three[1]!)]);
    expect(p).toMatchObject({ kind: 'next', into: null, stake: 79, legs: 1 });
    expect(p.patch).toMatchObject({ type: 'solo', stake: 79, result: 'pending' });
  });
  it('over, or in another money: no', () => {
    expect(error([ladderRow([{ ...rung, result: 'lost' }]), row(three[1]!)])).toBe('That ladder is over');
    expect(error([ladderRow([rung]), row({ ...three[1]!, money: 'real' })])).toContain('money');
  });
});

it('a pending bet can be rung 1; a bet typed as odds only is one leg', () => {
  expect(canBeRungOne(three[0]!)).toBe(true);
  expect(canBeRungOne({ ...three[0]!, result: 'lost' })).toBe(false);
  expect(asLegs(bet({ type: 'combination', legs: [], betText: 'x + y', odds: 3 }))).toMatchObject([{ selection: 'x + y', odds: 3 }]);
});

it('a ladder can start from any pending bet that is in no dutch or ladder, newest first', () => {
  const list = [...three, solo('5', 'won', 2, { result: 'won' }), solo('6', 'split', 2, { dutchId: 'd' }), solo('7', 'rung', 2, { rolloverId: 'l', ladder: L })];
  expect(pendingStarts(list).map((b) => b.id)).toEqual(['3', '2', '1']);
});
