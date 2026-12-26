// BT-233: Analytics counts the "Special game" occasions, one row each; each row opens exactly its bets.
import { describe, expect, it } from 'vitest';
import { breakdown } from '@/lib/analytics';
import { applyGroups, groupHref, matchGroup, parseGroups } from '@/lib/groupFilter';
import { bet } from './helpers';

const TRADE = 'Trade between both teams';
const bets = [
  bet({ special: [TRADE], dutchId: 'd', result: 'won', odds: 3 }),
  bet({ special: [TRADE], dutchId: 'd', result: 'lost' }),
  bet({ special: ['trade between both teams', 'Rivalry'], result: 'lost' }),
  bet({ special: [], result: 'won' }),
  bet({ tvGame: true, result: 'won' }),
];

describe('Analytics by special game', () => {
  it('has a row per occasion, a dutch once, a bet on two in both, the rest last', () => {
    expect(breakdown(bets, 'special').map((r) => [r.label, r.bets, r.wins, r.losses, r.profit])).toEqual([
      [TRADE, 2, 1, 1, 0],
      ['Rivalry', 1, 0, 1, -100],
      ['Special', 1, 1, 0, 100],
      ['Not special', 1, 1, 0, 100],
    ]);
  });
  it('opens the bets of a row, through the address', () => {
    const open = (key: string) => {
      const [g] = parseGroups(new URLSearchParams(groupHref([{ kind: 'special', key }]).slice(2)));
      return [matchGroup(bets, g!).label, applyGroups(bets, [g!]).map((b) => bets.indexOf(b))];
    };
    expect(breakdown(bets, 'special').map((r) => open(r.key))).toEqual([[TRADE, [0, 1, 2]], ['Rivalry', [2]], ['Special', [3]], ['Not special', [4]]]);
  });
});
