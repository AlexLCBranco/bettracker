// BT-231: a dutch's part of the game is set once and goes on every split; one set by hand or typed on a split stays its own.
import { describe, expect, it } from 'vitest';
import { cutDraftParts, draftPart, draftToBets, duplicateDutchDraft, editDutchDraft, newDutchDraft, planDutchEdit, type DutchDraft } from '@/lib/dutch';
import { dutchOnRung } from '@/lib/ladderDutch';
import type { Bet, BetInput } from '@/lib/types';
import { bet, leg } from './helpers';

const TODAY = '2026-12-26';
const draft = (texts: string[], shared: string[] = []): DutchDraft =>
  newDutchDraft(texts.map((selection) => ({ selection, odds: 3, stake: 10 })), { sport: 'NBA', situation: 'live' }, TODAY, shared.map((selection) => ({ selection, odds: 1.5 })));
const made = (d: DutchDraft): BetInput[] => {
  const r = draftToBets(d, 'X', 'd', TODAY);
  if (!r.ok) throw new Error(r.error);
  return r.value;
};
const saved = (d: DutchDraft): Bet[] => made(d).map((v, i) => bet({ ...v, id: `s${i}`, legs: v.legs.map((l) => leg(l)) }));
const setLeg = (d: DutchDraft, i: number, over: object): DutchDraft => ({ ...d, rows: d.rows.map((r, j) => (j === i ? { ...r, legs: r.legs.map((l) => ({ ...l, ...over })) } : r)) });
const parts = (bets: { part?: string }[]) => bets.map((b) => b.part);
const two = () => draft(['Reaves 4 ass', 'Grimes 4 ass']);

describe('one pick for every split', () => {
  it('fills every split, on the bet and its leg', () => {
    const bets = made({ ...two(), part: '2h' });
    expect(bets.map((b) => [b.part, b.legs[0]!.part])).toEqual([['2h', '2h'], ['2h', '2h']]);
    expect(parts(made(two()))).toEqual(['full', 'full']);
    expect(made({ ...two(), part: 'more', timeLeft: '5 min left in 3q' }).map((b) => b.timeLeft)).toEqual(['5 min left in 3Q', '5 min left in 3Q']);
  });
  it('leaves a split changed by hand as it is, whatever is picked on top later', () => {
    const d = setLeg({ ...two(), part: '2h' }, 1, { part: '4q' });
    expect(parts(made(d))).toEqual(['2h', '4q']);
    expect(parts(made({ ...d, part: '1h' }))).toEqual(['1h', '4q']);
    expect(parts(made(setLeg({ ...two(), part: '2h' }, 1, { part: 'full' })))).toEqual(['2h', 'full']);
  });
  it('is not a shared leg’s, which can have its own', () => {
    const d = { ...draft(['A 5 pts', 'B 5 pts'], ['Celtics W']), part: '2h' as const };
    expect(made(d).map((b) => [b.part, ...b.legs.map((l) => l.part)])).toEqual([['full', '2h', 'full'], ['full', '2h', 'full']]);
    const all = made({ ...d, shared: [{ ...d.shared[0]!, part: '2h' }] });
    expect(all.map((b) => [b.part, ...b.legs.map((l) => l.part)])).toEqual([['2h', '2h', '2h'], ['2h', '2h', '2h']]);
  });
});

describe('typed on a selection', () => {
  it('"@4q had 26" is that split’s own', () => {
    const d = cutDraftParts({ ...draft(['Reaves 4 ass @4q had 6', 'Grimes 4 ass']), part: '2h' });
    expect(d.rows.map((r) => [r.selection, r.legs[0]!.selection, draftPart(d, r.legs[0]!).part, r.legs[0]!.had])).toEqual([['Reaves 4 ass', 'Reaves 4 ass', '4q', '6'], ['Grimes 4 ass', 'Grimes 4 ass', '2h', undefined]]);
    expect(made(d).map((b) => [b.part, b.had])).toEqual([['4q', 6], ['2h', null]]);
  });
  it('the same on every split is the dutch’s', () => {
    const d = cutDraftParts(draft(['Reaves 4 ass @2h', 'Grimes 4 ass @2h']));
    expect([d.part, ...d.rows.map((r) => r.legs[0]!.part)]).toEqual(['2h', undefined, undefined]);
  });
  it('nothing typed: the same draft', () => {
    const d = two();
    expect(cutDraftParts(d)).toBe(d);
  });
  it('a count that is no number is refused, but not on the full game, where there is no box', () => {
    const d = setLeg(two(), 0, { had: 'lots' });
    expect(draftToBets({ ...d, part: '2h' }, 'X', 'd', TODAY)).toMatchObject({ ok: false });
    expect(made(d)[0]!.had).toBeNull();
  });
});

describe('a logged dutch', () => {
  const back = (d: DutchDraft) => editDutchDraft(saved(d));
  it('opens on the part its splits share, the odd one out on its own, with its count', () => {
    const d = back(setLeg({ ...draft(['A 1 pts', 'B 1 pts', 'C 1 pts']), part: '2h' }, 0, { part: '4q', had: '3' }));
    expect([d.part, ...d.rows.map((r) => [r.legs[0]!.part, r.legs[0]!.had])]).toEqual(['2h', ['4q', '3'], [undefined, undefined], [undefined, undefined]]);
  });
  it('saved untouched it stays the same, and it can go back to the full game', () => {
    const bets = saved(setLeg({ ...two(), part: '2h' }, 1, { part: '4q', had: '3' }));
    const plan = (d: DutchDraft) => {
      const r = planDutchEdit(d, bets, 'X', 'd', TODAY);
      if (!r.ok) throw new Error(r.error);
      return r.plan.updates.map((u) => [u.patch.part, u.patch.had]);
    };
    expect(plan(editDutchDraft(bets))).toEqual([['2h', null], ['4q', 3]]);
    expect(plan({ ...editDutchDraft(bets), part: 'full' })).toEqual([['full', null], ['4q', 3]]);
  });
  it('a combination marked as a whole in the bet form keeps its mark', () => {
    const bets = ['A', 'B'].map((x) => bet({ id: x, dutchId: 'd', type: 'combination', part: '2h', betText: `${x} + Z`, legs: [leg({ selection: x }), leg({ selection: 'Z' })] }));
    expect(parts(made(editDutchDraft(bets)))).toEqual(['2h', '2h']);
  });
  it('a duplicate is on the same part', () => {
    expect(duplicateDutchDraft(saved({ ...two(), part: '2h' }), TODAY).part).toBe('2h');
  });
});

it('on a rung being played the part is on the split’s leg, not on the whole rung', () => {
  const [x] = dutchOnRung(bet({ betText: 'Lakers ml', odds: 2 }), made({ ...two(), part: '2h' }), [3, 3]);
  expect([x!.part, ...x!.legs.map((l) => l.part ?? 'full')]).toEqual(['full', 'full', '2h']);
});
