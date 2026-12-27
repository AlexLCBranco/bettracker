// BT-256: a pregame moneyline is won by an early lead: the rule, the menu, the box score's biggest lead, and the question
// when it is not known.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { betCards } from '@/lib/cards';
import { betLead, canWinByLead, earlyRule } from '@/lib/earlyLead';
import { keepFacts } from '@/lib/facts';
import { NO_FILTERS, filterBets } from '@/lib/filters';
import { legMargin, marginText } from '@/lib/margin';
import { BOX_VERSION, slimBox, type BoxScores } from '@/lib/playerBox';
import { answerAsk, askOpen, boxesNeeded, movePatch, planResults, readNote, seenNote, type ResultNote } from '@/lib/results';
import { applyChange, beforeOf, betResultChanges, leadChanges } from '@/lib/settle';
import type { Bet, Leg } from '@/lib/types';
import { revertPatch } from '@/lib/undo';
import { validateBet } from '@/lib/validate';
import { bet, leg } from './helpers';

const DAY = '2026-12-26';
const G = '0022600901';
const schedule: NbaSchedule = { teams: [], games: [[G, DAY, 'BOS', 'LAL', '', '', '118-112'], ['0022600902', '2026-12-27', 'NYK', 'MIA', '', '', '100-90']] };
const lead = (away: number | null, home: number | null): BoxScores => ({ [G]: { v: BOX_VERSION, teams: [{ lead: away }, { lead: home }], periods: 4, players: [] } });
const ctx = (over: object = {}) => ({ schedule, teams: teamIndex(), notes: [] as ResultNote[], ...over });
const ml = (selection: string, over: Partial<Bet> = {}, on: Partial<Leg> = {}) => bet({ betText: '', gameDate: DAY, placedDate: DAY, legs: [leg({ sport: 'NBA', game: 'Celtics @ Lakers', market: 'ML', selection, ...on })], ...over });
const foot = (selection: string, over: Partial<Bet> = {}, on: Partial<Leg> = {}) => ml(selection, over, { sport: 'Football', game: 'Arsenal x Chelsea', ...on });
const after = (b: Bet, n: ResultNote) => {
  const x = n.bets.find((y) => y.id === b.id)!;
  return applyChange(b, { id: b.id, result: b.result, cashout: b.cashout, ...movePatch(b, x.was!, x.now!) } as never);
};

describe('the rule', () => {
  it('is for a pregame moneyline on the whole game, NBA or football', () => {
    expect(earlyRule(ml('Lakers ML'), 0)?.by).toBe(20);
    for (const [text, market] of [['Arsenal ML', ''], ['Arsenal', 'ML'], ['Arsenal to win', 'Match result'], ['Brighton & Hove ML', 'ML'], ['Schalke 04 ML', 'ML']]) expect(earlyRule(foot(text!, {}, { market: market! }), 0)?.by).toBe(2);
  });
  it('is for nothing else', () => {
    const none = [
      ml('Lakers ML', { situation: 'live' }), ml('Lakers -5.5', {}, { market: 'Spread' }), ml('Lakers ML', { part: '1h' }), ml('Nadal ML', {}, { sport: 'Tennis' }),
      foot('Arsenal ML', { situation: 'live' }), foot('Arsenal ML', { part: '1h' }), foot('Draw', {}, { market: 'ML' }), foot('Arsenal or draw', {}, { market: 'Double chance' }), foot('Arsenal', {}, { market: 'Draw no bet' }), foot('Arsenal -1.5', {}, { market: 'Handicap' }), foot('Over 2.5 goals', {}, { market: 'Total' }), foot('Arsenal to win to nil', {}, { market: '' }),
    ];
    expect(none.map((b) => earlyRule(b, 0))).toEqual(none.map(() => null));
  });
  it('the menu has it while the bet can still be won by it', () => {
    expect((['pending', 'lost', 'won', 'cash-out', 'void'] as const).map((result) => !!canWinByLead(foot('Arsenal ML', { result }), 0))).toEqual([true, true, true, false, false]);
    expect(canWinByLead(foot('Arsenal ML', { situation: 'live' }), 0)).toBeNull();
  });
});

