// BT-359: the picks of the pending bets, as cards for the PP board.
import { describe, expect, it } from 'vitest';
import { teamIndex } from '@/lib/boxScore';
import { DEFAULT_TIERS } from '@/lib/pp';
import { addCards, newBoard, unpack, type BoardState } from '@/lib/ppBoard';
import { pendingCards, pendingPicks } from '@/lib/ppPending';
import type { Bet, Leg } from '@/lib/types';
import { bet, dutchBets, leg } from './helpers';

const teams = teamIndex();
const nba = { sport: 'NBA', game: 'Nuggets @ Warriors', market: 'Points' };
const day = { gameDate: '2026-12-31', betText: '' };
const solo = (selection: string, odds: number, over: Partial<Bet> = {}, l: Partial<Leg> = {}) => bet({ ...day, odds, ...over, legs: [leg({ ...nba, selection, odds, ...l })] });
const combo = (legs: Partial<Leg>[], over: Partial<Bet> = {}) => bet({ ...day, type: 'combination', odds: 5, ...over, legs: legs.map((l) => leg({ ...nba, ...l })) });
const empty: BoardState = { legs: [], board: newBoard() };
const on = (bets: Bet[], s = empty) => pendingPicks(bets, unpack(s).filter((c) => c.col !== 'trash'), teams);
const cards = (bets: Bet[]) => pendingCards(on(bets), newBoard()).map((c) => [c.col, c.selection, c.odds, c.game]);
const G = nba.game;

describe('the cards', () => {
  it('a solo, in Mulling; a small one in Small picks', () => {
    expect(cards([solo('Jokic 25 pts', 1.9)])).toEqual([['maybe', 'Jokic 25 pts', 1.9, G]]);
    expect(cards([solo('Jokic 20 pts', 1.4)])).toEqual([['small', 'Jokic 20 pts', 1.4, G]]);
  });
  it('a combination: one per leg still to play; one with no odds has none', () => {
    expect(cards([combo([{ selection: 'Jokic 25 pts', odds: 1.9 }, { selection: 'Curry 5 threes', odds: null, market: 'Threes' }, { selection: 'Green 7 ass', odds: 2, result: 'won', market: 'Assists' }])])).toEqual([['maybe', 'Jokic 25 pts', 1.9, G], ['maybe', 'Curry 5 threes', 0, G]]);
  });
  it('a dutch: one per split', () => {
    const splits = dutchBets('d', [solo('Jokic 25 pts', 2.1), solo('Curry 30 pts', 2.2)].map((b) => ({ ...b, result: 'pending' as const })));
    expect(cards(splits).map((c) => c[1]).sort()).toEqual(['Curry 30 pts', 'Jokic 25 pts']);
    expect(on(splits).map((p) => p.held)).toEqual(['', '']);
  });
  it('settled bets give none; the newest game day is first; the part of the game is said', () => {
    expect(cards([solo('Old 5 ass', 2, { result: 'won' }), solo('Jokic 25 pts', 1.9, { gameDate: '2026-12-30' }), solo('Curry 10 pts', 1.8, { part: '2h' })])).toEqual([['maybe', 'Curry 10 pts 2H', 1.8, G], ['maybe', 'Jokic 25 pts', 1.9, G]]);
  });
});

