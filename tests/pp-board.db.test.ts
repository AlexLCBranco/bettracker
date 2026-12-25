// PP board: the board in the database: a table from before gets the column, its batches have no board, and one is kept as
// saved, exported and imported.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@libsql/client';
import { afterAll, expect, it } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-ppboard-'));
const url = `file:${join(dir, 'test.db').replace(/\\/g, '/')}`;
process.env.TURSO_DATABASE_URL = url;
const old = createClient({ url });
await old.execute(`CREATE TABLE pp_batches (id TEXT PRIMARY KEY, name TEXT NOT NULL, placed_date TEXT NOT NULL, book TEXT NOT NULL DEFAULT '', stake REAL NOT NULL, target_odds REAL NOT NULL, money TEXT NOT NULL DEFAULT 'real', scheme TEXT, notes TEXT NOT NULL DEFAULT '', tiers TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`);
await old.execute(`INSERT INTO pp_batches VALUES ('b-old', 'Old', '2026-12-01', '', 0.5, 20, 'real', NULL, '', '[{"id":"mm","name":"MM"}]', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z')`);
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

it('keeps the board; an old batch has none', async () => {
  expect(await db.getBatch('b-old')).not.toHaveProperty('board');
  const v = validateBatch({
    placedDate: '2026-12-25',
    stake: 1,
    legs: [{ id: 'l1', selection: 'Wemby 30 pts', odds: 1.87, tier: 'major' }],
    board: { parked: [{ id: 'p1', selection: 'Bam 8 reb', odds: 1.4, pile: 'small', game: 'Heat @ Celtics' }, { id: 'p2', selection: 'No odds yet', pile: 'shot' }], tints: { l1: 2, gone: 3 }, line: 1.6, plan: { count: 8 } },
  });
  if (!v.ok) throw new Error(v.error);
  const b = await db.saveBatch(v.value);
  const got = (await db.getBatch(b.id))!;
  expect(got.board).toEqual({
    parked: [
      { id: 'p1', sport: '', game: 'Heat @ Celtics', market: '', selection: 'Bam 8 reb', odds: 1.4, note: '', parts: [], pile: 'small' },
      { id: 'p2', sport: '', game: '', market: '', selection: 'No odds yet', odds: 0, note: '', parts: [], pile: 'shot' },
    ],
    tints: { l1: 2 },
    line: 1.6,
    plan: { count: 8 },
  });
  const parsed = parseImport(JSON.parse(JSON.stringify(buildExport([], '0.0.0', undefined, [], await db.listBatches()))));
  if (!parsed.ok) throw new Error(parsed.error);
  await db.deleteBatch(b.id);
  await db.importBatches(parsed.batches);
  expect((await db.getBatch(b.id))!.board).toEqual(got.board);
});
