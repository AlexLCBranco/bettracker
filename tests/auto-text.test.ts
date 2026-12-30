// BT-266: a combination's bet text is its legs' selections until another is typed; BT-328: a Solo's is its selection.
import { describe, expect, it } from 'vitest';
import { keepFacts } from '@/lib/facts';
import type { LegFacts } from '@/lib/types';
import { autoText, editPatch, emptyLeg, formFromBet, formToBet, legChanged, newForm, withAutoText, type BetForm, type LegForm } from '@/lib/form';
import { bet, leg } from './helpers';

const row = (selection: string, over: Partial<LegForm> = {}): LegForm => ({ ...emptyLeg('NBA'), selection, odds: '1.5', ...over });
const form = (...legs: LegForm[]): BetForm => ({ ...newForm({ book: 'b', sport: 'NBA', situation: 'pregame', type: 'combination' }), stake: '10', odds: '3', legs });
const saved = (f: BetForm) => {
  const v = formToBet(f);
  if (!v.ok) throw new Error(v.error);
  return v.value.betText;
};

describe('BT-266', () => {
  it('1, 2 and 3 legs, and an empty one between', () => {
    expect(autoText(form(row('Chelsea G')))).toBe('Chelsea G');
    expect(autoText(form(row('Chelsea G'), row('Rockets ML')))).toBe('Chelsea G + Rockets ML');
    const three = form(row('Chelsea G'), emptyLeg('NBA'), row('', { game: 'A vs B' }), row('Rockets ML'), row('Grizzlies ML'));
    expect(autoText(three)).toBe('Chelsea G + Rockets ML + Grizzlies ML');
    expect(saved(three)).toBe('Chelsea G + Rockets ML + Grizzlies ML');
    expect(autoText(form(emptyLeg('NBA')))).toBe('');
  });
  it('it follows the legs; a typed text is kept; emptied, it is automatic again', () => {
    const f = form(row('a'), row('b'));
    const changed = legChanged(f.legs, 1, { selection: 'c' });
    expect(saved({ ...f, legs: changed })).toBe('a + c');
    expect(saved({ ...f, betText: 'mine', legs: changed })).toBe('mine');
    expect(saved({ ...f, betText: ' ', legs: changed })).toBe('a + c');
  });
  it('an ending on a leg never gets in it, so the bet is not put on that part by it', () => {
    expect(autoText(form(row('Shai 12 pts'), row('Jokic 5 ast @4q')))).toBe('Shai 12 pts + Jokic 5 ast');
  });
  it('a saved bet whose text is its legs goes on following them; one with its own does not', () => {
    const b = bet({ type: 'combination', betText: 'Zion 20 pts + Trae 8 ast', legs: [leg({ selection: 'zion 20 pts' }), leg({ selection: 'Trae 8 ast' })] });
    expect(withAutoText(formFromBet(b)).betText).toBe('');
    expect(withAutoText(formFromBet({ ...b, betText: 'my double' })).betText).toBe('my double');
  });
});

describe('BT-328: a Solo', () => {
  const solo = (selection: string, over: Partial<BetForm> = {}): BetForm => ({ ...newForm({ book: 'b', sport: 'NBA', situation: 'pregame', type: 'solo' }), stake: '10', odds: '3', selection, ...over });
  it('its text follows the selection until one is typed', () => {
    expect(saved(solo('Brunson 4 4q pts'))).toBe('Brunson 4 4q pts');
    expect(saved(solo('Brunson 5 4q pts'))).toBe('Brunson 5 4q pts');
    expect(saved(solo('Brunson 5 4q pts', { betText: 'mine' }))).toBe('mine');
    // leg rows left from a combination are not on it
    expect(autoText(solo('a', { legs: [row('b')] }))).toBe('a');
    expect(saved(solo(''))).toBe('');
  });
  it('a saved text that only repeats the selection is automatic again', () => {
    const b = bet({ betText: 'Heat ML', legs: [leg({ selection: 'heat ml' })] });
    expect(withAutoText(formFromBet(b)).betText).toBe('');
    expect(withAutoText(formFromBet({ ...b, betText: 'Heat ML, big' })).betText).toBe('Heat ML, big');
    // quick-added: the pick is in the text only
    expect(withAutoText(formFromBet({ ...b, legs: [leg({ selection: '' })] })).betText).toBe('Heat ML');
  });
  it('an ending on the selection is its part of the game, not words', () => {
    const v = formToBet(solo('Shai 12 pts @4q'));
    expect(v).toMatchObject({ ok: true, value: { betText: 'Shai 12 pts', part: '4q', situation: 'live', legs: [{ selection: 'Shai 12 pts' }] } });
  });
  it('a dutch split keeps its pick on its leg only; any other bet takes the text', () => {
    const edited = (over: Partial<Parameters<typeof bet>[0]>) => {
      const b = bet({ betText: '', legs: [leg({ selection: 'Heat ML' })], ...over });
      const v = formToBet({ ...withAutoText(formFromBet(b)), selection: 'Heat +3' });
      if (!v.ok) throw new Error(v.error);
      return editPatch(b, v.value).betText;
    };
    expect(edited({ dutchId: 'd' })).toBe('');
    expect(edited({})).toBe('Heat +3');
    expect(edited({ dutchId: 'd', betText: 'Heat ML' })).toBe('Heat +3');
  });
  it('the text filled in by an edit is no other pick: what is known of the leg stays', () => {
    const facts = { min: { in: 10, total: 30 } } as unknown as LegFacts;
    const before = bet({ betText: '', legs: [leg({ selection: 'Heat ML', facts })] });
    const { facts: _f, ...sent } = before.legs[0]!;
    void _f;
    expect(keepFacts(before, { ...before, betText: 'Heat ML' }, [sent])[0]!.facts).toEqual(facts);
    expect(keepFacts(before, { ...before, betText: 'Heat +3' }, [sent])[0]!.facts).toBeUndefined();
  });
});
