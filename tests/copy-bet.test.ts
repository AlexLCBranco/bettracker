// BT-187: a pending or planned bet copied into the bet form of a ladder, or as legs of the rung being played.
import { describe, expect, it } from 'vitest';
import { copyLegs, copyOf, copyRows, searchRows, withCopy } from '@/lib/copyBet';
import { newForm, type BetForm } from '@/lib/form';
import type { PlannedBet } from '@/lib/types';
import { bet, leg } from './helpers';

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
    const rows = copyRows([solo, combo, bet({ result: 'won' }), bet({ rolloverId: 'lad' }), part(1), part(2)], [plan(), plan({ id: 'p2', date: '' })], undefined, 'lad');
    expect(rows.map((r) => [r.from.kind, r.date])).toEqual([['planned', '2026-12-27'], ['pending', '2026-12-26'], ['pending', '2026-12-25'], ['pending', '2026-12-20'], ['planned', '']]);
    expect(rows[1]!.game).toBe('Pelicans vs Magic · Hawks vs Heat');
    expect(searchRows(rows, ' suns  jokic').map((r) => r.date)).toEqual(['2026-12-25']);
    expect(searchRows(rows, 'planned')).toHaveLength(2);
    expect(searchRows(rows, '')).toHaveLength(5);
  });
});
