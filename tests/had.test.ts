// BT-207: "Had coming in": the game total a bet on part of a game needed, and the final number read as the part's or the game's.
import { describe, expect, it } from 'vitest';
import { knownLegResults, planActuals, soloSettle } from '@/lib/actuals';
import { copyLegs, copyOf } from '@/lib/copyBet';
import { draftToBets, editDutchDraft, planDutchEdit, type DutchDraft } from '@/lib/dutch';
import { formFromBet, formToBet, newForm, onePick } from '@/lib/form';
import { applyGames, gameFields } from '@/lib/games';
import { countsOf, gameLine, hadText, otherCount } from '@/lib/had';
import { lineReport } from '@/lib/lineHits';
import { cutPartEnding } from '@/lib/part';
import { parseQuickAdd } from '@/lib/quickadd';
import { buildExport, parseImport, toCSV } from '@/lib/transfer';
import { validateBet } from '@/lib/validate';
import { bet, leg } from './helpers';

const q4 = { part: '4q', had: 26 } as const;

describe('the game total', () => {
  it('is the part’s line plus what he had', () => {
    expect(gameLine('Acuff 4 4q pts', q4)).toEqual({ side: 'over', needed: 30 });
    expect(gameLine('Acuff 8 more pts', { part: 'more', had: 14 })).toEqual({ side: 'over', needed: 22 });
    expect(gameLine('Acuff 8 more', { part: 'more', had: 14 })).toEqual({ side: 'over', needed: 22 });
    expect(gameLine('Acuff over 3.5 4q pts', q4)).toEqual({ side: 'over', needed: 30 });
    expect(gameLine('Acuff 30 pts', {})).toEqual({ side: 'over', needed: 30 });
  });
  it('is not known without the count or a line', () => {
    expect(gameLine('Acuff 4 4q pts', { part: '4q' })).toBeNull();
    expect(gameLine('Acuff 8 more pts', {})).toBeNull();
    expect(gameLine('Kings to win the 4q', q4)).toBeNull();
  });
  it('is said in grey after the pick', () => {
    expect(hadText('Acuff 4 4q pts', q4)).toBe('had 26 → needs 30');
    expect(hadText('Acuff 4 4q pts', { part: '4q', had: 0 })).toBe('had 0 → needs 4');
    expect(hadText('Acuff under 4.5 4q pts', q4)).toBe('had 26 → needs 30 or fewer');
    expect(hadText('Kings 4q', q4)).toBe('had 26');
    expect(hadText('Acuff 4 4q pts', { part: '4q', had: null })).toBe('');
    expect(hadText('Acuff 30 pts', { part: 'full', had: 26 })).toBe('');
  });
});

describe('the final number', () => {
  const on = (actual: string, over = {}) => ({ selection: 'Acuff 4 4q pts', actual, ...q4, ...over });
  it('is the part’s, or the game’s with "total"', () => {
    expect(countsOf(on('2'))).toEqual({ part: 2, game: 28 });
    expect(countsOf(on('28 total'))).toEqual({ part: 2, game: 28 });
    expect(countsOf(on('2', { had: null }))).toEqual({ part: 2, game: null });
    expect(countsOf(on(''))).toBeNull();
    expect(countsOf({ selection: 'Acuff 30 pts', actual: '28' })).toEqual({ part: 28, game: 28 });
  });
  it('typed before the count was filled, it is the game’s when only that fits the result', () => {
    expect(countsOf(on('28', { result: 'lost' }))).toEqual({ part: 2, game: 28 });
    expect(countsOf(on('5', { had: 2, result: 'won' }))).toEqual({ part: 5, game: 7 });
  });
  it('says the other one', () => {
    expect(otherCount(on('2'))).toBe('28 in the game');
    expect(otherCount(on('28 total'))).toBe('2 in the 4Q');
    expect(otherCount(on('2', { had: null }))).toBe('');
  });
  it('settles by the part’s number', () => {
    expect(soloSettle('Acuff 4 4q pts', '28 total', 'pending', q4)).toBe('lost');
    expect(soloSettle('Acuff 4 4q pts', '4', 'pending', q4)).toBe('won');
    expect(soloSettle('Acuff 8 more pts', '9', 'pending', { part: 'more', had: 14 })).toBe('won');
    expect(soloSettle('Acuff 8 more pts', '9', 'pending', { part: 'more' })).toBeNull();
    const b = bet({ type: 'combination', result: 'lost', legs: [leg({ selection: 'Acuff 4 4q pts', ...q4, actual: '28 total' }), leg({ selection: 'Kings ML' })] });
    expect(knownLegResults(b)[0]).toBe('lost');
  });
  it('counts a near miss on the part’s number', () => {
    const miss = bet({ result: 'lost', legs: [leg({ selection: 'Acuff 4 4q pts', ...q4, actual: '29 total', result: 'lost' })] });
    expect(lineReport([miss]).missedBy1).toHaveLength(1);
  });
});

