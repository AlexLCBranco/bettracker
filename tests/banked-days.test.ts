// BT-195: a banked win stays on the day it was won, with its odds, and is in no net or record.
import { describe, expect, it } from 'vitest';
import { bankedPieces, bankedWinsByDay, waitingTotals } from '@/lib/bankedDays';
import { calendarMonth } from '@/lib/calendar';
import type { Bet } from '@/lib/types';
import { bet, dutchBets } from './helpers';

const D = (n: number) => `2026-12-0${n}`;
let c = 0;
const at = () => `2026-12-01T10:00:${String(++c).padStart(2, '0')}.000Z`;
const leg = (id: string, day: number, over: Partial<Bet> = {}) => bet({ rolloverId: id, gameDate: D(day), result: 'won', banked: true, odds: 1.5, createdAt: at(), ...over });
const on = (bets: Bet[], day: number) => bankedWinsByDay(bets).get(D(day)) ?? [];
const line = (odds: number[], sum = false) => bankedPieces(odds.map((o) => ({ odds: o })), sum).join(' ');

describe('banked wins by day (BT-195)', () => {
  it('a win banked on day 1 whose shot lost on day 3 is a banked win of day 1, and changes no net or record', () => {
    const shot = [leg('s', 1, { odds: 1.4 }), leg('s', 3, { stake: 140, result: 'lost', banked: false })];
    const other = bet({ gameDate: D(1), result: 'won', stake: 10, odds: 2 });
    expect(on([...shot, other], 1)).toMatchObject([{ odds: 1.4, leg: 1, fates: ['lost later'], waiting: [] }]);
    expect(on(shot, 3)).toEqual([]);
    const m = calendarMonth([...shot, other], '2026-12', D(5));
    const day = (d: string) => m.weeks.flatMap((w) => w.days).find((x) => x.date === d)!;
    expect(day(D(1))).toMatchObject({ net: 10, wins: 1, losses: 0, bets: 1 });
    expect(day(D(3))).toMatchObject({ net: -100, wins: 0, losses: 1 });
    expect(m.banked).toHaveLength(1);
    expect(m.weeks[0]!.banked).toHaveLength(1);
  });

  it('says what became of it, and a second banking shows the odds of the shot by then', () => {
    const next = (over: Partial<Bet>) => [leg('s', 1, { odds: 1.2 }), leg('s', 2, { stake: 120, odds: 1.25, ...over })];
    expect(on(next({}), 1)[0]).toMatchObject({ odds: 1.2, fates: ['still riding'], waiting: [] });
    expect(on(next({}), 2)[0]).toMatchObject({ odds: 1.5, leg: 2, fates: ['still riding'], waiting: [{ amount: 150 }] });
    expect(on(next({ result: 'pending', banked: false }), 1)[0]!.fates).toEqual(['still riding']);
    // closed by hand: the last win was not banked, the one before it was
    const closed = next({ banked: false });
    expect(on(closed, 1)[0]!.fates).toEqual(['won later']);
    expect(on(closed, 2)).toEqual([]);
  });

  it('a void next leg banked on is no win of its day; the money is said beside the win it came from', () => {
    const bets = [leg('s', 1), leg('s', 2, { stake: 150, result: 'void' })];
    expect(on(bets, 2)).toEqual([]);
    expect(waitingTotals(on(bets, 1))).toEqual([{ money: 'real', amount: 150 }]);
  });

  it('a dutch is one win, both sides banked too, and one placed as a later leg', () => {
    const both = dutchBets('d', [
      { gameDate: D(1), result: 'won', stake: 50, odds: 3, rolloverId: 'a', banked: true },
      { gameDate: D(1), result: 'won', stake: 50, odds: 3, rolloverId: 'b', banked: true },
    ]);
    expect(on(both, 1)).toMatchObject([{ odds: 1.5, fates: ['still riding'], waiting: [{ amount: 150 }, { amount: 150 }] }]);
    const lost = leg('b', 2, { stake: 150, result: 'lost', banked: false });
    expect(on([...both, lost], 1)).toMatchObject([{ fates: ['still riding', 'lost later'] }]);
    const later = [leg('s', 1, { odds: 1.2 }), leg('s', 2, { dutchId: 'x', stake: 60, odds: 2.4 }), leg('s', 2, { dutchId: 'x', stake: 60, odds: 2.4, result: 'lost', banked: false })];
    expect(on(later, 2)).toMatchObject([{ odds: 1.44, leg: 2, waiting: [{ amount: 144 }] }]);
  });

  it('a ladder is never one, nor a plain win', () => {
    const ladder = { goalRungs: null, goalAmount: null, taken: false };
    expect(bankedWinsByDay([leg('l', 1, { banked: false, ladder }), leg('l', 2, { banked: false, ladder }), bet({ result: 'won' })]).size).toBe(0);
  });

  it('up to 4 wins give each one, 5 or more the average and the range; a week or a month always does', () => {
    expect(line([1.4, 1.5, 1.6])).toBe('3 banked · 1.40 1.50 1.60');
    expect(line([1.3, 1.5, 1.6, 1.7])).toBe('4 banked · 1.30 1.50 1.60 1.70');
    expect(line([1.3, 1.5, 1.6, 1.7, 1.72])).toBe('5 banked · avg 1.56 · 1.30 to 1.72');
    expect(line([1.4, 1.5, 1.6], true)).toBe('3 banked · avg 1.50 · 1.40 to 1.60');
    expect(line([1.4], true)).toBe('1 banked · 1.40');
    expect(line([])).toBe('');
  });
});
