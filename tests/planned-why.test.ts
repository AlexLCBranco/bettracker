// BT-291: a planned pick's words on why: kept, shown, and the Pre note of the bet it becomes when that note is empty.
import { describe, expect, it } from 'vitest';
import { angleOf, isAnglePick, pickWhy, withPicks } from '@/lib/angle';
import { newForm } from '@/lib/form';
import { copyLegs } from '@/lib/copyBet';
import { legsOnRung } from '@/lib/ladderLegs';
import { planNote, readPlanned, withPlanNote } from '@/lib/ladderPlan';
import { pickForm } from '@/lib/planForm';
import { plannedDay } from '@/lib/plannedDay';
import { readPlannedBet } from '@/lib/plannedBets';
import { formToBet } from '@/lib/form';
import type { BetInput, PlannedBet } from '@/lib/types';
import { bet } from './helpers';

const pick = (selection: string, over: Partial<PlannedBet> = {}): PlannedBet => ({ id: selection.replace(/\W/g, ''), selection, odds: 1.8, date: '2026-12-28', createdAt: '2026-12-28T12:00:00.000Z', ...over });
const input = (over: Partial<BetInput> = {}): BetInput => {
  const v = formToBet({ ...newForm({ book: '', sport: 'NBA', situation: 'pregame', type: 'solo', money: 'real' }), stake: '10', odds: '2', selection: 'chelsea g', betText: 'chelsea g' });
  if (!v.ok) throw new Error(v.error);
  return { ...v.value, ...over };
};

describe('BT-291: the why of a planned pick', () => {
  it('kept as one line, for the plan and for a ladder; an empty one leaves no field', () => {
    expect(readPlannedBet(pick('chelsea g', { why: '  they score\n late ' }))).toMatchObject({ why: 'they score late' });
    expect(readPlannedBet(pick('chelsea g', { why: ' ' }))).not.toHaveProperty('why');
    expect(readPlanned([pick('chelsea g', { why: 'x'.repeat(400) })])[0]!.why).toHaveLength(300);
  });

  it('one pick: the words as they are; several: a line each, the ones without left out', () => {
    expect(planNote([pick('a', { why: 'because' })])).toBe('because');
    expect(planNote([pick('a', { why: 'because' }), pick('b'), pick('c', { why: 'too' })])).toBe('a: because\nc: too');
    expect(planNote([pick('a')])).toBe('');
  });

  it('placed: in the form’s Pre note; none, the form says nothing of it', () => {
    expect(pickForm([pick('chelsea g', { why: 'they score late' })])).toMatchObject({ preAnalysis: 'they score late' });
    expect(pickForm([pick('chelsea g')])).not.toHaveProperty('preAnalysis');
  });

  it('a note already typed is left alone', () => {
    expect(withPlanNote({ preAnalysis: 'mine' }, 'the plan’s').preAnalysis).toBe('mine');
    expect(withPlanNote({ preAnalysis: ' ' }, 'the plan’s').preAnalysis).toBe('the plan’s');
    const planned = [pick('chelsea g', { why: 'they score late' })];
    expect(withPicks([input()], planned)[0]).toMatchObject({ preAnalysis: 'they score late' });
    expect(withPicks([input({ preAnalysis: 'mine' })], planned)[0]).toMatchObject({ preAnalysis: 'mine' });
    // it makes no angle bet of it
    expect(withPicks([input()], planned)[0]!.angle ?? null).toBeNull();
    // a dutch's goes on the dutch, not on each split
    expect(withPicks([input({ dutchId: 'd' })], planned)[0]!.preAnalysis).toBe('');
  });

  it('a leg on the rung being played: the rung’s note, when it has none', () => {
    const rung = (preAnalysis: string) => bet({ id: 'r', rolloverId: 'l', ladder: { goalRungs: null, goalAmount: null, taken: false }, betText: 'Celtics ML', result: 'pending', preAnalysis });
    const legs = copyLegs({ kind: 'planned', pick: pick('chelsea g', { why: 'they score late' }) }).map((l) => ({ ...l, odds: l.odds! }));
    const patch = (note: string) => {
      const on = legsOnRung([rung(note)], legs);
      if (!on.ok) throw new Error(on.error);
      return on.patches[0]!.patch;
    };
    expect(patch('')).toMatchObject({ preAnalysis: 'chelsea g: they score late' });
    expect(patch('mine')).not.toHaveProperty('preAnalysis');
  });

  it('an angle pick’s words are its reason, and stay out of the note', () => {
    const angle = pick('Lakers ML', { reason: 'B2B', choice: 'ML' });
    expect([isAnglePick(angle), pickWhy(angle)]).toEqual([true, 'B2B']);
    expect([isAnglePick(pick('x', { why: 'w' })), pickWhy(pick('x', { why: 'w' }))]).toEqual([false, 'w']);
    expect(angleOf(pick('x', { why: 'w' }))).toBeNull();
    expect(pickForm([angle])).not.toHaveProperty('preAnalysis');
  });

  it('in the whiteboard’s answer, whichever pick it is', () => {
    const picks = [pick('a', { why: 'w' }), pick('b', { reason: 'B2B' }), pick('c')];
    expect(plannedDay('2026-12-28', '2026-12-28', { planned: picks, left: [], bets: new Set(), skipped: [] }).picks.map((p) => p.reason)).toEqual(['w', 'B2B', '']);
  });
});