describe('marked by hand', () => {
  it('2-0 up, then 2-2: won at full odds, with the chip on its card and in the search', () => {
    const b = foot('Arsenal ML', {}, { actual: '2-2' });
    const [c] = leadChanges([b], b, 0);
    const won = applyChange(b, c!);
    expect([won.result, won.odds, won.legs[0]!.actual, betLead(won)?.chip]).toEqual(['won', 2, '2-2', '2-goal lead']);
    expect(betCards([{ kind: 'bet', bet: won } as never])[0]!.lead).toBe('2-goal lead');
    expect(filterBets([won, b], { ...NO_FILTERS, text: 'goal lead' })).toEqual([won]);
    expect(canWinByLead(won, 0)).toBeNull();
  });
  it('a leg of a combination, and the same leg of the other splits', () => {
    const two = (over: Partial<Bet>, other: string) => ml('', { type: 'combination', dutchId: 'd', ...over, legs: [leg({ sport: 'NBA', game: 'Celtics @ Lakers', market: 'ML', selection: 'Lakers ML' }), leg({ sport: 'NBA', game: 'Knicks @ Heat', market: 'ML', selection: other })] });
    const [a, z, live] = [two({}, 'Knicks ML'), two({}, 'Heat ML'), two({ situation: 'live' }, 'Heat ML')];
    const out = leadChanges([a, z, live], a, 0).map((c) => [c.result, c.legs![0]!.result, !!c.legs![0]!.facts?.lead, !!c.legs![1]!.facts?.lead]);
    expect(out).toEqual([['pending', 'won', true, false], ['pending', 'won', true, false], ['pending', 'won', false, false]]);
  });
  it('an undo takes it off, and brings it back when the undone change took it', () => {
    const b = ml('Lakers ML');
    const change = leadChanges([b], b, 0);
    expect(beforeOf([b], change)[0]!.legs![0]).toMatchObject({ result: 'pending', facts: null });
    expect(revertPatch(b, change[0]!).legs![0]!.facts).toBeNull();
    const won = applyChange(b, change[0]!);
    expect(beforeOf([won], betResultChanges([won], won, 'lost'))[0]!.legs![0]!.facts).toEqual({ lead: true });
    expect(revertPatch(won, { result: 'lost' }).legs![0]!.facts).toEqual({ lead: true });
  });
  it('is kept while the leg is that pick and won, whoever saves it', () => {
    const b = ml('Lakers ML');
    const won = applyChange(b, leadChanges([b], b, 0)[0]!);
    const save = (patch: Partial<Bet>) => {
      const sent = { ...won, ...patch };
      const v = validateBet({ ...sent, legs: keepFacts(won, sent, sent.legs) });
      return v.ok && v.value.legs[0]!.facts?.lead === true;
    };
    const bare = (over: Partial<Leg> = {}) => won.legs.map(({ facts: _f, ...l }) => (void _f, { ...l, ...over }));
    expect(save({})).toBe(true);
    expect(save({ legs: bare({ actual: '112-118' }) })).toBe(true);
    expect(save({ result: 'lost' })).toBe(false);
    expect(save({ situation: 'live' })).toBe(false);
    expect(save({ legs: bare({ selection: 'Celtics ML' }) })).toBe(false);
    expect(save({ legs: won.legs.map((l) => ({ ...l, facts: null })) })).toBe(false);
  });
});

