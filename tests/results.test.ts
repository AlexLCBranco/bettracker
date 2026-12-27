// BT-246: a moneyline's score and margin, what is settled and corrected once a game is final, and what is left alone.
import { describe, expect, it } from 'vitest';
import { breakdown } from '@/lib/analytics';
import { slimSchedule, teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { matchGroup } from '@/lib/groupFilter';
import { closeness, marginText, moneylineTeam, scoreMargin } from '@/lib/margin';
import { applyChange } from '@/lib/settle';
import { movePatch, planResults, readNote, seenNote, unseen, type ResultNote } from '@/lib/results';
import { otherActuals } from '@/lib/sameActual';
import type { Bet, Leg } from '@/lib/types';
import { bet, leg } from './helpers';

const DAY = '2026-12-27';
const game = (id: string, date: string, away: string, home: string, score = '', ot = ''): NbaSchedule['games'][number] => [id, date, away, home, `${date}T23:30:00Z`, '', score, ot];
const schedule: NbaSchedule = {
  teams: [],
  games: [game('g1', DAY, 'BOS', 'LAL', '118-112'), game('g2', DAY, 'NYK', 'MIA', '115-118', 'OT'), game('g3', DAY, 'DEN', 'GSW'), game('g4', '2026-12-20', 'BOS', 'NYK', '100-90'), game('g5', DAY, 'SAC', 'UTA', '99-90')],
};
const ctx = (notes: ResultNote[] = []) => ({ schedule, teams: teamIndex(), notes });
const ml = (selection: string, over: Partial<Bet> = {}, on: Partial<Leg> = {}) => bet({ betText: '', gameDate: DAY, placedDate: DAY, legs: [leg({ sport: 'NBA', game: 'Celtics @ Lakers', market: 'ML', selection, ...on })], ...over });
/** The bets as the notes leave them. */
const after = (bets: Bet[], notes: ResultNote[]) =>
  bets.map((b) => {
    const n = notes.flatMap((x) => x.bets).find((x) => x.id === b.id);
    const p = n && movePatch(b, n.was!, n.now!);
    return p ? applyChange(b, { id: b.id, result: b.result, cashout: b.cashout, ...p } as never) : b;
  });

describe('the margin (BT-246)', () => {
  it('says by how much, for a win, a loss and overtime', () => {
    expect(marginText(scoreMargin('118-112', 'won')!)).toBe('won by 6');
    expect(marginText(scoreMargin('111-112', 'lost')!)).toBe('lost by 1');
    expect(marginText(scoreMargin('118-115 OT', 'pending')!)).toBe('won by 3 in OT');
    // typed the other way round: the result says who won
    expect(marginText(scoreMargin('112-118', 'won')!)).toBe('won by 6');
    expect(scoreMargin('34 pts', 'won')).toBeNull();
    expect(scoreMargin('2-1', 'won')).toBeNull();
  });
  it('is close at 8, not at 9', () => {
    expect(scoreMargin('108-100', 'won')!.close).toBe(true);
    expect(scoreMargin('100-108', 'lost')!.close).toBe(true);
    expect(scoreMargin('109-100', 'won')!.close).toBe(false);
  });
  it('reads a whole game moneyline of an NBA team only', () => {
    const team = (text: string, market = '', over = {}) => moneylineTeam({ text, market, sport: 'NBA', ...over });
    expect(team('Celtics ML')).toBe('BOS');
    expect(team('Golden State Warriors to win')).toBe('GSW');
    expect(team('Celtics', 'Moneyline')).toBe('BOS');
    for (const [t, m] of [['Celtics', 'Spread'], ['Celtics -5.5', 'ML'], ['Celtics over 110', ''], ['Jokic 25+ pts', 'Points'], ['Celtics 1H', 'ML'], ['Celtics', '1H ML'], ['Flamengo ML', 'ML']]) expect(team(t!, m)).toBeNull();
    expect(team('Celtics ML', 'ML', { part: '2h' })).toBeNull();
    expect(team('Wizards ML', 'ML', { sport: 'Football' })).toBeNull();
  });
  it('reads overtime from the feed', () => {
    const t = (teamTricode: string, score: number) => ({ teamId: 1, teamTricode, score });
    const raw = (gameStatusText: string) => ({ leagueSchedule: { gameDates: [{ games: [{ gameId: '1', gameDateEst: '2026-12-23T00:00:00Z', gameStatus: 3, gameStatusText, awayTeam: t('POR', 104), homeTeam: t('BOS', 107) }] }] } });
    expect(slimSchedule(raw('Final/OT')).games[0]!.slice(6)).toEqual(['104-107', 'OT']);
    expect(slimSchedule(raw('Final')).games[0]!.slice(6)).toEqual(['104-107']);
  });
});

describe('results come in (BT-246)', () => {
  it('fills the score from the bet’s side and settles, home or away, won or lost', () => {
    const bets = [ml('Celtics ML'), ml('Lakers ML', { situation: 'live' }), ml('Heat ML', {}, { game: 'Knicks @ Heat' })];
    const notes = planResults(bets, ctx());
    expect(notes.map((n) => [n.kind, n.said, n.lines[0]])).toEqual([
      ['settled', 'Settled: Won', 'Celtics ML → 118-112 · won by 6'],
      ['settled', 'Settled: Lost', 'Lakers ML → 112-118 · lost by 6'],
      ['settled', 'Settled: Won', 'Heat ML → 118-115 OT · won by 3 in OT'],
    ]);
    expect(after(bets, notes).map((b) => [b.result, b.legs[0]!.actual])).toEqual([['won', '118-112'], ['lost', '112-118'], ['won', '118-115 OT']]);
  });
  it('corrects one marked the other way, only fills one marked right, and never writes over what he typed', () => {
    const bets = [ml('Celtics ML', { result: 'lost' }), ml('Celtics ML', { result: 'won' }), ml('Celtics ML', {}, { actual: 'easy' }), ml('Celtics ML', { result: 'won' }, { actual: '118 x 112' })];
    const notes = planResults(bets, ctx());
    expect(notes.map((n) => [n.bets[0]!.id, n.said])).toEqual([[bets[0]!.id, 'Corrected: Lost → Won'], [bets[1]!.id, 'Filled in'], [bets[2]!.id, 'Settled: Won']]);
    expect(after(bets, notes).map((b) => [b.result, b.legs[0]!.actual])).toEqual([['won', '118-112'], ['won', '118-112'], ['won', 'easy'], ['won', '118 x 112']]);
  });
  it('leaves alone: no final yet, an older game, another market, a part of the game, football', () => {
    const bets = [
      ml('Nuggets ML', {}, { game: 'Nuggets @ Warriors' }),
      ml('Celtics ML', { gameDate: '2026-12-20' }, { game: 'Celtics @ Knicks' }),
      ml('Celtics -5.5', {}, { market: 'Spread' }),
      ml('over 220.5', {}, { market: 'Total' }),
      ml('Celtics ML', { part: '1h' }),
      ml('Celtics ML', {}, { game: 'Celtics @ Rangers', sport: 'Football' }),
      ml('Kings ML', {}, { game: '', sport: 'NHL' }),
      // a game its team does not play in
      ml('Heat ML'),
    ];
    expect(planResults(bets, ctx())).toEqual([]);
  });
  it('finds the game of a pick that names none', () => {
    expect(planResults([ml('Kings ML', {}, { game: '' })], ctx())[0]!.said).toBe('Settled: Won');
  });
  it('a cash-out, a void and a half keep their result: only the score is filled in', () => {
    const bets = (['cash-out', 'void', 'half-won'] as const).map((result) => ml('Lakers ML', { result, cashout: result === 'cash-out' ? 120 : null }));
    const notes = planResults(bets, ctx());
    expect(notes.map((n) => n.kind)).toEqual(['filled', 'filled', 'filled']);
    expect(after(bets, notes).map((b) => [b.result, b.cashout])).toEqual([['cash-out', 120], ['void', null], ['half-won', null]]);
  });
  it('settles the legs of a combination, and the bet with them', () => {
    // live: a pregame one waits for the biggest lead (BT-256)
    const two = (...sel: [string, string][]) => ml('', { situation: 'live', type: 'combination', legs: sel.map(([selection, g]) => leg({ sport: 'NBA', market: 'ML', selection, game: g })) });
    const bets = [two(['Celtics ML', 'Celtics @ Lakers'], ['Heat ML', 'Knicks @ Heat']), two(['Celtics ML', 'Celtics @ Lakers'], ['Nuggets ML', 'Nuggets @ Warriors']), two(['Lakers ML', 'Celtics @ Lakers'], ['Nuggets ML', 'Nuggets @ Warriors'])];
    const notes = planResults(bets, ctx());
    expect(notes.map((n) => n.said)).toEqual(['Settled: Won', 'Filled in', 'Settled: Lost']);
    expect(after(bets, notes).map((b) => [b.result, ...b.legs.map((l) => l.result)])).toEqual([['won', 'won', 'won'], ['pending', 'won', 'pending'], ['lost', 'lost', 'pending']]);
  });
  it('a dutch is one line, and so are two identical bets', () => {
    const dutch = [ml('Celtics ML', { dutchId: 'd' }), ml('Lakers ML', { dutchId: 'd', situation: 'live' })];
    const pair = ([1, 2] as const).map((n) => ml('Heat ML', { pair: { id: 'p', n } }, { game: 'Knicks @ Heat' }));
    const notes = planResults([...dutch, ...pair], ctx());
    expect(notes.map((n) => [n.key, n.bets.length])).toEqual([['dutch:d', 2], [`bet:${pair[0]!.id}`, 2]]);
    expect(notes[1]!.name).toBe('Heat ML ×2');
    // half of it still waits
    const half = [ml('Celtics ML', { dutchId: 'e' }), ml('Nuggets ML', { dutchId: 'e' }, { game: 'Nuggets @ Warriors' })];
    expect(planResults(half, ctx())[0]!.said).toBe('Partly settled');
  });
  it('is done once: marked otherwise after it, or undone, a bet is not touched again', () => {
    const bets = [ml('Celtics ML')];
    const notes = planResults(bets, ctx());
    const [won] = after(bets, notes);
    expect(planResults([{ ...won!, result: 'lost' }], ctx(notes))).toEqual([]);
    expect(planResults([{ ...won!, result: 'lost' }], ctx(notes.map(seenNote)))).toEqual([]);
    const undone = notes.map((n) => ({ ...n, undone: true }));
    expect(planResults(bets, ctx(undone))).toEqual([]);
    // another pick on it later too
    expect(planResults([{ ...bets[0]!, legs: [leg({ sport: 'NBA', market: 'ML', selection: 'Heat ML', game: 'Knicks @ Heat' })] }], ctx(undone))).toEqual([]);
  });
  it('undo puts a bet back, but not what he changed since', () => {
    const b = ml('Celtics ML', { result: 'lost' });
    const [n] = planResults([b], ctx());
    const { was, now } = n!.bets[0]!;
    const [won] = after([b], [n!]);
    expect(movePatch(won!, now!, was!)).toMatchObject({ result: 'lost', legs: [{ actual: '' }] });
    expect(movePatch({ ...won!, result: 'cash-out', legs: [{ ...won!.legs[0]!, actual: 'mine' }] }, now!, was!)).toBeNull();
  });
  it('a note survives being stored, and a seen one is off the notice', () => {
    const [n] = planResults([ml('Celtics ML')], ctx());
    expect(readNote(JSON.parse(JSON.stringify(n)))).toEqual(n);
    expect(readNote({ ...n, bets: [] })).toBeNull();
    expect(unseen([n!, seenNote({ ...n!, id: 'x' })])).toEqual([n]);
  });
});

describe('close games in Analytics (BT-246)', () => {
  const settled = [ml('Celtics ML', { result: 'won' }, { actual: '118-112' }), ml('Lakers ML', { result: 'lost' }, { actual: '100-109' }), ml('Heat ML', { result: 'lost' })];
  it('splits the moneyline line, and each line opens its bets', () => {
    const rows = breakdown([...settled, ml('Jokic 25+ pts', { result: 'won' }, { market: 'Points' })], 'market');
    expect(rows.map((r) => [r.key, r.bets, r.parent])).toEqual([['ml', 3, undefined], ['ml:close', 1, 'ml'], ['ml:clear', 1, 'ml'], ['ml:none', 1, 'ml'], ['points', 1, undefined]]);
    const hit = matchGroup(settled, { kind: 'market', key: 'ml:close' });
    expect(hit).toEqual({ bets: [settled[0]], label: 'ML · Close (8 or less)' });
    expect(closeness(settled[1]!)).toBe('clear');
  });
  it('does not split a market with no score', () => {
    expect(breakdown([settled[2]!], 'market')).toHaveLength(1);
  });
});

it('a score with and without its overtime is the same score', () => {
  const bets = [ml('Celtics ML', {}, { actual: '118-115 OT' }), ml('Celtics ML', {}, { actual: '118-115' })];
  expect(otherActuals(bets, teamIndex()).size).toBe(0);
});
