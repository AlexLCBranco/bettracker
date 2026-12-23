// BT-183: a planned pick from the whiteboard's Angle card, and what the bet placed from it keeps.
import { describe, expect, it } from 'vitest';
import { angleOf, readAngle, readNewPick, withPicks } from '@/lib/angle';
import { duplicateForm, formToBet, newForm } from '@/lib/form';
import { pickForm } from '@/lib/planForm';
import { planMatches, readPlannedBet } from '@/lib/plannedBets';
import { buildExport, parseImport } from '@/lib/transfer';
import type { BetInput, PlannedBet } from '@/lib/types';
import { validateBet } from '@/lib/validate';
import { bet, leg } from './helpers';

const DAY = '2026-12-23';
const board = 'https://gauntlet-home.vercel.app/?game=0022600400';
const full = (over: Partial<PlannedBet> = {}): PlannedBet => ({ id: 'p1', selection: 'Lakers ML', odds: 1.8, date: DAY, createdAt: `${DAY}T12:00:00.000Z`, game: 'Suns @ Lakers', reason: 'Suns on a B2B', choice: 'ML', confidence: 4, board, ...over });
const plain: PlannedBet = { id: 'p2', selection: 'Lakers ML', odds: null, date: DAY, createdAt: `${DAY}T12:00:01.000Z` };
const ANGLE = { pick: 'p1', reason: 'Suns on a B2B', choice: 'ML', board };
const input = (over: Record<string, unknown>): BetInput => {
  const v = validateBet({ stake: 10, odds: 2, result: 'pending', placedDate: DAY, gameDate: DAY, betText: '', legs: [], ...over });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};

describe('the pick', () => {
  it('read with and without the new fields; what does not read is left out', () => {
    expect(readPlannedBet(full())).toEqual(full());
    expect(readPlannedBet(plain)).toEqual(plain);
    expect(readPlannedBet({ ...plain, game: ' ', reason: 3, choice: 'Under', confidence: 9, board: 'javascript:alert(1)' })).toEqual(plain);
  });

  it('from the whiteboard: a value that does not read is refused', () => {
    const { id: _i, createdAt: _c, ...body } = full();
    void _i;
    void _c;
    expect(readNewPick(body)).toEqual({ ok: true, value: body });
    expect(readNewPick({ date: DAY, selection: 'x' })).toEqual({ ok: true, value: { date: DAY, selection: 'x', odds: null } });
    for (const bad of [{ date: '23/12' }, { selection: ' ' }, { odds: '1.8' }, { odds: 1 }, { choice: 'Under' }, { confidence: 6 }, { confidence: '4' }, { board: 'javascript:alert(1)' }, { reason: 'x'.repeat(301) }, { game: 7 }, { stake: 10 }])
      expect(readNewPick({ ...body, ...bad }), JSON.stringify(bad)).toMatchObject({ ok: false });
    for (const bad of [null, [], 'x']) expect(readNewPick(bad)).toMatchObject({ ok: false });
  });

  it('"Place" fills the form with the game and the confidence', () => {
    const v = formToBet({ ...newForm({ book: 'b', sport: 'Basketball', situation: 'pregame', type: 'solo' }), stake: '10', ...pickForm([full()]) });
    expect(v).toMatchObject({ ok: true, value: { confidence: 4, legs: [{ game: 'Suns vs Lakers', selection: 'Lakers ML' }] } }); // the app's one way to write a game
    expect(pickForm([plain])).not.toHaveProperty('confidence');
  });
});

describe('the bet', () => {
  it('keeps reason, choice, board and confidence on a solo, a dutch and a combination', () => {
    const solo = input({ betText: 'lakers ml' });
    expect(withPicks([solo], [full()])).toMatchObject([{ angle: ANGLE, confidence: 4, legs: [{ game: 'Suns @ Lakers' }] }]);
    const split = (selection: string) => input({ dutchId: 'd', legs: [leg({ selection, game: '' })] });
    const dutch = withPicks([split('Lakers -5'), split('Reaves 20+')], [full()]);
    expect(dutch).toMatchObject([{ angle: ANGLE, confidence: 4, legs: [{ game: 'Suns @ Lakers' }] }, { angle: ANGLE, confidence: 4, legs: [{ game: '' }] }]);
    const combo = input({ type: 'combination', legs: [leg({ selection: 'Celtics ML', game: '' }), leg({ selection: 'Lakers ML', game: '' })] });
    expect(withPicks([combo], [full()])).toMatchObject([{ type: 'combination', angle: ANGLE, confidence: 4, legs: [{ game: '' }, { game: 'Suns @ Lakers' }] }]);
  });

  it('its own game and confidence stay; a pick made by hand adds nothing', () => {
    const solo = input({ confidence: 2, legs: [leg({ selection: 'Lakers ML', game: 'PHX @ LAL' })] });
    const [made] = withPicks([solo], [full()]);
    expect(made).toMatchObject({ confidence: 2, legs: solo.legs, angle: ANGLE });
    expect(withPicks([solo], [plain])).toEqual([solo]);
    expect(angleOf(plain)).toBeNull();
  });

  it('kept by an edit and the backup; not by a duplicate', () => {
    const angle = readAngle(ANGLE)!;
    expect(validateBet({ ...bet({ angle }), stake: 20 })).toMatchObject({ ok: true, value: { angle } });
    expect(validateBet(bet())).not.toHaveProperty('value.angle');
    expect(parseImport(JSON.parse(JSON.stringify(buildExport([bet({ angle })], '1.0.0'))))).toMatchObject({ ok: true, bets: [{ input: { angle } }] });
    expect(duplicateForm(bet({ angle }))).not.toHaveProperty('angle');
    for (const bad of [null, 'x', {}, { pick: 'p1' }, { pick: 'a b', reason: 'r' }]) expect(readAngle(bad)).toBeNull();
  });
});

it('the two picks of a "Both" are never joined: a bet takes off the one it looks like', () => {
  const ml = full({ id: 'ml', choice: 'Both' });
  const edge = full({ id: 'edge', choice: 'Both', selection: 'Lakers -5.5' });
  const hits = (...selections: string[]) => planMatches([ml, edge], [{ legs: selections.map((selection) => ({ selection })), betText: '' }], DAY).map((p) => p.id);
  expect(hits('lakers ml')).toEqual(['ml']);
  expect(hits('Lakers -5.5')).toEqual(['edge']);
  expect(hits('Lakers')).toEqual(['ml']);
  expect(hits('Lakers ML', 'Lakers -5.5')).toEqual(['ml', 'edge']);
  // two picks that are not a pair still both come off
  expect(planMatches([plain, full()], [{ legs: [{ selection: 'lakers' }], betText: '' }], DAY)).toHaveLength(2);
});
