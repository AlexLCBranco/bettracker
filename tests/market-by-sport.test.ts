// BT-98: market and selection suggestions come only from bets of the same sport, never another sport's.
import { describe, expect, it } from 'vitest';
import { buildIndex, suggest } from '@/lib/autocomplete';
import { bet, leg } from './helpers';

const NOW = Date.parse('2026-12-13T12:00:00Z');
const at = (daysAgo: number) => new Date(NOW - daysAgo * 86_400_000).toISOString();

const idx = buildIndex([
  bet({ legs: [leg({ sport: 'Football', game: 'Man City x Chelsea', market: 'BTTS', selection: 'Yes' })], createdAt: at(1) }),
  bet({ legs: [leg({ sport: 'Football', game: 'Man City x Chelsea', market: '3GBTTS', selection: 'Haaland 2+ goals' })], createdAt: at(2) }),
  bet({ legs: [leg({ sport: 'Basketball', game: 'Lakers vs Celtics', market: 'Points', selection: 'LeBron 25+ pts' })], createdAt: at(3) }),
]);

describe('BT-98', () => {
  it('a basketball bet never gets a football market, also when basketball has no match', () => {
    expect(suggest(idx, 'market', '', { sport: 'Basketball', now: NOW })).toEqual(['Points']);
    expect(suggest(idx, 'market', 'btts', { sport: 'Basketball', now: NOW })).toEqual([]);
    expect(suggest(idx, 'selection', 'haaland', { sport: 'Basketball', now: NOW })).toEqual([]);
  });

  it('a football bet never gets an NBA market or selection, also when football has no match', () => {
    expect(suggest(idx, 'market', '', { sport: 'Football', now: NOW })).toEqual(['BTTS', '3GBTTS']);
    expect(suggest(idx, 'market', 'points', { sport: 'Football', now: NOW })).toEqual([]);
    expect(suggest(idx, 'selection', 'lebron', { sport: 'football', now: NOW })).toEqual([]);
  });

  it('with no sport set, the sport comes from a game used before', () => {
    expect(suggest(idx, 'market', '', { game: 'Lakers vs Celtics', now: NOW })).toEqual(['Points']);
    expect(suggest(idx, 'market', '', { game: 'man city x chelsea', now: NOW })).toEqual(['BTTS', '3GBTTS']);
  });

  it('with no sport and a new or empty game, nothing is suggested', () => {
    expect(suggest(idx, 'market', '', { game: 'Knicks vs Heat', now: NOW })).toEqual([]);
    expect(suggest(idx, 'selection', '', { now: NOW })).toEqual([]);
  });
});
