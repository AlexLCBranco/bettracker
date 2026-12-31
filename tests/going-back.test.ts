// BT-340: a bet on a player and stat already won on in the same game: the chain, the words, the record.
import { describe, expect, it } from 'vitest';
import { teamIndex } from '@/lib/boxScore';
import { betCards } from '@/lib/cards';
import { behindGoing, goingBack, goingNote, goneBack, withAgain, wonBefore } from '@/lib/goingBack';
import { pickMarks } from '@/lib/pickMarks';
import { DOUBLE, stackMarks } from '@/lib/stacked';
import type { Bet, Leg } from '@/lib/types';
import { validateBet } from '@/lib/validate';
import { bet, leg } from './helpers';

const teams = teamIndex();
const on = { sport: 'NBA', game: 'Rockets @ Knicks', market: 'Points' };
let t = 0;
const one = (selection: string, over: Partial<Bet> = {}, l: Partial<Leg> = {}) => bet({ betText: '', stake: 100, unitSize: 100, createdAt: `2026-11-20T12:00:${String(++t % 60).padStart(2, '0')}.000Z`, ...over, legs: [leg({ ...on, selection, result: over.result ?? 'pending', ...l })] });
/** Saves them one after another, each result known before the next is saved. */
const night = (...bets: Bet[]) => bets.reduce<Bet[]>((had, b) => [...had, ...withAgain([b], had, teams)], []);
const again = (bets: Bet[]) => bets.map((b) => pickMarks(bets, teams).again([b])[0] ?? '');

describe('what was won before', () => {
  it('the same player and stat in the same game, whatever the line and the part', () => {
    const now = one('Sengun 2 pts', { part: '4q' });
    const won = one('Sengun 20 pts', { result: 'won' });
    expect(wonBefore(now, [won], teams).map((w) => w.bet.id)).toEqual([won.id]);
    const others = [one('Sengun 2 pts'), one('Sengun 2 pts', { result: 'lost' }), one('Sengun 2 pts', { result: 'void' }), one('Sengun 2 ass', { result: 'won' }, { market: 'Assists' }), one('Sengun 2 pts', { result: 'won', gameDate: '2026-11-19' }), one('Sengun 2 pts', { result: 'won' }, { game: 'Suns @ Heat' }), one('Brunson 2 pts', { result: 'won' })];
    expect(wonBefore(now, others, teams)).toEqual([]);
  });
  it('a won leg of a bet still open is enough, a bet with only words is not', () => {
    const combo = bet({ type: 'combination', legs: [leg({ ...on, selection: 'Sengun 2 pts', result: 'won' }), leg({ ...on, selection: 'Brunson 9 pts' })] });
    expect(wonBefore(one('Sengun 4 pts'), [combo], teams)).toHaveLength(1);
    expect(wonBefore(one('no idea'), [one('no idea', { result: 'won' })], teams)).toEqual([]);
  });
  it('is kept on the bet through a save, and nothing else is', () => {
    const v = validateBet({ ...one('Sengun 2 pts'), again: ['a', 'a', 7, 'b c'] });
    expect(v.ok && v.value.again).toEqual(['a']);
    expect(withAgain([one('Sengun 2 pts', { again: ['stale'] })], [], teams)[0]).not.toHaveProperty('again');
  });
});

