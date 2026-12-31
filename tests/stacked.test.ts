// BT-339: a no brainer on what an open one is on already: what is asked, and the words on the rows.
import { describe, expect, it } from 'vitest';
import { teamIndex } from '@/lib/boxScore';
import { betCards } from '@/lib/cards';
import { pickMarks } from '@/lib/pickMarks';
import { DOUBLE, STACKED, stackMarks, stackWarnings } from '@/lib/stacked';
import type { Bet, Leg } from '@/lib/types';
import { bet, leg } from './helpers';

const teams = teamIndex();
const on = { sport: 'NBA', game: 'Sixers @ Knicks', market: 'Points' };
const nb = (selection: string, over: Partial<Bet> = {}, l: Partial<Leg> = {}) => bet({ noBrainer: true, betText: '', part: '4q', stake: 100, unitSize: 100, ...over, legs: [leg({ ...on, selection, result: over.result ?? 'pending', ...l })] });
const pair = (id: string, selection: string, over: Partial<Bet> = {}) => [nb(selection, { ...over, pair: { id, n: 1 } }), nb(selection, { ...over, pair: { id, n: 2 } })];
const asked = (b: Bet, bets: Bet[], without?: Set<string>) => stackWarnings([b], bets, teams, {}, undefined, without);
const words = (bets: Bet[]) => {
  const m = stackMarks(bets, teams);
  return bets.map((b) => b.legs.flatMap((l) => m.get(l.id) ?? []));
};

describe('what is asked', () => {
  it('the same line, open: how many and how much is on it', () => {
    expect(asked(nb('Maxey 2 4q pts'), pair('p', 'Maxey 2 4q pts'))).toEqual(['You already have 2 no brainers on Maxey 2 4q pts (2u).']);
    expect(asked(nb('Maxey 2+ pts'), [nb('Maxey 2 pts', { unitSize: null })])).toEqual([expect.stringMatching(/^You already have 1 no brainer on Maxey 2 pts · 4Q \(R\$\s100,00\)\.$/)]);
  });
  it('another line: the easier one takes both', () => {
    const line = 'If Maxey misses 2, both lose.';
    expect(asked(nb('Maxey 2 4q pts'), pair('p', 'Maxey 4 4q pts'))).toEqual([`You already have 2 no brainers on Maxey 4 4q pts. ${line}`]);
    expect(asked(nb('Maxey 4 4q pts'), [nb('Maxey 2 4q pts')])).toEqual([`You already have 1 no brainer on Maxey 2 4q pts. ${line}`]);
    expect(asked(nb('Maxey under 8.5 pts'), [nb('Maxey under 6.5 pts')])[0]).toContain('If Maxey under 8.5 pts · 4Q misses, both lose.');
  });
  it('a team: its win and its spread', () => {
    const team = (selection: string) => nb(selection, { part: 'full' }, { market: 'Spread' });
    expect(asked(team('Knicks -5.5'), [team('Knicks ML')])).toEqual(['You already have 1 no brainer on Knicks ML. If Knicks ML misses, both lose.']);
    expect(asked(team('Knicks +5.5'), [team('Knicks ML')])[0]).toContain('If Knicks +5.5 misses, both lose.');
  });
  it('nothing for a settled one, a plain bet, another part, stat, game or side', () => {
    const now = nb('Maxey 2 4q pts');
    const others = [nb('Maxey 2 4q pts', { result: 'won' }), nb('Maxey 2 4q pts', { noBrainer: false }), nb('Maxey 2 pts', { part: '3q' }), nb('Maxey 2 4q ass', {}, { market: 'Assists' }), nb('Maxey 2 4q pts', { gameDate: '2026-11-22' }), nb('Maxey under 9.5 pts'), nb('Brunson 2 4q pts')];
    expect(asked(now, others)).toEqual([]);
    expect(asked({ ...now, noBrainer: false }, [nb('Maxey 2 4q pts')])).toEqual([]);
    const there = nb('Maxey 2 4q pts');
    expect(asked(now, [there], new Set([there.id]))).toEqual([]);
  });
  it('a "More" bet from another moment is another pick', () => {
    const more = (had: number | null, timeLeft = '') => nb('Maxey 2 more pts', { part: 'more', had, timeLeft });
    expect(asked(more(20), [more(12)])).toEqual([]);
    expect(asked(more(null, 'Q4 5:00'), [more(null, 'Q3 5:00')])).toEqual([]);
    expect(asked(more(null), [more(null)])).toEqual([]);
    expect(asked(more(12), [more(12)])).toHaveLength(1);
  });
  it('one leg of a combination is enough, and a dutch is one', () => {
    const combo = bet({ type: 'combination', legs: [leg({ ...on, selection: 'Maxey 2 4q pts', part: '4q', noBrainer: true }), leg({ ...on, selection: 'Brunson 9 pts' })] });
    expect(asked(combo, [nb('Maxey 2 4q pts')])).toHaveLength(1);
    expect(asked(nb('Brunson 9 pts', { part: 'full' }), [combo])).toEqual([]);
    const dutch = [nb('Maxey 2 4q pts', { dutchId: 'd' }), nb('Maxey 2 4q pts', { dutchId: 'd' })];
    expect(asked(nb('Maxey 2 4q pts'), dutch)).toEqual(['You already have 1 no brainer on Maxey 2 4q pts (2u).']);
  });
});

