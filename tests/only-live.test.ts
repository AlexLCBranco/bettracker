// BT-254: a bet on a part of the game that is only there once the game is on is live, whatever made it.
import { describe, expect, it } from 'vitest';
import { draftOnlyLive, draftToBets, newDutchDraft } from '@/lib/dutch';
import { emptyLeg, formOnlyLive, formToBet, newForm, type BetForm } from '@/lib/form';
import { editLive, madeLive, onlyLive, wrongPregame } from '@/lib/onlyLive';
import { PARTS } from '@/lib/part';
import { bet, leg } from './helpers';

const form = (over: Partial<BetForm>): BetForm => ({ ...newForm({ book: 'b', sport: 'NBA', situation: 'pregame', type: 'solo', money: 'real' }), stake: '10', odds: '2', betText: 'x', ...over });
const saved = (over: Partial<BetForm>) => {
  const v = formToBet(form(over));
  if (!v.ok) throw new Error(v.error);
  return v.value.situation;
};

describe('BT-254: the rule', () => {
  it('for every part', () => {
    expect(PARTS.filter((part) => onlyLive({ part }))).toEqual(['2h', '2q', '3q', '4q', 'ot', 'et', 'more']);
    expect(onlyLive({})).toBe(false);
    for (const part of PARTS) {
      expect(saved({ part }), part).toBe(onlyLive({ part }) ? 'live' : 'pregame');
      expect(saved({ part, situation: 'live' }), part).toBe('live');
    }
  });

  it('a combination with one "More" leg is live; an ending still typed counts', () => {
    const legs = [{ ...emptyLeg('NBA'), selection: 'a', odds: '1.5' }, { ...emptyLeg('NBA'), selection: 'b', odds: '1.5' }];
    expect(saved({ type: 'combination', legs })).toBe('pregame');
    expect(saved({ type: 'combination', legs: [legs[0]!, { ...legs[1]!, part: 'more' }] })).toBe('live');
    expect(formOnlyLive(form({ betText: 'Shai 12 pts @4q' }))).toBe(true);
    expect(formOnlyLive(form({ betText: 'Shai 12 pts @1q' }))).toBe(false);
    // rows hidden behind "Solo" say nothing
    expect(saved({ type: 'solo', legs: [{ ...legs[0]!, part: '4q' }] })).toBe('pregame');
  });

  it('a dutch with one split on it is live as a whole', () => {
    const d = newDutchDraft([{ selection: 'a', odds: 2, stake: 10 }, { selection: 'b', odds: 3, stake: 10 }], { sport: 'NBA', situation: 'pregame' });
    const made = (x: typeof d) => {
      const v = draftToBets({ ...x, games: ['A @ B'], markets: ['Points'] }, 'b', 'd');
      if (!v.ok) throw new Error(v.error);
      return v.value.map((b) => b.situation);
    };
    expect(made(d)).toEqual(['pregame', 'pregame']);
    expect(made({ ...d, part: '3q' })).toEqual(['live', 'live']);
    const one = { ...d, rows: [d.rows[0]!, { ...d.rows[1]!, legs: [{ selection: 'b', odds: 3, part: 'ot' as const }] }] };
    expect(draftOnlyLive(one)).toBe(true);
    expect(made(one)).toEqual(['live', 'live']);
  });

  it('an edit that puts it there makes it live; an old one is left for "Fix old bets"', () => {
    const pre = bet({ situation: 'pregame' });
    expect(editLive(pre, { part: '4q' })).toEqual({ part: '4q', situation: 'live' });
    expect(editLive(pre, { part: '1h' })).toEqual({ part: '1h' });
    expect(editLive(pre, { legs: [leg({ part: '2h' })] }).situation).toBe('live');
    const old = bet({ situation: 'pregame', part: 'more' });
    expect(editLive(old, { result: 'won' })).toEqual({ result: 'won' });
    expect(wrongPregame([pre, old, bet({ situation: 'live', part: 'more' })])).toEqual([old]);
    expect(madeLive(old).situation).toBe('live');
    expect(madeLive(pre)).toBe(pre);
  });
});
