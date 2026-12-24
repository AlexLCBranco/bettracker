// BT-187: a pending or planned bet copied into the bet form of a ladder, or as legs of the rung being played.
import { describe, expect, it } from 'vitest';
import { cashRate, cashText, copyLegs, copyOf, copyRows, copyState, searchRows, topRows, withCopy } from '@/lib/copyBet';
import { newForm, type BetForm } from '@/lib/form';
import { withNewLegs } from '@/lib/ladderLegs';
import type { PlannedBet } from '@/lib/types';
import { bet, dutchBets, leg } from './helpers';

const blank = newForm({ book: 'Mine', sport: 'NBA', situation: 'pregame', type: 'solo' }, '2026-12-24');
/** "Add first bet" on a waiting ladder: its stake and money. */
const opened: BetForm = { ...blank, stake: '1747.52', money: 'hypothetical' };
const solo = bet({
  stake: 55, money: 'real', odds: 1.9, book: 'Pinnacle', situation: 'live', gameDate: '2026-12-25', betText: 'Jokic 10 reb', tvGame: true, special: ['Christmas Day'], noBrainer: true, part: '2h', confidence: 4,
  preAnalysis: 'why', label: 'close',
  legs: [leg({ sport: 'NBA', game: 'Nuggets vs Suns', market: 'Rebounds', selection: 'Jokic 10 reb', odds: 1.9 })],
});
const combo = bet({
  type: 'combination', odds: 4.2, fullOdds: null, gameDate: '2026-12-26', betText: '',
  legs: [leg({ selection: 'Zion 20 pts', game: 'Pelicans vs Magic', market: 'Points', odds: 2, noBrainer: true, result: 'won', actual: '24' }), leg({ selection: 'Trae 8 ast', game: 'Hawks vs Heat', odds: 2, part: '1h' })],
});
const plan = (over: Partial<PlannedBet> = {}): PlannedBet => ({ id: 'p1', selection: 'Pacers ML', odds: 1.75, date: '2026-12-27', createdAt: '2026-12-24T10:00:00.000Z', ...over });
const from = { kind: 'pending', bet: solo } as const;

describe('what a copy fills', () => {
  it('a pending bet: its pick, book, situation, day and marks, never the stake, money, notes or label', () => {
    const { form, typed } = withCopy(opened, copyOf(from), opened, blank);
    expect(typed).toBe(false);
    expect(form).toMatchObject({ odds: '1.90', type: 'solo', sport: 'NBA', game: 'Nuggets vs Suns', market: 'Rebounds', selection: 'Jokic 10 reb', betText: 'Jokic 10 reb', part: '2h', book: 'Pinnacle', situation: 'live', gameDate: '25/12/2026', tvGame: true, special: ['Christmas Day'], noBrainer: true });
    expect(form).toMatchObject({ stake: '1747.52', money: 'hypothetical', preAnalysis: '', label: '', result: 'pending', placedDate: opened.placedDate });
    expect(form.confidence ?? null).toBeNull();
    for (const k of ['stake', 'money', 'goalAmount', 'preAnalysis', 'label', 'confidence']) expect(copyOf(from)).not.toHaveProperty(k);
  });
  it('a combination: its legs come across, all to play again, with the book’s total', () => {
    const { form } = withCopy(opened, copyOf({ kind: 'pending', bet: combo }), opened, blank);
    expect(form).toMatchObject({ type: 'combination', odds: '4.20' });
    expect(form.legs.map((l) => [l.selection, l.game, l.odds, l.result, l.actual, !!l.noBrainer, l.part])).toEqual([
      ['Zion 20 pts', 'Pelicans vs Magic', '2.00', 'pending', '', true, 'full'],
      ['Trae 8 ast', 'Hawks vs Heat', '2.00', 'pending', '', false, '1h'],
    ]);
  });
  it('a second pick replaces the first whole, and asks only when something typed goes', () => {
    const first = withCopy(opened, copyOf({ kind: 'pending', bet: combo }), opened, blank).form;
    const planned = copyOf({ kind: 'planned', pick: plan({ game: 'Pacers vs Bulls', confidence: 5 }) });
    const second = withCopy({ ...first, stake: '99' }, planned, first, blank);
    expect(second.typed).toBe(false);
    expect(second.form).toMatchObject({ type: 'solo', legs: [], selection: 'Pacers ML', game: 'Pacers vs Bulls', odds: '1.75', gameDate: '27/12/2026', confidence: 5, stake: '99', book: 'Mine' });
    expect(second.form.part ?? 'full').toBe('full');
    // an odds box left untouched writes 4.20 as 4.2
    expect(withCopy({ ...first, odds: '4.2', legs: first.legs.map((l) => ({ ...l, odds: '2' })) }, planned, first, blank).typed).toBe(false);
    // what the planned one said and the next does not is empty again
    expect(withCopy(second.form, copyOf({ kind: 'planned', pick: plan({ odds: null }) }), second.form, blank).form).toMatchObject({ odds: '', game: '', confidence: undefined });

    expect(withCopy({ ...first, odds: '4.5' }, planned, first, blank).typed).toBe(true);
    // typed in a field the pick says nothing of: it stays, nothing to ask
    const kept = withCopy({ ...first, book: 'Betano' }, planned, first, blank);
    expect(kept.typed).toBe(false);
    expect(kept.form.book).toBe('Betano');
  });
  it('as legs of the rung being played: one each, a leg with no odds waits for them', () => {
    expect(copyLegs({ kind: 'pending', bet: combo }).map((l) => [l.selection, l.odds, l.game, l.market])).toEqual([['Zion 20 pts', 2, 'Pelicans vs Magic', 'Points'], ['Trae 8 ast', 2, 'Hawks vs Heat', 'Moneyline']]);
    expect(copyLegs({ kind: 'planned', pick: plan({ odds: null }) })).toMatchObject([{ selection: 'Pacers ML', odds: null }]);
  });
});