describe('the words on the rows', () => {
  it('the picture: two pairs on 2 are both, the pair on 4 is stacked only', () => {
    const bets = [...pair('a', 'Maxey 4 4q pts'), ...pair('b', 'Maxey 2 4q pts'), ...pair('c', 'Maxey 2 4q pts')];
    expect(words(bets)).toEqual([[STACKED], [STACKED], [DOUBLE, STACKED], [DOUBLE, STACKED], [DOUBLE, STACKED], [DOUBLE, STACKED]]);
    // the first two gone: nothing is stacked any more
    expect(words(bets.slice(2))).toEqual([[DOUBLE], [DOUBLE], [DOUBLE], [DOUBLE]]);
    expect(words(bets.slice(4))).toEqual([[], []]);
  });
  it('one no brainer logged twice is no double, nor is a dutch logged twice or a plain bet on it', () => {
    const dutch = (id: string, n: 1 | 2) => [nb('Maxey 2 4q pts', { dutchId: id, pair: { id: 'x', n } }), nb('Brunson 2 4q pts', { dutchId: id, pair: { id: 'y', n } })];
    expect(words([...dutch('d', 1), ...dutch('e', 2)]).flat()).toEqual([]);
    expect(words([nb('Maxey 2 4q pts'), nb('Maxey 2 4q pts', { noBrainer: false })]).flat()).toEqual([]);
  });
  it('stacked only while both are open; a double stays', () => {
    expect(words([nb('Maxey 2 4q pts', { result: 'won' }), nb('Maxey 4 4q pts')]).flat()).toEqual([]);
    expect(words([nb('Maxey 2 4q pts', { result: 'won' }), nb('Maxey 2 4q pts', { result: 'won' })])).toEqual([[DOUBLE], [DOUBLE]]);
  });
  it('are on the cards too: the whole bet\'s, or the leg\'s', () => {
    const combo = bet({ type: 'combination', legs: [leg({ ...on, selection: 'Maxey 2 4q pts', part: '4q', noBrainer: true }), leg({ ...on, selection: 'Brunson 9 pts' })] });
    const all = [nb('Maxey 2 4q pts'), combo];
    const cards = betCards(all.map((b) => ({ kind: 'bet', bet: b })), { all, marks: pickMarks(all, teams) });
    expect(cards[0]!.marks).toEqual([DOUBLE]);
    expect([cards[1]!.marks, ...cards[1]!.lines.map((l) => l.marks)]).toEqual([undefined, [DOUBLE], undefined]);
  });
});
