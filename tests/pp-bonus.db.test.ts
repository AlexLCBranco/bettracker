// BT-134: a batch's bonus, its conditions and which PPs are on it, in the database: tables from before get the columns
// without changing a batch, an all-bonus one included; the new fields are saved, changed, exported and imported.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@libsql/client';
import { afterAll, expect, it } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-ppbonus-'));
const url = `file:${join(dir, 'test.db').replace(/\\/g, '/')}`;
process.env.TURSO_DATABASE_URL = url;

// the tables as v0.171.1 left them
const old = createClient({ url });
await old.execute(`CREATE TABLE pp_batches (id TEXT PRIMARY KEY, name TEXT NOT NULL, placed_date TEXT NOT NULL, book TEXT NOT NULL DEFAULT '', stake REAL NOT NULL, target_odds REAL NOT NULL, money TEXT NOT NULL DEFAULT 'real', scheme TEXT, notes TEXT NOT NULL DEFAULT '', tiers TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, ceiling REAL, size TEXT, lowest REAL)`);
await old.execute(`CREATE TABLE pp_tickets (id TEXT NOT NULL, batch_id TEXT NOT NULL, number INTEGER NOT NULL, leg_ids TEXT NOT NULL, placed INTEGER NOT NULL DEFAULT 1, odds_override REAL, stake REAL, replaced TEXT, PRIMARY KEY (batch_id, id))`);
for (const money of ['bonus', 'real']) {
  await old.execute({ sql: `INSERT INTO pp_batches VALUES (?, 'Old', '2026-12-01', 'Bet365', 0.5, 20, ?, NULL, '', '[{"id":"mm","name":"MM"}]', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z', 10, 'micro', 0.5)`, args: [`b-${money}`, money] });
  await old.execute({ sql: `INSERT INTO pp_tickets VALUES ('t1', ?, 1, '[]', 1, 20, 0.57, NULL)`, args: [`b-${money}`] });
}
old.close();

const db = await import('@/lib/server/db');
const { batchSummary, isMixed, validateBatch } = await import('@/lib/pp');
const { buildExport, parseImport } = await import('@/lib/transfer');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

it('batches from before keep everything, stakes included', async () => {
  for (const money of ['bonus', 'real']) {
    const b = (await db.getBatch(`b-${money}`))!;
    expect(b).toEqual({ id: `b-${money}`, name: 'Old', placedDate: '2026-12-01', book: 'Bet365', stake: 0.5, targetOdds: 20, money, scheme: null, ceiling: 10, size: 'micro', lowest: 0.5, notes: '', tiers: [{ id: 'mm', name: 'MM' }], legs: [], tickets: [{ id: 't1', number: 1, legIds: [], placed: true, oddsOverride: 20, stake: 0.57 }], createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' });
    expect(isMixed(b)).toBe(false);
    expect(batchSummary(b).staked).toBe(0.57);
  }
});

it('a bonus is saved, changed, taken off, exported and imported', async () => {
  const legs = [{ id: 'a', selection: 'A', odds: 20, tier: 'mm', result: 'pending' }];
  const tickets = [{ id: 't1', number: 1, legIds: ['a'], placed: true, stake: 0.53, bonus: true }, { id: 't2', number: 2, legIds: ['a'], placed: true, stake: 0.5 }];
  const ok = (raw: Record<string, unknown>) => {
    const v = validateBatch({ name: 'New', placedDate: '2026-12-18', book: 'Betano', stake: 0.5, legs, tickets, ...raw });
    if (!v.ok) throw new Error(v.error);
    return v.value;
  };
  const b = await db.saveBatch(ok({ bonus: 10, ceiling: 2.5, bonusNote: 'one bet', bonusFrom: 'mission-1' }));
  const read = (await db.getBatch(b.id))!;
  expect(read).toMatchObject({ bonus: 10, ceiling: 2.5, bonusNote: 'one bet', bonusFrom: 'mission-1', tickets: [{ id: 't1', bonus: true }, { id: 't2' }] });
  expect(read.tickets[1]).not.toHaveProperty('bonus');

  const parsed = parseImport(JSON.parse(JSON.stringify(buildExport([], '0.0.0', undefined, [], [read]))));
  if (!parsed.ok) throw new Error(parsed.error);
  await db.deleteBatch(b.id);
  expect(await db.importBatches(parsed.batches)).toEqual({ added: 1, skipped: 0 });
  expect(await db.getBatch(b.id)).toEqual(read);

  // 0 of his own is kept as 0, not "no ceiling"
  const zero = await db.saveBatch(ok({ bonus: 10, ceiling: 0 }));
  expect(await db.getBatch(zero.id)).toMatchObject({ bonus: 10, ceiling: 0 });
  const none = await db.saveBatch(ok({ bonus: null, ceiling: null }));
  expect((await db.getBatch(none.id))!.bonus ?? null).toBeNull();
});
