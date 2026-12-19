// BT-130: what the app can know about a PP having started (settled leg, NBA tip-off passed, combo part dated before
// today), and "not known" for everything else. Run in several time zones: the days are local ones.
import { describe, expect, it } from 'vitest';
import { NO_SCHEDULE, teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { DEFAULT_TIERS, type PPBatch, type PPLeg } from '@/lib/pp';
import { firstChoice, legStart, poolChoices, ticketStart } from '@/lib/ppReplace';

const schedule: NbaSchedule = {
  teams: [],
  games: [
    ['1', '2026-12-18', 'NYK', 'WAS', '2026-12-18T17:00:00Z'],
    ['2', '2026-12-20', 'BOS', 'MIA', '2026-12-20T17:00:00Z'],
    // the same two teams twice in a week
    ['3', '2026-12-18', 'DEN', 'OKC', '2026-12-18T17:00:00Z'],
    ['4', '2026-12-21', 'OKC', 'DEN', '2026-12-21T17:00:00Z'],
    ['5', '2026-12-18', 'LAL', 'SAC', ''],
    ['6', '2026-11-02', 'CHI', 'CLE', '2026-11-02T17:00:00Z'],
  ],
};
const nba = { schedule, teams: teamIndex() };
const now = Date.parse('2026-12-19T17:00:00Z');
const leg = (id: string, game: string, over: Partial<PPLeg> = {}): PPLeg => ({ id, sport: 'Basketball', game, market: '', selection: id, odds: 2, tier: 'major', result: 'pending', actual: '', note: '', parts: [], ...over });
const state = (l: PPLeg, placed = '2026-12-17') => legStart(l, placed, nba, now);
const part = (selection: string, date: string, game = '', sport = 'Basketball') => ({ sport, date, game, market: '', selection, odds: 2 });

describe('has a leg started', () => {
  it('won or lost: yes; void: it no longer says anything', () => {
    expect(state(leg('A', '', { result: 'won' }))).toEqual({ state: 'started', why: 'A won' });
    expect(state(leg('A', '', { result: 'lost' })).state).toBe('started');
    expect(state(leg('A', 'Knicks @ Wizards', { result: 'void' })).state).toBe('not');
  });
  it('an NBA game: by its tip-off', () => {
    expect(state(leg('A', 'Knicks @ Wizards'))).toEqual({ state: 'started', why: 'Knicks @ Wizards started' });
    expect(state(leg('A', 'Celtics vs Heat'))).toEqual({ state: 'not', why: '' });
  });
  it('never a guess: two meetings that disagree, no known time, not in the week, football, not NBA, no schedule', () => {
    for (const g of ['Nuggets @ Thunder', 'Lakers @ Kings', 'Bulls @ Cavs', 'Real Madrid vs Sevilla', '']) expect(state(leg('A', g)).state).toBe('unknown');
    expect(state(leg('A', 'Knicks @ Wizards', { sport: 'Football' })).state).toBe('unknown');
    expect(legStart(leg('A', 'Knicks @ Wizards'), '2026-12-17', { schedule: NO_SCHEDULE, teams: teamIndex() }, now).state).toBe('unknown');
  });
  it('a combo: a part dated before today, or a part’s game; a void part is left out', () => {
    const combo = (...parts: PPLeg['parts']) => state(leg('K', '', { parts }));
    expect(combo(part('P', '2026-12-17', 'x v y', 'Football'), part('Q', '2026-12-20', 'Celtics @ Heat'))).toEqual({ state: 'started', why: 'P was on 17/12' });
    expect(combo({ ...part('P', '2026-12-17', 'x v y', 'Football'), void: true }, part('Q', '2026-12-20', 'Celtics @ Heat')).state).toBe('not');
    expect(combo(part('P', '2026-12-20', 'x v y', 'Football'), part('Q', '2026-12-20', 'Celtics @ Heat')).state).toBe('unknown');
    // the part's day tells the two meetings apart
    expect(combo(part('Q', '2026-12-21', 'Nuggets @ Thunder'), part('R', '2026-12-20', 'Celtics @ Heat')).state).toBe('not');
  });
});

describe('a PP', () => {
  const legs = [leg('x', 'Celtics @ Heat'), leg('s', 'Knicks @ Wizards'), leg('u', 'Real Madrid vs Sevilla'), leg('y', 'Celtics vs Heat')];
  const t = (legIds: string[]) => ({ id: 't', number: 1, legIds, placed: false, oddsOverride: null, stake: 1 });
  const b: PPBatch = { id: 'b', name: '', placedDate: '2026-12-17', book: '', stake: 1, targetOdds: 20, money: 'real', scheme: null, notes: '', tiers: DEFAULT_TIERS, legs, tickets: [], createdAt: '', updatedAt: '' };
  it('started as soon as one leg is, "not known" when nothing has but one cannot be told', () => {
    expect(ticketStart(t(['x', 'u', 's']), b, nba, now)).toEqual({ state: 'started', why: 'Knicks @ Wizards started' });
    expect(ticketStart(t(['x', 'u']), b, nba, now).state).toBe('unknown');
    expect(ticketStart(t(['x', 'y']), b, nba, now).state).toBe('not');
  });
  it('sets the first choice; not known counts as not started', () => {
    expect(firstChoice(t(['x', 's']), b, 'x', nba, now)).toBe('keep');
    expect(firstChoice(t(['x', 'u']), b, 'x', nba, now)).toBe('swap');
  });
  it('a pool leg known to have started is not offered', () => expect(poolChoices(b, 'x', nba, now).map((l) => l.id)).toEqual(['u', 'y']));
});
