// BT-353: the forms read the part of the game and the result of a pick already settled by themselves.
import { describe, expect, it } from 'vitest';
import { teamIndex } from '@/lib/boxScore';
import { draftToBets, duplicateDutchDraft, newDutchDraft, type DutchDraft } from '@/lib/dutch';
import { setCopiedLegResult, setSplitResult } from '@/lib/dutchCopy';
import { duplicateForm, emptyLeg, formFromBet, formOnlyLive, formToBet, newForm, withSoloEnding, type BetForm } from '@/lib/form';
import { draftKnown, formPicks, knownResults, openedPicks, pickedPart, withDraftKnown, withDraftParts, withKnown, withParts } from '@/lib/formReads';
import type { Bet, Leg, Result } from '@/lib/types';
import { bet, leg } from './helpers';

const teams = teamIndex();
const D = { book: 'Betano', sport: 'NBA', situation: 'pregame' as const, type: 'solo' as const };
const day = { gameDate: '2026-12-30', placedDate: '2026-12-30' };
const nba = { sport: 'NBA', game: '76ers vs Suns' };
const maxey = { ...nba, market: '2h ass', selection: 'Maxey 3 2h ass' };
const form = (over: Partial<BetForm> = {}): BetForm => ({ ...newForm(D, '2026-12-30'), stake: '10', odds: '2', ...maxey, ...over });
const one = (l: Partial<Leg>, over: Partial<Bet> = {}) => bet({ betText: '', ...day, ...over, legs: [leg({ ...maxey, ...l })] });
const read = (f: BetForm, bets: Bet[]) => {
  const parts = withParts(f);
  return withKnown(parts, knownResults([formPicks(parts)!], bets, teams)[0]!);
};

describe('part of the game', () => {
  it('follows the selection and the market of a solo and of each leg, and makes the bet live', () => {
    expect(withParts(form()).part).toBe('2h');
    expect(withParts(form({ selection: 'Maxey 3 ass' })).part).toBe('2h');
    expect(withParts(form({ selection: 'Maxey 3 ass', market: 'ass' })).part ?? 'full').toBe('full');
    expect(formOnlyLive(withParts(form()))).toBe(true);
    const legs = [{ ...emptyLeg('NBA'), selection: 'Shai 5 1q pts' }, { ...emptyLeg('NBA'), selection: 'Jokic 5 more pts (5 min left in 3q)' }, { ...emptyLeg('NBA'), selection: 'Luka 30 pts' }];
    expect(withParts(form({ type: 'combination', legs })).legs.map((l) => [l.part ?? 'full', l.timeLeft ?? ''])).toEqual([['1q', ''], ['more', '5 min left in 3Q'], ['full', '']]);
  });
  it('a part clicked stays, Full game too; an "@" ending wins; two parts say nothing', () => {
    expect(withParts(form({ part: '4q', partHeld: true })).part).toBe('4q');
    expect(withParts(form({ part: 'full', partHeld: true })).part).toBe('full');
    expect(withParts(withSoloEnding(form({ selection: 'Maxey 3 2h ass @full' }))).part).toBe('full');
    expect(withParts(form({ selection: 'Maxey 3 1q ass' })).part ?? 'full').toBe('full');
  });
  it('a saved bet opened to edit is as it was until its pick is changed', () => {
    const f = formFromBet(one({}));
    expect(withParts(f, openedPicks(f)).part).toBe('full');
    expect(withParts({ ...f, selection: 'Maxey 4 2h ass' }, openedPicks(f)).part).toBe('2h');
  });
});