describe('the list', () => {
  it('has the pending and planned bets, newest game day first, without the ladder’s own and with a split shot once', () => {
    const part = (n: number) => bet({ betText: 'half', gameDate: '2026-12-20', splitFrom: { id: 's', n, bet: 'was', odds: 2 } });
    const rows = copyRows([solo, combo, bet({ rolloverId: 'lad' }), part(1), part(2)], [plan(), plan({ id: 'p2', date: '' })], undefined, 'lad');
    expect(rows.map((r) => [r.from.kind, r.date])).toEqual([['planned', '2026-12-27'], ['pending', '2026-12-26'], ['pending', '2026-12-25'], ['pending', '2026-12-20'], ['planned', '']]);
    expect(rows[1]!.game).toBe('Pelicans vs Magic · Hawks vs Heat');
    expect(searchRows(rows, ' suns  jokic').map((r) => r.date)).toEqual(['2026-12-25']);
    expect(searchRows(rows, 'planned')).toHaveLength(2);
    expect(searchRows(rows, '')).toHaveLength(5);
  });
  it('BT-198: settled bets come after a day’s others, a dutch is one row, and a pick with no day is never pushed out', () => {
    const day = { gameDate: '2026-12-25' };
    const won = bet({ ...day, result: 'won', betText: 'won one', createdAt: '2026-12-24T23:00:00.000Z' });
    const dutch = dutchBets('d1', [{ ...day, odds: 4, result: 'lost' }, { ...day, odds: 4, result: 'won' }]);
    const onLadder = dutchBets('d2', [{ rolloverId: 'lad' }, { rolloverId: 'lad' }]);
    const note = { d1: { dutchId: 'd1', label: null, name: 'My dutch', preAnalysis: '', liveAnalysis: '', postAnalysis: '' } };
    const rows = copyRows([won, ...dutch, ...onLadder, solo], [plan({ id: 'p2', date: '' })], undefined, 'lad', note);
    expect(rows.map((r) => [copyState(r), r.from.kind, r.text, r.odds])).toEqual([['Pending', 'pending', 'Jokic 10 reb', 1.9], ['Settled', 'settled', 'won one', 2], ['Settled', 'dutch', 'My dutch', 2], ['Planned', 'planned', 'Pacers ML', 1.75]]);
    expect(topRows(rows, 1).map((r) => r.text)).toEqual(['Jokic 10 reb', 'won one']);
    expect(topRows(rows, 2)).toHaveLength(4);
    expect(searchRows(rows, 'settled dutch').map((r) => r.text)).toEqual(['My dutch']);
  });
});

describe('BT-198: a settled bet', () => {
  it('brings its result, what happened, its label and the day it was placed; never the stake or notes', () => {
    const won = { ...solo, result: 'won' as const, label: 'easy', labelWhy: 'by half', overtime: 'decided' as const, legs: [{ ...solo.legs[0]!, result: 'won' as const, actual: '14' }] };
    const copy = copyOf({ kind: 'settled', bet: won });
    expect(copy).toMatchObject({ result: 'won', actual: '14', label: 'easy', labelWhy: 'by half', overtime: 'decided', placedDate: '20/11/2026', odds: '1.90' });
    for (const k of ['stake', 'money', 'preAnalysis', 'confidence']) expect(copy).not.toHaveProperty(k);
    // another pick, still to play, takes the result away again
    const first = withCopy(opened, copy, opened, blank).form;
    expect(withCopy(first, copyOf(from), first, blank).form).toMatchObject({ result: 'pending', actual: '', label: '', placedDate: blank.placedDate });
  });
  it('cashed out: what it gave back follows the new stake', () => {
    const out = bet({ stake: 100, result: 'cash-out', cashout: 150 });
    const rate = cashRate({ kind: 'settled', bet: out })!;
    expect([cashText(rate, 40), cashText(rate, 33.33), cashText(rate, null)]).toEqual(['60', '50', '']);
    expect(cashRate(from)).toBeNull();
  });
  it('as legs of the rung being played: won, lost and void stay, a cash-out is still to settle', () => {
    const lost = { ...combo, result: 'lost' as const, legs: [combo.legs[0]!, { ...combo.legs[1]!, result: 'lost' as const }] };
    expect(copyLegs({ kind: 'settled', bet: lost }).map((l) => [l.result, l.actual])).toEqual([['won', '24'], ['lost', '']]);
    expect(copyLegs({ kind: 'settled', bet: bet({ result: 'cash-out', cashout: 1 }) })[0]).toMatchObject({ result: 'pending' });
    expect(copyLegs({ kind: 'pending', bet: combo })[0]).not.toHaveProperty('result');
  });
  it('such a leg on the rung: a lost one loses it, a void one is off the price', () => {
    const rung = bet({ odds: 2, legs: [leg({ odds: 2 })] });
    expect(withNewLegs(rung, [{ selection: 'A', odds: 3, result: 'won' }])).toMatchObject({ odds: 6, fullOdds: null, legs: [{}, { result: 'won' }] });
    expect(withNewLegs(rung, [{ selection: 'A', odds: 3, result: 'won' }])).not.toHaveProperty('result');
    expect(withNewLegs(rung, [{ selection: 'A', odds: 3, result: 'lost' }])).toMatchObject({ odds: 6, result: 'lost' });
    expect(withNewLegs(rung, [{ selection: 'A', odds: 3, result: 'void' }])).toMatchObject({ odds: 2, fullOdds: 6 });
  });
});
