// BT-241: what the rung being typed on the Ladders page would pay, and how its leg rows become a bet.
import { describe, expect, it } from 'vitest';
import { emptyLeg, newForm, type BetForm } from '@/lib/form';
import { ladderClimb } from '@/lib/ladderClimb';
import { ladderItems } from '@/lib/ladderLog';
import { asBetForm, asRows, nextPays, picksOn, playingPays, rungOdds, togglePick, withRungLegs } from '@/lib/nextRung';
import type { Bet, Ladder } from '@/lib/types';
import { bet, leg } from './helpers';

const ladder: Ladder = { goalRungs: null, goalAmount: null, taken: false };
const rung = (i: number, over: Partial<Bet>) => bet({ id: `r${i}`, rolloverId: 'l', ladder, createdAt: `2026-12-2${i}T12:00:00.000Z`, stake: 100, odds: 2, ...over });
const row = (selection: string, odds: string) => ({ ...emptyLeg('Basketball'), selection, odds });
const blank: BetForm = { ...newForm({ book: 'B', sport: 'Basketball', situation: 'pregame', type: 'solo' } as never, '2026-12-26'), type: 'combination', legs: [emptyLeg('Basketball'), emptyLeg('Basketball')] };

describe('BT-241: what a half-typed rung pays', () => {
  it('single legs: one is the price, several multiply, one with no odds is no price yet', () => {
    expect(rungOdds([row('a', '1.5'), emptyLeg('Basketball')])).toBe(1.5);
    expect(rungOdds([row('a', '1.5'), row('b', '2')])).toBe(3);
    expect(rungOdds([row('a', '1.5'), row('b', '')])).toBeNull();
    expect(nextPays(200, 'real', 3)).toEqual({ odds: 3, amount: 600, money: 'real' });
    // a bonus stake is not paid back, and what it pays is real money
    expect(nextPays(200, 'bonus', 3)).toEqual({ odds: 3, amount: 400, money: 'real' });
    expect(nextPays(200, 'real', null)).toBeNull();
  });
  it('a leg typed next to the rung being played, a dutch alone, and a dutch plus a single', () => {
    const solo = [rung(0, { legs: [leg({ selection: 'Celtics ML', odds: 2 })] })];
    expect(playingPays(solo, [{ selection: 'Heat ML', odds: 1.5 }])).toMatchObject({ ok: true, pays: { odds: 3, amount: 300 } });
    const split = (id: string, selection: string) => rung(0, { id, dutchId: 'd', stake: 50, odds: 3, legs: [leg({ selection, odds: 3 })] });
    const dutch = [split('a', 'Jokic 10+ ast'), split('b', 'Murray 25+ pts')];
    expect(playingPays(dutch, [])).toMatchObject({ ok: true, pays: { odds: 1.5, amount: 150 } });
    expect(playingPays(dutch, [{ selection: 'Heat ML', odds: 2 }])).toMatchObject({ ok: true, pays: { odds: 3, amount: 300 } });
  });
  it('the climb has one more step for the next rung, and moves the one being played', () => {
    const open = ladderItems([rung(0, { result: 'won' })])[0]!;
    expect(ladderClimb(open).steps.map((s) => s.kind)).toEqual(['start', 'done']);
    expect(ladderClimb(open, { amount: 600, money: 'real' })).toMatchObject({ top: 600, steps: [{}, {}, { rung: 2, kind: 'next', amount: 600 }] });
    const playing = ladderItems([rung(0, {})])[0]!;
    expect(ladderClimb(playing, { amount: 300, money: 'real' }).steps.map((s) => [s.kind, s.amount])).toEqual([['start', 100], ['playing', 300]]);
  });
});

describe('BT-241: the rung typed in leg rows', () => {
  it('the total follows the legs until a price is typed over it; other picks drop a copied text', () => {
    const one = withRungLegs({ ...blank, betText: 'copied' }, [row('a', '1.5'), blank.legs[1]!], false);
    expect([one.odds, one.betText]).toEqual(['1.5', '']);
    expect(withRungLegs(one, [row('a', '1.5'), row('b', '')], false).odds).toBe('');
    expect(withRungLegs({ ...one, odds: '1.4' }, [row('a', '1.5'), row('b', '2')], true).odds).toBe('1.4');
    // typed before the leg had odds of its own: kept
    expect(withRungLegs({ ...blank, odds: '1.9' }, [row('a', ''), blank.legs[1]!], false).odds).toBe('1.9');
  });
  it('a planned pick goes in the first empty row with its day, off again on the second click, and is used only while it is there', () => {
    const p = { id: 'p', selection: 'Heat ML', odds: 2, date: '2026-12-28' };
    const on = togglePick(blank, p, true, false, 'Basketball');
    expect([on.legs[0]!.selection, on.odds, on.gameDate, on.legs.length]).toEqual(['Heat ML', '2', '28/12/2026', 2]);
    expect(picksOn(on, [p], ['p'])).toEqual([p]);
    expect(picksOn(on, [p], [])).toEqual([]);
    expect(picksOn({ ...on, legs: [row('Kings ML', '2')] }, [p], ['p'])).toEqual([]);
    expect(togglePick(on, p, false, false).odds).toBe('');
  });
  it('one leg is a solo with all it says, and a solo copied is a row that comes back the same', () => {
    const solo: BetForm = { ...blank, type: 'solo', legs: [], sport: 'Basketball', game: 'A @ B', market: 'Points', selection: 'Mccain 2', odds: '1.8', part: '4q', timeLeft: '', had: '14', actual: '17', noBrainer: true };
    const back = asBetForm(asRows(solo));
    for (const k of ['type', 'game', 'market', 'selection', 'part', 'had', 'actual', 'noBrainer', 'odds'] as const) expect(back[k], k).toEqual(solo[k]);
    const two = { ...blank, legs: [row('a', '2'), row('b', '2')] };
    expect(asBetForm(two)).toBe(two);
  });
});