describe('results that come in', () => {
  it('ESPN’s box score has each team’s biggest lead', () => {
    const box = slimBox(JSON.parse(readFileSync('tests/fixtures/box-scores/0022600010.json', 'utf8')))!;
    expect(box.teams!.map((t) => t.lead)).toEqual([16, 7]);
  });
  it('lost the game: won with a lead of 20 or more, lost with less', () => {
    const b = ml('Lakers ML');
    const [n] = planResults([b], ctx({ boxes: lead(6, 22) }));
    expect([n!.said, n!.lines[0]]).toEqual(['Settled: Won', 'Lakers ML → 112-118 · lost by 6, led by 22']);
    expect(readNote(JSON.parse(JSON.stringify(n)))).toEqual(n);
    const won = after(b, n!);
    expect([won.result, won.legs[0]!.actual, betLead(won)?.chip]).toEqual(['won', '112-118', '20+ lead']);
    // the game itself was lost
    expect(marginText(legMargin({ ...won.legs[0]!, text: 'Lakers ML', result: 'won' })!)).toBe('lost by 6');
    // and its undo
    expect(movePatch(won, n!.bets[0]!.now!, n!.bets[0]!.was!)).toMatchObject({ result: 'pending', legs: [{ actual: '', facts: { lead: undefined } }] });
    expect(planResults([b], ctx({ boxes: lead(6, 20) }))[0]!.said).toBe('Settled: Won');
    const [l] = planResults([b], ctx({ boxes: lead(6, 19) }));
    expect([l!.said, l!.lines[0]]).toEqual(['Settled: Lost', 'Lakers ML → 112-118 · lost by 6, led by 19']);
  });
  it('a live one is lost whatever the lead, and one that won needs no box score', () => {
    expect(planResults([ml('Lakers ML', { situation: 'live' })], ctx({ boxes: lead(6, 25) }))[0]!.said).toBe('Settled: Lost');
    expect(planResults([ml('Celtics ML')], ctx())[0]!.said).toBe('Settled: Won');
    expect(boxesNeeded([ml('Celtics ML'), ml('Lakers ML', { situation: 'live' })], ctx())).toEqual([]);
    expect(boxesNeeded([ml('Lakers ML')], ctx())).toEqual([G]);
  });
  it('not known: left open and asked, once', () => {
    const b = ml('Lakers ML');
    // not there yet: the next visit looks again
    expect(planResults([b], ctx())).toEqual([]);
    expect(planResults([b], ctx({ boxes: {} }))).toEqual([]);
    // asked for, and still not there after the next day's games
    expect(planResults([b], ctx({ boxes: {}, asked: [G] }))[0]!.kind).toBe('unread');
    const [n] = planResults([b], ctx({ boxes: lead(null, null) }));
    expect([n!.said, n!.lines[0]]).toEqual(['Left to you', 'Lakers ML → Lost the game. Did they lead by 20+? (112-118)']);
    expect(after(b, n!).result).toBe('pending');
    expect(readNote(JSON.parse(JSON.stringify(n)))).toEqual(n);
    expect(seenNote(n!).asks).toBeUndefined();
    expect(planResults([b], ctx({ boxes: lead(null, null), notes: [n!] }))).toEqual([]);

    const ask = n!.asks![0]!;
    const answered = (yes: boolean) => applyChange(b, answerAsk(ask, [b], yes)[0]!);
    expect([answered(true).result, answered(true).legs[0]!.actual, betLead(answered(true))?.chip]).toEqual(['won', '112-118', '20+ lead']);
    expect([answered(false).result, betLead(answered(false))]).toEqual(['lost', null]);
    expect(askOpen(ask, [answered(true)])).toEqual([]);
    expect(answerAsk(ask, [answered(false)], true)).toEqual([]);
  });
  it('one BT-246 had marked lost by the score alone is put right, and only by a lead', () => {
    const b = ml('Lakers ML', { result: 'lost' }, { actual: '112-118' });
    const old = { id: 'n', at: 'x', kind: 'settled', key: '', name: '', said: '', lines: [], bets: [{ id: b.id, picks: [`${G}|LAL`], stamp: '' }], seen: true } as ResultNote;
    expect(planResults([b], ctx({ boxes: lead(6, 22), notes: [old] }))[0]!.said).toBe('Corrected: Lost → Won');
    expect(planResults([{ ...b, result: 'won' }], ctx({ boxes: lead(6, 12), notes: [old] }))).toEqual([]);
    expect(planResults([b], ctx({ boxes: lead(6, 22), notes: [{ ...old, undone: true }] }))).toEqual([]);
  });
  it('one he had marked won himself gets the chip', () => {
    const [n] = planResults([ml('Lakers ML', { result: 'won' }, { actual: '112-118' })], ctx({ boxes: lead(6, 22) }));
    expect([n!.kind, n!.bets[0]!.now!.legs[0]!.lead]).toEqual(['filled', true]);
  });
});