describe('the result of the same pick', () => {
  const won = one({ actual: '5' }, { result: 'won' });
  it('is filled in with what happened, however it is written', () => {
    expect(read(form(), [won]).form).toMatchObject({ result: 'won', actual: '5', part: '2h' });
    expect(read(form({ selection: 'Maxey 3+ assists', market: '', part: '2h' }), [won]).form.result).toBe('won');
    expect(read(form(), [one({}, { result: 'void', part: '2h' })]).form.result).toBe('void');
  });
  it('not from another line, part, day or game, nor a pending bet', () => {
    for (const b of [one({ selection: 'Maxey 4 2h ass' }, { result: 'won' }), one({ selection: 'Maxey 3 ass', market: 'ass' }, { result: 'won' }), one({}, { result: 'won', gameDate: '2026-12-29' }), one({ game: 'Lakers vs Heat' }, { result: 'won' }), one({})]) expect(read(form(), [b]).form.result).toBe('pending');
  });
  it('not from a cash-out, a half, an early lead, or two that disagree', () => {
    for (const result of ['cash-out', 'half-won', 'half-lost'] as Result[]) expect(read(form(), [one({}, { result, cashout: 5 })]).form.result).toBe('pending');
    const ml = { market: 'ML', selection: 'Suns ML' };
    expect(read(form(ml), [one({ ...ml, facts: { lead: true } } as Partial<Leg>, { result: 'won' })]).form.result).toBe('pending');
    expect(read(form(), [won, one({}, { result: 'lost' })]).form.result).toBe('pending');
    // a cash-out beside a win does not stop it
    expect(read(form(), [won, one({}, { result: 'cash-out', cashout: 5 })]).form.result).toBe('won');
  });
  it('the box set by hand wins, and so does what happened', () => {
    expect(read(form({ result: 'pending', resultHeld: true }), [won]).form).toMatchObject({ result: 'pending', actual: '' });
    expect(read(form({ result: 'lost', resultHeld: true }), [won]).form.result).toBe('lost');
    expect(read(form({ actual: '6', actualHeld: true }), [won]).form).toMatchObject({ result: 'won', actual: '6' });
    expect(read(form({ actual: '', actualHeld: true }), [won]).form.actual).toBe('');
  });
  it('what happened is left empty when his bets say different numbers', () => {
    expect(read(form(), [won, one({ actual: '6' }, { result: 'won' })]).form).toMatchObject({ result: 'won', actual: '' });
  });
  it('a combination: each leg, and the bet by its legs', () => {
    const shai = { ...nba, game: 'Thunder vs Heat', market: 'pts', selection: 'Shai 30 pts' };
    const f = form({ type: 'combination', odds: '4', legs: [{ ...emptyLeg('NBA'), ...maxey, odds: '2' }, { ...emptyLeg('NBA'), ...shai, odds: '2' }] });
    expect(read(f, [won]).form).toMatchObject({ result: 'pending', legs: [{ result: 'won' }, { result: 'pending' }] });
    expect(read(f, [won, one(shai, { result: 'lost' })]).form.result).toBe('lost');
    expect(read(f, [won, one(shai, { result: 'won' })]).form.result).toBe('won');
    // a leg's box set by hand counts too
    const hand = { ...f, legs: [{ ...f.legs[0]!, result: 'lost' as Result, resultHeld: true }, f.legs[1]!] };
    expect(read(hand, [won]).form.result).toBe('lost');
    // a void leg's price comes off, unless the total was typed
    const voided = one(shai, { result: 'void' });
    expect(read(f, [won, voided])).toMatchObject({ full: 4, form: { odds: '2', result: 'won' } });
    expect(read({ ...f, odds: '1.9', oddsHeld: true }, [won, voided])).toMatchObject({ full: null, form: { odds: '1.9' } });
  });
  it('the owner\'s case: a settled bet duplicated is saved settled, on its own night', () => {
    const v = formToBet(read(duplicateForm(won, '2026-12-31'), [won]).form);
    expect(v).toMatchObject({ ok: true, value: { result: 'won', part: '2h', situation: 'live', ...day, legs: [{ actual: '5' }] } });
  });
});

