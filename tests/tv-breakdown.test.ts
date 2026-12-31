// BT-329: Analytics' "TV game" breakdown: NBA bets only, a dutch or a chain by all of its bets.
import { describe, expect, it } from 'vitest';
import { breakdown, dimensionTitle } from '@/lib/analytics';
import { countBets } from '@/lib/dutch';
import { applyGroups, groupHref } from '@/lib/groupFilter';
import { isNbaLeg } from '@/lib/nbaBets';
import { bet, dutchBets, leg } from './helpers';

const nba = { legs: [leg({ sport: 'NBA' })] };
const tv = bet({ ...nba, tvGame: true, result: 'won' });
const off = bet({ ...nba, result: 'lost' });
const football = bet({ tvGame: true, result: 'won', legs: [leg({ sport: 'Football', game: 'Arsenal x Chelsea' })] });
const both = bet({ type: 'combination', tvGame: true, result: 'won', legs: [leg({ sport: 'NBA' }), leg({ sport: 'Football', game: 'Arsenal x Chelsea' })] });
const dutch = dutchBets('d', [{ ...nba, tvGame: true, odds: 3, result: 'won' }, { ...nba, tvGame: true, odds: 3, result: 'lost' }]);
const chain = [bet({ ...nba, rolloverId: 'r', banked: true, tvGame: true, result: 'won', odds: 1.3 }), bet({ ...nba, rolloverId: 'r', result: 'won', odds: 1.5, stake: 130, placedDate: '2026-11-21' })];
const all = [tv, off, football, both, ...dutch, ...chain];

describe('BT-329', () => {
  it('has a row for TV games, one for the others and one for a chain on both, of NBA bets only', () => {
    expect(breakdown(all, 'tv').map((r) => [r.label, r.bets, r.wins, r.losses])).toEqual([
      ['TV game', 2, 2, 0],
      ['Not a TV game', 1, 0, 1],
      ['Mixed', 1, 1, 0],
    ]);
    expect(dimensionTitle('tv')).toBe('TV game (NBA only)');
    expect(breakdown([football, both], 'tv')).toEqual([]);
  });
  it('each row opens its bets', () => {
    for (const r of breakdown(all, 'tv')) expect(countBets(applyGroups(all, [{ kind: 'tv', key: r.key }])).count).toBe(r.bets);
    expect(applyGroups(all, [{ kind: 'tv', key: 'mixed' }]).map((b) => b.id)).toEqual(chain.map((b) => b.id));
    expect(groupHref([{ kind: 'tv', key: 'tv' }])).toBe('/?tv=tv');
  });
  it('an NBA leg is known by its sport, else by its two teams', () => {
    const is = (over: Parameters<typeof leg>[0]) => isNbaLeg(leg(over));
    expect([is({ sport: 'Basketball' }), is({ sport: '' }), is({ sport: '', game: 'Real x Celtics' }), is({ sport: '', game: '' }), is({ sport: 'WNBA' }), is({ sport: 'Basketball', league: 'Euroleague' })]).toEqual([true, true, false, false, false, false]);
  });
});