describe("a day's bets, settled ones too", () => {
  const of = (bets: Bet[], day: string) => pendingPicks(bets, [], teams, {}, day).map((p) => [p.selection, p.result]);
  it('won, lost and pending of that day only, each with how it went', () => {
    const bets = [solo('Jokic 25 pts', 1.9, { result: 'won' }), solo('Curry 30 pts', 2, { result: 'lost' }), solo('Green 7 ass', 2), solo('Old 5 ass', 2, { result: 'won', gameDate: '2026-12-30' })];
    expect(of(bets, '2026-12-31').sort()).toEqual([['Curry 30 pts', 'lost'], ['Green 7 ass', 'pending'], ['Jokic 25 pts', 'won']]);
  });
  it("a combination's settled leg, by its own result", () => {
    expect(of([combo([{ selection: 'Jokic 25 pts', odds: 1.9, result: 'won' }, { selection: 'Curry 30 pts', odds: 2, result: 'lost' }], { result: 'lost' })], '2026-12-31')).toEqual([['Jokic 25 pts', 'won'], ['Curry 30 pts', 'lost']]);
  });
  it('the card has no result', () => {
    expect(pendingCards(pendingPicks([solo('Jokic 25 pts', 1.9, { result: 'won' })], [], teams, {}, '2026-12-31'), newBoard())[0]).not.toHaveProperty('result');
  });
});

describe('one pick, one line', () => {
  it('a no brainer logged twice', () => {
    const two = [solo('Giannis 25 pts', 1.8, { pair: { id: 'p', n: 1 } }), solo('Giannis 25 pts', 1.8, { pair: { id: 'p', n: 2 } })];
    expect(on(two)).toMatchObject([{ selection: 'Giannis 25 pts', held: '×2' }]);
    expect(cards(two)).toHaveLength(1);
  });
  it('the same pick in several bets, at the newest one\'s odds', () => {
    const got = on([
      solo('Jokic 25 pts', 1.9, { createdAt: '2026-12-31T10:00:00.000Z' }),
      combo([{ selection: 'Jokic 25+ points', odds: 1.8 }, { selection: 'Curry 5 threes', odds: 2, market: 'Threes' }], { createdAt: '2026-12-31T12:00:00.000Z' }),
      solo('Jokic over 24.5', 2, { createdAt: '2026-12-31T09:00:00.000Z' }),
      solo('Jokic 26 pts', 2),
    ]);
    expect(got.find((p) => p.held)).toMatchObject({ selection: 'Jokic 25+ points', odds: 1.8, held: 'in 3 bets' });
    expect(got).toHaveLength(3);
  });
  it('the same words on two games are two picks', () => {
    expect(on([solo('over 220.5', 1.9), solo('over 220.5', 1.9, {}, { game: '76ers @ Lakers' })])).toHaveLength(2);
  });
});

describe('already on the board', () => {
  it('typed with no sport or game, or as part of a combo; not from the trash', () => {
    const b = [solo('Jokic 25 pts', 1.9), solo('Curry 5 threes', 2, {}, { market: 'Threes' }), solo('Jokic 9 ass', 2, {}, { market: 'Assists' })];
    let s = addCards(empty, DEFAULT_TIERS, [{ col: 'shot', selection: 'Jokic 25 pts', odds: 2 }]);
    s = addCards(s, DEFAULT_TIERS, [{ col: 'shot', selection: 'x', odds: 3, parts: [{ sport: '', date: '', game: G, market: '', selection: 'Curry 5 threes', odds: 2 }] }]);
    s = addCards(s, DEFAULT_TIERS, [{ col: 'trash', selection: 'Jokic 9 ass', odds: 2 }]);
    expect(Object.fromEntries(on(b, s).map((p) => [p.selection, p.onBoard]))).toEqual({ 'Jokic 25 pts': true, 'Curry 5 threes': true, 'Jokic 9 ass': false });
  });
  it('every pick just added is there, on a part of the game too', () => {
    const b = [solo('Curry 10 pts', 1.8, { part: '2h' }), solo('Jokic 5 pts', 1.8, { part: 'more', timeLeft: 'Q3 4:12' }), solo('Nuggets ML', 1.5, { gameDate: '2027-01-01' }, { market: 'ML' }), solo('Yes', 1.9, {}, { sport: 'Soccer', game: 'Chelsea vs Brighton', market: 'BTTS' })];
    const s = addCards(empty, DEFAULT_TIERS, pendingCards(on(b), empty.board));
    expect(on(b, s).filter((p) => !p.onBoard)).toEqual([]);
  });
});