describe('the chain', () => {
  it('AGAIN, then AGAIN ×2; two of one save are one step', () => {
    const [a, b] = [one('Sengun 2 pts', { result: 'won' }), one('Sengun 4 pts', { result: 'lost' })];
    const pair = [1, 2].map((n) => one('Sengun 6 pts', { pair: { id: 'p', n: n as 1 | 2 } }));
    const bets = [...night(a, b), ...withAgain(pair, [a, b], teams)];
    expect(again(bets)).toEqual(['', 'Again', 'Again ×2', 'Again ×2']);
  });
  it('a bet saved while the first was still open is none, even when that wins later', () => {
    const [a, b] = night(one('Sengun 2 pts'), one('Sengun 4 pts'));
    expect(again([{ ...a!, result: 'won' }, b!])).toEqual(['', '']);
  });
  it('the first one deleted, or not won after all: no word', () => {
    const [a, b] = night(one('Sengun 2 pts', { result: 'won' }), one('Sengun 4 pts'));
    expect(again([b!])).toEqual(['']);
    expect(again([{ ...a!, result: 'lost' }, b!])).toEqual(['', '']);
  });
  it('is on the card, and the same words bet again are no double no brainer', () => {
    const bets = night(one('Sengun 2 pts', { result: 'won', noBrainer: true }), one('Sengun 2 pts', { result: 'won', noBrainer: true }));
    expect(betCards(bets.map((b) => ({ kind: 'bet', bet: b })), { all: bets, marks: pickMarks(bets, teams) }).map((c) => c.marks)).toEqual([undefined, ['Again']]);
    expect([...stackMarks(bets, teams).values()].flat()).not.toContain(DOUBLE);
  });
});

describe('the record', () => {
  const day = (gameDate: string, first: number, ...later: [Bet['result'], number][]) => night(one('Sengun 2 pts', { gameDate, result: 'won', odds: 2, stake: first }), ...later.map(([result, stake]) => one('Sengun 4 pts', { gameDate, result, odds: 2, stake })));
  const all = [
    ...day('2026-11-01', 100, ['lost', 100]), // gave all of it back
    ...day('2026-11-02', 100, ['lost', 50]), // half of it
    ...day('2026-11-03', 100, ['won', 100], ['lost', 200]), // what came after lost exactly what the first won: all of it
    ...day('2026-11-04', 100, ['pending', 500]), // not over
    one('Sengun 2 pts', { gameDate: '2026-11-05', result: 'won' }), // never went back
  ];
  const gone = goneBack(all, teams);
  it('first bets, bets he went back for, and what was given back', () => {
    const g = goingBack(gone, all);
    expect([g.first.won, g.first.lost, g.first.net]).toEqual([4, 0, 400]);
    expect([g.back.won, g.back.lost, g.back.pending, g.back.net]).toEqual([1, 3, 1, -250]);
    expect([g.gave.length, g.over.length]).toEqual([2, 3]);
  });
  it('hypothetical losses give no real money back', () => {
    const [a, b] = night(one('Sengun 2 pts', { result: 'won' }), one('Sengun 4 pts', { result: 'lost', stake: 900, money: 'hypothetical' }));
    expect(goingBack(goneBack([a!, b!], teams), [a!, b!]).gave).toEqual([]);
  });
  it('every number is the lines behind it', () => {
    const at = (f: 'first' | 'back' | 'gave') => behindGoing(f, gone, all, new Map());
    expect(at('first').lines).toHaveLength(4);
    expect(at('back').lines).toHaveLength(5);
    expect(at('back').all).toMatchObject({ wins: 1, losses: 3, pending: 1 });
    expect(at('back').all.money[0]!.profit).toBe(-250);
    expect(at('gave').title).toBe('Gave it back · 2 of 3 · 5 bets');
  });
  it('the note: what was won, the record, and bad from five settled at too few wins', () => {
    const now = one('Sengun 6 pts', { gameDate: '2026-11-04' });
    const note = goingNote(now, all, all, gone, teams)!;
    expect([note.won, note.record!.won, note.record!.lost, note.record!.nets[0]!.units, note.bad]).toEqual(['Sengun 2 pts', 1, 3, -2.5, false]);
    const more = [...all, ...day('2026-11-06', 100, ['lost', 100])];
    expect(goingNote(now, more, more, goneBack(more, teams), teams)!.bad).toBe(true);
    expect(goingNote(one('Sengun 6 pts', { gameDate: '2026-11-09' }), all, all, gone, teams)).toBeNull();
    const first = [one('Sengun 2 pts', { result: 'won' })];
    expect(goingNote(one('Sengun 6 pts'), first, first, goneBack(first, teams), teams)!.record).toBeNull();
  });
});
