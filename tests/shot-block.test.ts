// A dutch whose split started a rollover shot is shown with it as one block (they count as ONE bet), on the day of
// the block's newest bet.
import { describe, expect, it } from 'vitest';
import { dutchWithShots, groupRows } from '@/lib/dutch';
import { blockAt, newestFirst } from '@/lib/table';
import { tabDays } from '@/lib/view';
import type { Bet } from '@/lib/types';
import { bet } from './helpers';

const at = (i: number) => `2026-11-20T12:00:0${i}.000Z`;
// dutch on the 23rd: A 50 @ 2.00 won (banked, pays 100), B 50 @ 2.20 lost; the 100 goes on a bet on the 25th
const A = bet({ id: 'A', dutchId: 'd1', rolloverId: 'ro-d', banked: true, stake: 50, odds: 2, result: 'won', placedDate: '2026-11-23', gameDate: '2026-11-23', createdAt: at(0) });
const B = bet({ id: 'B', dutchId: 'd1', stake: 50, odds: 2.2, result: 'lost', placedDate: '2026-11-23', gameDate: '2026-11-23', createdAt: at(1) });
const leg2 = (result: Bet['result']) => bet({ id: 'L2', rolloverId: 'ro-d', stake: 100, odds: 1.5, result, placedDate: '2026-11-25', gameDate: '2026-11-25', createdAt: at(2) });
const solo = bet({ id: 'S', result: 'won', placedDate: '2026-11-24', gameDate: '2026-11-24', createdAt: at(3) });
const other = bet({ id: 'O', result: 'won', placedDate: '2026-11-25', gameDate: '2026-11-25', createdAt: at(4) });

describe('a dutch and the shot its split started, together', () => {
  it('the All tab puts the dutch on the day of the shot’s newest bet, right above the shot', () => {
    const days = tabDays([other, solo, leg2('lost'), B, A], 'all', '2026-12-01');
    expect(days.map((d) => d.date)).toEqual(['2026-11-25', '2026-11-24']);
    expect(days[0]!.rows.map((r) => r.kind)).toEqual(['bet', 'dutch', 'rollover']);
    // the block is one bet, and the day sees the whole shot: a loss of the dutch's stake, not "pending"
    expect(days[0]!.count).toBe(2);
    expect(days[0]!.record).toEqual({ wins: 1, losses: 1, pending: 0 });
    expect(days[0]!.nets).toEqual([{ money: 'real', value: 0, units: null }]); // +100 (other) −100 (the block)
  });

  it('a dutch with no shot stays on its own day', () => {
    const plain = [{ ...A, rolloverId: null, banked: false }, B];
    expect(tabDays([solo, ...plain], 'all', '2026-12-01').map((d) => d.date)).toEqual(['2026-11-24', '2026-11-23']);
  });

  it('blockAt: the shot right under its dutch is part of its block; nothing else is', () => {
    const { rows } = newestFirst(groupRows([other, solo, leg2('lost'), B, A]));
    expect(rows.map((r) => r.kind)).toEqual(['bet', 'dutch', 'rollover', 'bet']);
    expect(blockAt(rows, 0)).toBeNull();
    expect(blockAt(rows, 1)).toBeNull();
    const b = blockAt(rows, 2)!;
    expect([b.lead.dutchId, b.shots.map((s) => s.rolloverId), b.last]).toEqual(['d1', ['ro-d'], true]);
    // a shot that did not start from that dutch is no part of it
    const own = bet({ id: 'X', rolloverId: 'ro-x', banked: true, result: 'won', placedDate: '2026-11-25', gameDate: '2026-11-25', createdAt: at(5) });
    const mixed = newestFirst(groupRows([B, { ...A, rolloverId: null, banked: false }, own])).rows;
    expect(mixed.map((r) => r.kind)).toEqual(['rollover', 'dutch']);
    expect(blockAt(mixed, 0)).toBeNull();
  });

  it('the block’s own result: what the dutch and its shot made as one bet', () => {
    expect(dutchWithShots([A, B], [[A, leg2('lost')]])).toEqual({ profit: -100, outcome: 'lost' });
    expect(dutchWithShots([A, B], [[A, leg2('won')]])).toEqual({ profit: 50, outcome: 'won' });
    expect(dutchWithShots([A, B], [[A, leg2('pending')]]).outcome).toBe('pending');
    expect(dutchWithShots([A, B], [[A]]).outcome).toBe('pending'); // banked, nothing on it yet
  });
});
