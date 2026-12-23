// GT-106: a ladder or rollover sits under the day of its newest bet. The days it had a bet on before still give it, apart
// from the day's cards (`movedOn`), so gauntlet's Slate can mark it on those days' games.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dayCards } from '@/lib/dayCards';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-moved-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'test.db').replace(/\\/g, '/')}`;
const db = await import('@/lib/server/db');
const { validateBet } = await import('@/lib/validate');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const D1 = '2026-12-15';
const D2 = '2026-12-16';
const D3 = '2026-12-17';
const input = (day: string, game: string, betText: string, over: Record<string, unknown> = {}) => {
  const v = validateBet({ stake: 100, odds: 2, result: 'pending', placedDate: day, gameDate: day, book: 'Betano', betText, legs: [{ sport: 'Basketball', game, selection: betText }], ...over });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};
const won = { result: 'won', banked: true };
const ladder = { goalRungs: 3, goalAmount: null, taken: false };
const answer = async (date: string, money: 'real' | 'both' = 'both') => dayCards(date, { ...(await db.readDay(date)), money });

beforeAll(async () => {
  await db.createBet(input(D1, 'Spurs @ Cavaliers', 'Plain bet'));
  await db.createBet(input(D1, 'Spurs @ Cavaliers', 'Rung one', { ...won, rolloverId: 'lad', ladder }));
  await db.createBet(input(D2, 'Lakers @ Suns', 'Rung two', { rolloverId: 'lad', ladder }));
  await db.createBet(input(D1, 'Nuggets @ Trail Blazers', 'Shot one', { ...won, rolloverId: 'ro', money: 'hypothetical' }));
  await db.createBet(input(D3, 'Heat @ Bulls', 'Shot two', { rolloverId: 'ro', money: 'hypothetical' }));
});

describe('GT-106: what went on to a later day', () => {
  it('the earlier day gives it beside its cards, with the games of that day only', async () => {
    const day = await answer(D1);
    expect(day.cards.map((c) => c.title)).toEqual(['Plain bet']);
    expect(day.movedOn.map((c) => [c.key, c.game, c.settled]).sort()).toEqual([
      ['rollover:lad', 'Spurs @ Cavaliers', false],
      ['rollover:ro', 'Nuggets @ Trail Blazers', false],
    ]);
  });
  it('the day of its newest bet has it as a card, once; a day with none of its bets has nothing', async () => {
    const day = await answer(D2);
    expect(day.cards.map((c) => c.key)).toEqual(['rollover:lad']);
    expect(day.movedOn).toEqual([]);
    expect((await answer('2026-12-14')).movedOn).toEqual([]);
  });
  it('it follows the money asked, and the stamp changes when it does', async () => {
    expect((await answer(D1, 'real')).movedOn.map((c) => c.key)).toEqual(['rollover:lad']);
    const before = (await answer(D1)).stamp;
    const two = (await db.listBets()).find((b) => b.betText === 'Rung two')!;
    await db.updateBet(two, input(D2, 'Lakers @ Suns', 'Rung two', { rolloverId: 'lad', ladder, result: 'lost' }));
    const after = await answer(D1);
    expect(after.stamp).not.toBe(before);
    expect(after.movedOn.find((c) => c.key === 'rollover:lad')!.settled).toBe(true);
  });
});