describe('a dutch', () => {
  const draft = (a: string, b: string, over: Partial<DutchDraft> = {}): DutchDraft => ({ ...newDutchDraft([{ selection: a, odds: 3, stake: 50 }, { selection: b, odds: 3, stake: 50 }], { sport: 'NBA', situation: 'pregame' }, '2026-12-30'), games: [nba.game], ...over });
  const parts = (d: DutchDraft) => [d.part ?? 'full', ...d.rows.map((r) => r.legs[0]!.part ?? null)];
  it('one part on every split is the dutch\'s, else each has its own; a click wins', () => {
    expect(parts(withDraftParts(draft('Maxey 3 2h ass', 'Booker 4 2h ass'), true))).toEqual(['2h', null, null]);
    expect(parts(withDraftParts(draft('Maxey 3 2h ass', 'Booker 4 ass'), true))).toEqual(['full', '2h', null]);
    expect(parts(withDraftParts(draft('Maxey 3 ass', 'Booker 4 ass', { markets: ['2h ass'] }), false))).toEqual(['2h', null, null]);
    expect(parts(withDraftParts(draft('Maxey 3 2h ass', 'Booker 4 2h ass', { partHeld: true }), true))).toEqual(['full', null, null]);
    expect(parts(withDraftParts(draft('Maxey 3 2h ass', 'Booker 4 2h ass', { part: '1h' }), true))).toEqual(['1h', null, null]);
  });
  it('one split set to Full game by hand stays there', () => {
    const typed = draft('Maxey 3 2h ass', 'Booker 4 ass');
    const shown = withDraftParts(typed, true);
    const row = { ...typed.rows[0]!, legs: [{ ...typed.rows[0]!.legs[0]!, ...pickedPart(typed, shown, shown.rows[0]!.legs[0]!, '', 'full', false) }] };
    expect(parts(withDraftParts({ ...typed, rows: [row, typed.rows[1]!] }, true))).toEqual(['full', 'full', null]);
  });
  const settle = (d: DutchDraft, bets: Bet[]) => withDraftKnown(d, draftKnown(d, bets, teams));
  it('each split takes the result of its pick; a box set by hand wins', () => {
    const bets = [one({ actual: '5' }, { result: 'won' })];
    const typed = withDraftParts(draft('Maxey 3 2h ass', 'Booker 4 2h ass'), true);
    expect(settle(typed, bets).rows.map((r) => [r.result ?? 'pending', r.legs[0]!.actual])).toEqual([['won', '5'], ['pending', undefined]]);
    expect(settle(setSplitResult(typed, 0, 'lost'), bets).rows[0]!.result).toBe('lost');
    const v = draftToBets(settle(setSplitResult(typed, 1, 'lost'), bets), 'B', 'd');
    expect(v.ok && v.value.map((b) => b.result)).toEqual(['won', 'lost']);
  });
  it('a leg set by hand beside one filled in: the split goes by both', () => {
    const typed = draft('Maxey 3 2h ass + Shai 30 pts', 'Booker 4 2h ass');
    typed.rows[0]!.legs = [{ selection: 'Maxey 3 2h ass', odds: 2 }, { selection: 'Shai 30 pts', odds: 1.5 }];
    const bets = [one({}, { result: 'won' })];
    expect(settle(withDraftParts(typed, true), bets).rows[0]!.result).toBe('pending');
    expect(settle(withDraftParts(setCopiedLegResult(typed, 0, 1, 'won'), true), bets).rows[0]!.result).toBe('won');
  });
  it('a settled dutch duplicated brings results, what happened and dates; one still open only what is over', () => {
    const splits = [one({ actual: '5' }, { dutchId: 'd', result: 'won' }), one({ selection: 'Booker 4 2h ass' }, { dutchId: 'd', result: 'lost' })];
    const d = duplicateDutchDraft(splits, '2026-12-31');
    expect([d.placedDate, d.gameDate]).toEqual(['30/12/2026', '30/12/2026']);
    const v = draftToBets(d, 'B', 'new');
    expect(v.ok && v.value.map((b) => [b.result, b.legs[0]!.actual])).toEqual([['won', '5'], ['lost', '']]);
    const half = duplicateDutchDraft([splits[0]!, { ...splits[1]!, result: 'pending' }], '2026-12-31');
    expect([half.gameDate, ...half.rows.map((r) => r.result)]).toEqual(['31/12/2026', 'won', undefined]);
    // a cash-out is the whole split's: it stays one, and says how much per unit staked
    const out = duplicateDutchDraft([{ ...splits[0]!, result: 'cash-out', cashout: 150 }, splits[1]!], '2026-12-31');
    expect(out.rows[0]).toMatchObject({ result: 'cash-out', cashout: '150', paid: 1.5 });
    expect(settle(out, [one({}, { result: 'won' })]).rows[0]!.result).toBe('cash-out');
  });
});
