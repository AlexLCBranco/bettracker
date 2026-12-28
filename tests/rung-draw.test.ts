// BT-280: a rung as the climb draws it: its lines, its odds once, and the size of its type.
import { describe, expect, it } from 'vitest';
import { ladderClimb, stepDraws, stepNames } from '@/lib/ladderClimb';
import { ladderItems } from '@/lib/ladderLog';
import { climbSizes, rungDraw, SMALLEST, typedDraw, type RungDraw } from '@/lib/rungDraw';
import type { Bet } from '@/lib/types';
import { bet, leg } from './helpers';

const lines = (l: RungDraw['lines']) => l.map((x) => [x.pieces.map((p) => p.text).join(''), x.odds, x.pieces.map((p) => p.tone).join()]);
const said = (d: RungDraw) => ({ kind: d.kind, lines: lines(d.lines), singles: lines(d.singles), total: d.total });
const split = (selection: string, odds: number, result: Bet['result'], singles: Bet['legs'] = []) =>
  bet({ dutchId: 'D', betText: [selection, ...singles.map((l) => l.selection)].join(' + '), stake: 50, odds: odds * singles.reduce((p, l) => p * l.odds!, 1), result, ...(singles.length ? { type: 'combination' as const } : {}), legs: [leg({ selection, odds, result }), ...singles] });

describe('BT-280: the lines of a rung', () => {
  it('one plain bet: the pick with its odds, no total', () => {
    expect(said(rungDraw([bet({ betText: 'Wemby 30 pts', odds: 1.8, result: 'won' })]))).toEqual({ kind: 'solo', lines: [['Wemby 30 pts', '1.80', 'won']], singles: [], total: '' });
  });
  it('a combination: a line per leg, and what the book pays, never the legs multiplied', () => {
    const b = bet({ type: 'combination', odds: 1.55, result: 'lost', legs: [leg({ selection: 'Celtics ML', odds: 1.2, result: 'won' }), leg({ selection: 'Heat ML', odds: 1.4, result: 'lost' }), leg({ selection: 'Bulls ML', odds: null })] });
    expect(said(rungDraw([b]))).toEqual({ kind: 'combination', lines: [['Celtics ML', '1.20', 'won'], ['Heat ML', '1.40', 'lost'], ['Bulls ML', '', '']], singles: [], total: '1.55' });
  });
  it('a dutch: a line per split and the dutch\'s odds', () => {
    expect(said(rungDraw([split('Acuff 30 pts', 3, 'won'), split('Acuff 10 ast', 3.2, 'lost')]))).toEqual({ kind: 'dutch', lines: [['Acuff 30 pts', '3.00', 'won'], ['Acuff 10 ast', '3.20', 'lost']], singles: [], total: '1.55' });
  });
  it('a dutch with a single: the single once, the splits at their own odds', () => {
    const c = leg({ selection: 'Celtics ML', odds: 1.5 });
    expect(said(rungDraw([split('Acuff 30 pts', 3, 'pending', [c]), split('Heat ML', 3, 'pending', [{ ...c, id: 'c2' }])]))).toEqual({ kind: 'dutch', lines: [['Acuff 30 pts', '3.00', ''], ['Heat ML', '3.00', '']], singles: [['Celtics ML', '1.50', '']], total: '2.25' });
  });
  it('a rung being typed: alone, next to the rung played, next to a dutch', () => {
    const typed = [{ selection: 'Heat ML', odds: 1.5 }];
    expect(said(typedDraw(typed, 1.5)!)).toMatchObject({ kind: 'solo', lines: [['Heat ML', '1.50', '']], total: '' });
    expect(said(typedDraw([...typed, { selection: '', odds: 2 }], 2.9)!)).toMatchObject({ kind: 'combination', lines: [['Heat ML', '1.50', ''], ['Leg 2', '2.00', '']], total: '2.90' });
    expect(said(typedDraw(typed, 3, rungDraw([bet({ betText: 'Bulls ML' })]))!)).toMatchObject({ kind: 'combination', lines: [['Bulls ML', '2.00', ''], ['Heat ML', '1.50', '']], total: '3.00' });
    expect(said(typedDraw(typed, 2.25, rungDraw([split('a', 3, 'pending'), split('b', 3, 'pending')]))!)).toMatchObject({ kind: 'dutch', singles: [['Heat ML', '1.50', '']], total: '2.25' });
    const won = ladderItems([bet({ rolloverId: 'l', ladder: { goalRungs: null, goalAmount: null, taken: false }, result: 'won', betText: 'one' })])[0]!;
    const pays = { odds: 1.5, amount: 300, money: 'real' as const, legs: typed };
    expect(stepDraws(ladderClimb(won, pays).steps, stepNames(won), pays).map((d) => d && d.lines[0]!.pieces[0]!.text)).toEqual([null, 'one', 'Heat ML']);
  });
  it('the type: bigger with fewer rungs, never under the smallest', () => {
    const [two, three, five] = [2, 3, 5].map((n) => climbSizes(n));
    expect([two![0], three![0], five![0]]).toEqual([20, 18, 14]);
    for (const s of [two!, three!, five!, climbSizes(30)]) expect(s.at(-1)).toBe(SMALLEST);
  });
});
