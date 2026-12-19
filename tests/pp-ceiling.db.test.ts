// BT-132: the cost ceiling in the database: a table from before gets the column, its batches have no ceiling, and a
// ceiling is saved, changed, turned off, exported and imported.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@libsql/client';
import { afterAll, expect, it } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-ppceiling-'));
const url = `file:${join(dir, 'test.db').replace(/\\/g, '/')}`;
process.env.TURSO_DATABASE_URL = url;

// the table as v0.169.0 made it, with one batch in it
const old = createClient({ url });
await old.execute(`CREATE TABLE pp_batches (id TEXT PRIMARY KEY, name TEXT NOT NULL, placed_date TEXT NOT NULL, book TEXT NOT NULL DEFAULT '', stake REAL NOT NULL, target_odds REAL NOT NULL, money TEXT NOT NULL DEFAULT 'real', scheme TEXT, notes TEXT NOT NULL DEFAULT '', tiers TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`);
await old.execute(`INSERT INTO pp_batches VALUES ('b-old', 'Old', '2026-12-01', 'Bet365', 0.5, 20, 'bonus', NULL, 'n', '[{"id":"mm","name":"MM"}]', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z')`);
old.close();

const db = await import('@/lib/server/db');
const { validateBatch } = await import('@/lib/pp');
const { buildExport, parseImport } = await import('@/lib/transfer');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const input = (ceiling?: number | null) => {
  const v = validateBatch({ name: 'New', placedDate: '2026-12-18', stake: 0.5, ceiling });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};

it('an old batch is untouched and has no ceiling; a ceiling is kept, changed and turned off', async () => {
  expect(await db.getBatch('b-old')).toEqual({ id: 'b-old', name: 'Old', placedDate: '2026-12-01', book: 'Bet365', stake: 0.5, targetOdds: 20, money: 'bonus', scheme: null, notes: 'n', tiers: [{ id: 'mm', name: 'MM' }], legs: [], tickets: [], createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' });
  const b = await db.saveBatch(input(10));
  expect((await db.getBatch(b.id))!.ceiling).toBe(10);
  await db.saveBatch(input(12.5), b.id);
  expect((await db.getBatch(b.id))!.ceiling).toBe(12.5);

  const parsed = parseImport(JSON.parse(JSON.stringify(buildExport([], '0.0.0', undefined, [], await db.listBatches()))));
  if (!parsed.ok) throw new Error(parsed.error);
  await db.deleteBatch(b.id);
  expect(await db.importBatches(parsed.batches)).toEqual({ added: 1, skipped: 1 });
  expect((await db.getBatch(b.id))!.ceiling).toBe(12.5);

  await db.saveBatch(input(null), b.id);
  expect(await db.getBatch(b.id)).not.toHaveProperty('ceiling');
});
