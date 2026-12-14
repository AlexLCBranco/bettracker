// BT-104: the overtime mark in the database: a bet's and a leg's are stored, changed, cleared and read back.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-ot-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'o.db').replace(/\\/g, '/')}`;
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
  const v = validateBet({ stake: 10, odds: 2, result: 'won', placedDate: '2026-12-10', betText: 'Lakers ML', ...over });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};

describe('overtime mark in the database', () => {
  it('stores, changes and clears a bet mark; a leg mark changes on its own', async () => {
    const made = await db.createBet(input({ overtime: 'won' }));
    expect((await db.getBet(made.id))!.overtime).toBe('won');
    const changed = await db.updateBet(made, { ...input({}), overtime: 'decided' });
    expect(changed.overtime).toBe('decided');
    const cleared = await db.updateBet(changed, input({ overtime: null }));
    expect(cleared.overtime).toBeNull();

    const combo = await db.createBet(input({ type: 'combination', odds: 4, betText: 'a + b', legs: [{ selection: 'a', odds: 2, result: 'won' }, { selection: 'b', odds: 2, result: 'won' }] }));
    expect(combo.legs.map((l) => l.overtime)).toEqual([undefined, undefined]);
    const marked = await db.updateBet(combo, input({ type: 'combination', odds: 4, betText: 'a + b', legs: [{ selection: 'a', odds: 2, result: 'won' }, { selection: 'b', odds: 2, result: 'won', overtime: 'won' }] }));
    expect((await db.getBet(marked.id))!.legs.map((l) => l.overtime)).toEqual([undefined, 'won']);
  });
});
