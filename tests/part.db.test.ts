// BT-94: Part of game in the database: a bet's and each leg's value and time left are stored, changed and read back.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-part-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'p.db').replace(/\\/g, '/')}`;
const db = await import('@/lib/server/db');
const { validateBet } = await import('@/lib/validate');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const input = (over: Record<string, unknown>) => {
  const v = validateBet({ stake: 10, odds: 2, result: 'pending', placedDate: '2026-12-10', betText: 'Shai 12 pts', ...over });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};

describe('part of game in the database', () => {
  it('stores a bet on More with its time left, changes it, and keeps legs their own', async () => {
    const made = await db.createBet(input({ part: 'more', timeLeft: '5 min left in 3Q' }));
    expect(await db.getBet(made.id)).toMatchObject({ part: 'more', timeLeft: '5 min left in 3Q' });

    const changed = await db.updateBet((await db.getBet(made.id))!, input({ part: '2h' }));
    expect(changed).toMatchObject({ part: '2h', timeLeft: '' });

    const back = await db.updateBet(changed, input({}));
    expect(back).toMatchObject({ part: 'full', timeLeft: '' });

    const combo = await db.createBet(input({ type: 'combination', betText: 'a + b', legs: [{ selection: 'a', part: '1q' }, { selection: 'b', part: 'more', timeLeft: '2 min left' }] }));
    const read = (await db.getBet(combo.id))!;
    expect(read.legs.map((l) => [l.part, l.timeLeft])).toEqual([
      ['1q', ''],
      ['more', '2 min left'],
    ]);
    // a leg's part alone changing is written
    const edited = await db.updateBet(read, input({ type: 'combination', betText: 'a + b', legs: [{ selection: 'a', part: '4q' }, { selection: 'b', part: 'more', timeLeft: '2 min left' }] }));
    expect(edited.legs[0]!.part).toBe('4q');
    // BT-207: the count coming in, stored, changed on its own and gone with the part
    const had = await db.updateBet(back, input({ part: '4q', had: 26 }));
    expect(had).toMatchObject({ had: 26, legs: [{ had: 26 }] });
    expect((await db.updateBet(had, input({ part: '4q', had: 0 }))).had).toBe(0);
    expect((await db.updateBet((await db.getBet(made.id))!, input({}))).had).toBeNull();
    const legHad = await db.updateBet(edited, input({ type: 'combination', betText: 'a + b', legs: [{ selection: 'a', part: '4q', had: 7 }, { selection: 'b', part: 'more', timeLeft: '2 min left' }] }));
    expect(legHad.legs.map((l) => l.had ?? null)).toEqual([7, null]);
    await db.deleteBet(made.id);
    await db.deleteBet(combo.id);
  });
});
