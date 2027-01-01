// BT-348: a rollover on a day's list: the bets played that day first, the others after them with their day.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { dayWords } from '@/lib/dayPanel';
import { rowCard } from '@/lib/cards';
import type { BetRow } from '@/lib/dutch';
import type { Bet } from '@/lib/types';
import { bet, leg } from './helpers';

// a day of another year is shown with its year: the clock stays in the year of these matches
beforeAll(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-29T12:00:00Z') }));
afterAll(() => void vi.useRealTimers());

const DAY = '2026-12-29';
let n = 0;
const on = (betText: string, game: string, gameDate: string, over: Partial<Bet> = {}) =>
  bet({ betText, gameDate, placedDate: gameDate, rolloverId: 'r', createdAt: `2026-12-01T12:00:${String(++n).padStart(2, '0')}.000Z`, legs: [leg({ game, selection: betText, sport: game.includes(' x ') ? 'Football' : 'NBA' })], ...over });
const row = (...bets: Bet[]): BetRow => ({ kind: 'rollover', rolloverId: 'r', bets });
const brunson = on('Brunson 6 4q pts', 'Knicks @ Wizards', '2026-12-18', { result: 'won' });
const brighton = on('Brighton G', 'Tottenham x Brighton', DAY);

describe('BT-348: this day’s bets first', () => {
  it('the name and the games, with the other bets’ day', () => {
    expect(dayWords(row(brunson, brighton), DAY)).toEqual({
      title: [{ text: 'Brighton G' }, { text: 'Brunson 6 4q pts', day: '18 Dec' }],
      game: [{ text: 'Tottenham x Brighton' }, { text: 'Knicks @ Wizards', day: '18 Dec' }],
    });
    // the card, and so the Bets page and the whiteboard, keep the order they were made in
    expect(rowCard(row(brunson, brighton)).title).toBe('Brunson 6 4q pts + Brighton G');
  });
  it('several on the day, or before it, keep their own order', () => {
    const more = [on('A', 'g1', '2026-12-20', { result: 'won' }), on('B', 'g2', DAY, { result: 'won' }), on('C', '', '2026-12-21', { result: 'won' }), on('D', 'g2', DAY)];
    expect(dayWords(row(...more), DAY)).toEqual({ title: [{ text: 'B' }, { text: 'D' }, { text: 'A', day: '20 Dec' }, { text: 'C', day: '21 Dec' }], game: [{ text: 'g2' }, { text: 'g1', day: '20 Dec' }] });
  });
  it('a dutch in it is one bet, by its name', () => {
    const d = ['X', 'Y'].map((t) => on(t, 'g3', DAY, { dutchId: 'd' }));
    expect(dayWords(row(brunson, ...d), DAY, { dutchNotes: { d: { name: 'My dutch' } } as never })!.title).toEqual([{ text: 'My dutch' }, { text: 'Brunson 6 4q pts', day: '18 Dec' }]);
  });
  it('a name he typed stands, its games are still sorted', () => {
    const got = dayWords(row(brunson, brighton), DAY, { dutchNotes: { r: { name: 'Mine' } } as never })!;
    expect(got.title).toBeUndefined();
    expect(got.game[0]).toEqual({ text: 'Tottenham x Brighton' });
  });
  it('nothing to do: all on one day, one bet, a plain bet, a ladder', () => {
    const ladder = { goalRungs: null, goalAmount: null, taken: false };
    expect([
      dayWords(row(on('A', 'g', DAY, { result: 'won' }), brighton), DAY),
      dayWords(row(brighton), DAY),
      dayWords({ kind: 'bet', bet: brighton }, DAY),
      dayWords(row({ ...brunson, ladder }, { ...brighton, ladder }), DAY),
    ]).toEqual([null, null, null, null]);
  });
});