describe('where it is kept', () => {
  const raw = (over: Record<string, unknown>) => {
    const v = validateBet({ stake: 10, odds: 2, result: 'pending', placedDate: '2026-12-10', betText: 'Acuff 4 4q pts', ...over });
    if (!v.ok) throw new Error(v.error);
    return v.value;
  };
  it('on a solo and its leg; never on a full game, never on a whole combination', () => {
    expect(raw({ part: '4q', had: 26 })).toMatchObject({ had: 26, legs: [{ had: 26 }] });
    expect(raw({ had: 26 }).had).toBeNull();
    expect(raw({ had: 26 }).legs[0]).not.toHaveProperty('had');
    expect(raw({ part: '4q', had: -1 }).had).toBeNull();
    const combo = raw({ type: 'combination', part: '4q', had: 5, legs: [{ selection: 'a', part: '4q', had: 26 }, { selection: 'b', had: 3 }] });
    expect(combo.had).toBeNull();
    expect(combo.legs.map((l) => l.had)).toEqual([26, undefined]);
  });
  it('typed at the end of a text: quick add, a dutch, the Betting Tool', () => {
    expect(cutPartEnding('Acuff 4 pts @4q had 26')).toEqual({ text: 'Acuff 4 pts', part: '4q', timeLeft: '', had: 26 });
    expect(cutPartEnding('Acuff 8 more pts @more 5 min left in 3q had 14')).toEqual({ text: 'Acuff 8 more pts', part: 'more', timeLeft: '5 min left in 3Q', had: 14 });
    expect(cutPartEnding('Acuff 8 more pts @more had 14')).toEqual({ text: 'Acuff 8 more pts', part: 'more', timeLeft: '', had: 14 });
    expect(cutPartEnding('Acuff 4 pts @4q')).toEqual({ text: 'Acuff 4 pts', part: '4q', timeLeft: '' });
    expect(parseQuickAdd('100 @1.37 Acuff 4 4q pts @4q had 26')).toMatchObject({ ok: true, stake: 100, odds: 1.37, betText: 'Acuff 4 4q pts', part: '4q', had: 26 });
  });
  it('a dutch keeps it, also when the dutch is edited', () => {
    const row = (selection: string, betId?: string) => ({ selection, legs: [{ selection, odds: 2, game: 'A @ B', market: 'Points' }], odds: 2, stake: 10, book: 'X', ...(betId ? { betId } : {}) });
    const draft = { rows: [row('Acuff 4 4q pts @4q had 26'), row('Kings ML')], shared: [], sport: 'NBA', games: ['A @ B'], markets: ['Points'], placedDate: '10/12/2026', gameDate: '10/12/2026', situation: 'live', money: 'real' } as unknown as DutchDraft;
    const made = draftToBets(draft, 'X', 'd1');
    if (!made.ok) throw new Error(made.error);
    expect(made.value[0]).toMatchObject({ part: '4q', had: 26, legs: [{ selection: 'Acuff 4 4q pts', had: 26 }] });
    const saved = made.value.map((v, i) => bet({ ...v, id: `s${i}`, legs: v.legs.map((l) => leg(l)) }));
    const again = planDutchEdit(editDutchDraft(saved), saved, 'X', 'd1');
    if (!again.ok) throw new Error(again.error);
    expect(again.plan.updates[0]!.patch).toMatchObject({ part: '4q', had: 26 });
    // BT-231: the form has the part now, so it can be set back to the full game
    const back = editDutchDraft(saved);
    const other = planDutchEdit({ ...back, part: 'full', rows: back.rows.map((r) => ({ ...r, legs: r.legs.map((l) => ({ ...l, part: undefined })) })) }, saved, 'X', 'd1');
    if (!other.ok) throw new Error(other.error);
    expect(other.plan.updates[0]!.patch).toMatchObject({ part: 'full', had: null });
  });
  const solo = bet({ betText: 'Acuff 4 4q pts', ...q4, legs: [leg({ selection: 'Acuff 4 4q pts', ...q4 })] });
  const combo = bet({ type: 'combination', betText: '', legs: [leg({ selection: 'Acuff 4 4q pts', ...q4, game: '' }), leg({ selection: 'Kings ML', game: '' })] });
  it('the form keeps it, and refuses what is no number', () => {
    expect(formToBet(formFromBet(solo))).toMatchObject({ ok: true, value: { had: 26 } });
    expect(formToBet(formFromBet(combo))).toMatchObject({ ok: true, value: { legs: [{ had: 26 }, {}] } });
    const f = { ...newForm({ book: 'X', sport: 'NBA', situation: 'live', type: 'solo' }), stake: '10', odds: '2', betText: 'a' };
    expect(formToBet({ ...f, part: '4q', had: 'lots' }).ok).toBe(false);
    expect(formToBet({ ...f, part: 'full', had: 'lots' })).toMatchObject({ ok: true, value: { had: null } });
    expect(formToBet({ ...f, part: '4q', had: '' })).toMatchObject({ ok: true, value: { had: null } });
  });
  it('a "combination" with no legs is saved as a solo, so it has the box too', () => {
    const f = { ...newForm({ book: 'X', sport: 'NBA', situation: 'live', type: 'combination' }), stake: '10', odds: '2', betText: 'Acuff 4 4q pts', part: '4q', had: '26' } as const;
    expect(onePick(f)).toBe(true);
    expect(formToBet(f)).toMatchObject({ ok: true, value: { type: 'solo', had: 26 } });
    expect(onePick({ ...f, betText: 'a + b' })).toBe(false);
  });
  it('the copy carries it, as a form and as legs', () => {
    expect(copyOf({ kind: 'pending', bet: solo })).toMatchObject({ part: '4q', had: '26' });
    expect(copyLegs({ kind: 'pending', bet: combo })[0]).toMatchObject({ part: '4q', had: 26 });
  });
  it('typing what happened, or the game, on a leg keeps its part and count', () => {
    expect(planActuals([combo], { legs: [{ betId: combo.id, index: 0, actual: '2' }] })[0]!.patch.legs![0]).toMatchObject({ part: '4q', had: 26, actual: '2', result: 'lost' });
    const fields = gameFields([combo])!;
    expect(applyGames([combo], fields, ['Kings vs Mavericks'])[0]!.patch.legs![0]).toMatchObject({ part: '4q', had: 26, game: 'Kings vs Mavericks' });
  });
  it('the CSV and the backup have it', () => {
    const lines = toCSV([solo, combo]).split('\r\n');
    expect(lines[0]!.endsWith(',had,label_reasons,min_in')).toBe(true);
    expect(lines[1]!.endsWith(',26,,')).toBe(true);
    expect(lines[2]!.endsWith(',26 | ,,')).toBe(true);
    const back = parseImport(JSON.parse(JSON.stringify(buildExport([solo, combo], '1.0.0'))));
    if (!back.ok) throw new Error('import refused');
    expect(back.bets.map((b) => [b.input.had, b.input.legs[0]!.had])).toEqual([[26, 26], [null, 26]]);
  });
});
