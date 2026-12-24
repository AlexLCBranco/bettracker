// BT-185: Analytics' "Angle bets": choice x reason held x result, per sport.
import { expect, it } from 'vitest';
import { angleBlocks } from '@/lib/analytics';
import type { AngleChoice, Bet, BetAngle, Result } from '@/lib/types';
import { bet, leg } from './helpers';

const on = (choice: AngleChoice | undefined, held: boolean | undefined, result: Result, over: Partial<Bet> = {}, angle: Partial<BetAngle> = {}, sport = 'NBA') =>
  bet({ stake: 10, odds: 3, result, legs: [leg({ sport, selection: 'x' })], angle: { pick: 'p', reason: 'B2B', ...(choice ? { choice } : {}), ...(held == null ? {} : { held }), ...angle }, ...over });
const read = (bets: Bet[]) => angleBlocks(bets).map((b) => [b.label, b.rows.map((r) => [r.depth, r.label, r.bets, r.pending, `${r.wins}-${r.losses}`, r.profit])]);

it('every choice, both answers and no answer; "Both" as two bets, with the net of the two', () => {
  const bets = [
    on('ML', true, 'won'),
    on('ML', true, 'lost'),
    on('ML', false, 'lost'),
    on('ML', undefined, 'pending'),
    on('Edge', true, 'won'),
    on('Edge', false, 'lost'),
    // two pairs: the reason held in one, with the ML lost; in the other it did not
    on('Both', true, 'lost', {}, { side: 'ML' }),
    on('Both', true, 'won', {}, { side: 'Edge' }),
    on('Both', false, 'won', {}, { side: 'ML' }),
    on('Both', false, 'lost', {}, { side: 'Edge' }),
    bet({ result: 'won', legs: [leg({ sport: 'NBA' })] }),
  ];
  expect(read(bets)).toEqual([
    [
      'NBA',
      [
        [0, 'ML', 4, 1, '1-2', 0],
        [1, 'Reason held', 2, 0, '1-1', 10],
        [1, "Reason didn't hold", 1, 0, '0-1', -10],
        [1, 'Not answered', 1, 1, '0-0', 0],
        [0, 'Edge', 2, 0, '1-1', 10],
        [1, 'Reason held', 1, 0, '1-0', 20],
        [1, "Reason didn't hold", 1, 0, '0-1', -10],
        [0, 'Both', 4, 0, '2-2', 20],
        [1, 'ML bet', 2, 0, '1-1', 10],
        [1, 'Edge bet', 2, 0, '1-1', 10],
        [1, 'Reason held', 2, 0, '1-1', 10],
        [2, 'ML bet', 1, 0, '0-1', -10],
        [2, 'Edge bet', 1, 0, '1-0', 20],
        [1, "Reason didn't hold", 2, 0, '1-1', 10],
        [2, 'ML bet', 1, 0, '1-0', 20],
        [2, 'Edge bet', 1, 0, '0-1', -10],
      ],
    ],
  ]);
  // no two lines share a key
  const keys = angleBlocks(bets)[0]!.rows.map((r) => r.key);
  expect(new Set(keys).size).toBe(keys.length);
});

it('split by sport, most bets first; no Angle bet: nothing; one with no choice is not lost', () => {
  const bets = [on('ML', true, 'won', {}, {}, 'Football'), on('ML', true, 'won'), on('ML', true, 'lost'), on(undefined, true, 'won', {}, {}, 'Football'), on('Edge', true, 'won')];
  expect(read(bets).map(([sport, rows]) => [sport, (rows as unknown[][]).filter((r) => r[0] === 0).map((r) => r[1])])).toEqual([
    ['NBA', ['ML', 'Edge']],
    ['Football', ['ML', 'Not set']],
  ]);
  expect(angleBlocks([bet({ result: 'won' })])).toEqual([]);
});

it('a dutch and a rollover count once; a rollover by how it ended, with its first angle', () => {
  const dutch = [on('Edge', true, 'won', { dutchId: 'd' }), on('Edge', true, 'lost', { dutchId: 'd' })];
  expect(read(dutch)).toEqual([['NBA', [[0, 'Edge', 1, 0, '1-0', 10], [1, 'Reason held', 1, 0, '1-0', 10]]]]);
  // newest first, as the app holds them
  const shot = [
    on('Edge', false, 'lost', { rolloverId: 'r', stake: 15, odds: 2, createdAt: '2026-12-21T12:00:00.000Z' }),
    on('ML', true, 'won', { rolloverId: 'r', banked: true, odds: 1.5, createdAt: '2026-12-20T12:00:00.000Z' }),
  ];
  expect(read(shot)).toEqual([['NBA', [[0, 'ML', 1, 0, '0-1', -10], [1, 'Reason held', 1, 0, '0-1', -10]]]]);
});
