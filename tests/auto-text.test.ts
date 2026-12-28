// BT-266: a combination's bet text is its legs' selections until another is typed.
import { describe, expect, it } from 'vitest';
import { autoText, emptyLeg, formFromBet, formToBet, legChanged, newForm, withAutoText, type BetForm, type LegForm } from '@/lib/form';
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
    expect(autoText({ ...form(row('Chelsea G')), type: 'solo' })).toBe('');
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
    expect(withAutoText(formFromBet(bet({ betText: 'Heat ML', legs: [leg({ selection: 'Heat ML' })] }))).betText).toBe('Heat ML');
  });
});
