// BT-323: the bets behind the day's "At stake" and "If all win" add up to both numbers.
import { describe, expect, it } from 'vitest';
import { bet, leg } from './helpers';
import { teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { betsOfDay, dayMoney } from '@/lib/dayRail';
import { dayStakes } from '@/lib/dayStakes';
import type { Bet, Money } from '@/lib/types';

const DAY = '2026-12-14';
const schedule: NbaSchedule = {
  teams: [],
  games: [
    ['1', DAY, 'PHI', 'ORL', `${DAY}T23:30:00Z`],
    ['2', DAY, 'TOR', 'CHA', `${DAY}T23:00:00Z`],
  ],
};
const teams = teamIndex();
const at = (n: number) => ({ createdAt: `2026-12-14T1${n}:00:00.000Z` });
const on = (selection: string, game: string, over: Partial<Bet> = {}) => bet({ gameDate: DAY, placedDate: DAY, stake: 100, odds: 2, betText: selection, legs: [leg({ selection, game, sport: 'NBA' })], ...over });
const ladder = { goalRungs: null, goalAmount: null, taken: false };
const [ORL, CHA] = ['76ers @ Magic', 'Raptors @ Hornets'];

const list = (bets: Bet[], money: Money = 'real') => dayStakes(betsOfDay(bets, DAY), money, { all: bets, schedule, teams });
const blocks = (bets: Bet[], money?: Money) => list(bets, money).groups.flatMap((g) => g.blocks);
const added = (bets: Bet[], money: Money, k: 'stake' | 'adds', unit: 'money' | 'units') => Math.round(blocks(bets, money).flatMap((b) => b.lines).reduce((s, l) => s + l[k][unit]!, 0) * 100) / 100;

const u = { money: 'hypothetical' as const, unitSize: 1000 };
const mixed = [
  on('Solo', ORL, { ...u, stake: 1000, odds: 1.87 }),
  on('Over', ORL, { ...u, dutchId: 'd', stake: 620, odds: 1.95 }),
  on('Under', ORL, { ...u, dutchId: 'd', stake: 380, odds: 3.1 }),
  on('Start', CHA, { ...u, rolloverId: 'r', stake: 500, odds: 1.5, result: 'won', banked: true, ...at(0) }),
  on('Next', CHA, { ...u, rolloverId: 'r', stake: 750, odds: 1.33, ...at(1) }),
  on('Rung 1', CHA, { ...u, rolloverId: 'l', ladder, stake: 200, odds: 2, result: 'won', ...at(0) }),
  on('Rung 2', CHA, { ...u, rolloverId: 'l', ladder, stake: 400, odds: 3, ...at(1) }),
  on('Settled', ORL, { ...u, result: 'won' }),
  on('Real one', ORL),
];

describe('BT-323: the lines behind the day’s money', () => {
  it('add up to both numbers, with a dutch, a rollover and a ladder in the day; one unit size or several', () => {
    for (const bets of [mixed, mixed.map((b, i) => (b.unitSize ? { ...b, unitSize: b.rolloverId ? 500 : 1000 + (i % 2) * 1000 } : b))]) {
      const m = dayMoney(betsOfDay(bets, DAY)).find((x) => x.money === 'hypothetical')!;
      expect(added(bets, 'hypothetical', 'stake', 'money')).toBe(m.stake);
      expect(added(bets, 'hypothetical', 'adds', 'money')).toBe(m.ifAllWin);
      expect(added(bets, 'hypothetical', 'stake', 'units')).toBeCloseTo(m.units!.stake, 2);
      expect(added(bets, 'hypothetical', 'adds', 'units')).toBeCloseTo(m.units!.ifAllWin, 2);
    }
    expect(blocks(mixed, 'real').map((b) => b.lines[0]!.text)).toEqual(['Real one']);
  });

  it('by game, in start order, then several games, then none; no settled bet', () => {
    const many = on('Both games', ORL, { type: 'combination', legs: [leg({ game: ORL, sport: 'NBA' }), leg({ game: CHA, sport: 'NBA' })] });
    expect(list([many, on('No game', ''), ...mixed.slice(0, 5), ...mixed.slice(7)].map((b) => ({ ...b, money: 'real' }))).groups.map((g) => [g.name, g.blocks.map((b) => b.lines.map((l) => l.text).join(' / '))])).toEqual([
      [CHA, ['Next']],
      [ORL, ['Solo', 'Over / Under', 'Real one']],
      ['More than one game', ['Both games']],
      ['No game', ['No game']],
    ]);
  });

  it('a dutch says which case is counted: every side; with one settled, the side still open', () => {
    const two = [on('A', ORL, { dutchId: 'd' }), on('B', ORL, { dutchId: 'd', odds: 2.1 })];
    expect(list(two).everySide).toBe(true);
    expect(blocks(two)[0]).toMatchObject({ key: 'dutch:d', wins: 'both sides win', adds: { money: 210 } });
    expect(blocks([...two, on('C', ORL, { dutchId: 'd' })])[0]!.wins).toBe('all 3 sides win');
    const one = [two[0]!, { ...two[1]!, result: 'lost' as const }];
    expect(list(one).everySide).toBe(false);
    expect(blocks(one)[0]).toMatchObject({ wins: 'the side still open wins (the rest is in So far)', adds: { money: 100 } });
  });

  it('a ladder counts its first stake and says what rides; of a dutch rung only the best side wins', () => {
    const first = on('One', CHA, { rolloverId: 'l', ladder, result: 'won', ...at(0) });
    const rung = [on('A', ORL, { rolloverId: 'l', ladder, dutchId: 'd', stake: 120, odds: 1.8, ...at(1) }), on('B', ORL, { rolloverId: 'l', ladder, dutchId: 'd', stake: 80, odds: 3, ...at(2) })];
    const got = list([first, ...rung]);
    expect(got.everySide).toBe(false);
    expect(got.groups[0]!.blocks[0]).toMatchObject({ key: `bet:${rung[0]!.id}`, wins: 'only its best side wins (B)', lines: [{ text: 'A or B', stake: { money: 100 }, adds: { money: 140 } }], rides: { money: 200, in: 'real' } });
    expect(got.groups[0]!.blocks[0]!.tag).toMatch(/^Ladder rung 2 · Dutch/);
  });
});
