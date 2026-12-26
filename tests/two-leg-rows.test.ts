// BT-234: a combination starts with two leg rows; an empty one is never saved.
import { describe, expect, it } from 'vitest';
import { blankLeg, emptyLeg, formFromBet, formToBet, legChanged, newForm, onePick, typedLegs, withLegs, withTwoRows, withType, type BetForm } from '@/lib/form';
import { bet, leg } from './helpers';

const D = { book: 'Betano', sport: 'NBA', situation: 'pregame', type: 'solo' } as const;
const form = (over: Partial<BetForm> = {}): BetForm => ({ ...newForm(D, '2026-12-26'), stake: '10', odds: '2', ...over });

describe('BT-234', () => {
  it('Combination: two empty rows, or one next to a typed leg; Solo takes the empty ones off', () => {
    const two = withType(form(), 'combination', 'NBA');
    expect(two.legs).toHaveLength(2);
    expect(two.legs.every(blankLeg)).toBe(true);
    expect(withType(two, 'solo', 'NBA').legs).toEqual([]);
    const typed = { ...two, legs: legChanged(two.legs, 1, { selection: 'Lakers ML' }) };
    const solo = withType(typed, 'solo', 'NBA');
    expect(solo.legs.map((l) => l.selection)).toEqual(['Lakers ML']);
    expect(withType(solo, 'combination', 'NBA').legs.map((l) => l.selection)).toEqual(['Lakers ML', '']);
    // three rows stay three
    const three = { ...two, legs: [...two.legs, emptyLeg('NBA')] };
    expect(withTwoRows(three, 'NBA').legs).toHaveLength(3);
    expect(withTwoRows(form(), 'NBA').legs).toEqual([]);
  });

  it('a row counts as typed for anything put in it, not for the sport it came with', () => {
    const l = emptyLeg('NBA');
    expect(blankLeg(l)).toBe(true);
    expect(blankLeg({ ...l, noBrainer: true, had: '', part: 'full' })).toBe(true);
    for (const patch of [{ sport: 'Football' }, { game: 'a' }, { market: 'a' }, { selection: 'a' }, { odds: '2' }, { actual: '1' }, { result: 'won' as const }, { part: '4q' as const }, { had: '3' }]) expect(blankLeg({ ...l, ...patch }), JSON.stringify(patch)).toBe(false);
    // a saved leg with a sport only is his, not an empty row
    const old = formFromBet(bet({ type: 'combination', legs: [leg({ sport: 'NBA', game: '', selection: '' }), leg({ sport: 'NBA', game: '', selection: '' })] }));
    expect(typedLegs(old.legs)).toHaveLength(2);
  });

  it('empty rows are not saved, and change neither the odds nor the no brainer mark', () => {
    const rows = [{ ...emptyLeg('NBA'), selection: 'A', odds: '1.5', noBrainer: true }, { ...emptyLeg('NBA'), selection: 'B', odds: '2', noBrainer: true }, emptyLeg('NBA')];
    const f = withLegs(form({ type: 'combination', odds: '' }), rows, false);
    expect(f).toMatchObject({ odds: '3', noBrainer: true });
    const v = formToBet(f, '2026-12-26');
    expect(v.ok && v.value.legs.map((l) => l.selection)).toEqual(['A', 'B']);
    const none = withType(form({ betText: 'a + b' }), 'combination', 'NBA');
    expect(formToBet(none, '2026-12-26')).toMatchObject({ ok: true, value: { type: 'combination', legs: [] } });
    expect(onePick(withType(form({ betText: 'a' }), 'combination', 'NBA'))).toBe(true);
    expect(formToBet(withType(form({ betText: 'a' }), 'combination', 'NBA'), '2026-12-26')).toMatchObject({ ok: true, value: { type: 'solo' } });
  });

  it("a leg's sport goes on to the empty rows under it only", () => {
    const rows = [emptyLeg('NBA'), { ...emptyLeg('NBA'), selection: 'A' }, emptyLeg('NBA')];
    const next = legChanged(rows, 0, { sport: 'Football' });
    expect(next.map((l) => l.sport)).toEqual(['Football', 'NBA', 'Football']);
    expect(blankLeg(next[2]!)).toBe(true);
  });

  it('a planned pick is the first leg, and is not left behind as a typed one', () => {
    const f = withType(form({ selection: 'Lakers ML', game: 'Suns @ Lakers', sport: 'NBA' }), 'combination', 'NBA', true);
    expect(f.legs.map((l) => l.selection)).toEqual(['Lakers ML', '']);
    expect(withType(f, 'solo', 'NBA', true).legs).toEqual([]);
  });
});
