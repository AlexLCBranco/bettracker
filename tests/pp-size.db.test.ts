// BT-133: sizes and the books' lowest bets in the database: a table from before gets the columns without changing its
// batches; both are saved, exported and imported (an import never overwrites a book's lowest bet).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@libsql/client';
import { afterAll, expect, it } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-ppsize-'));
const url = `file:${join(dir, 'test.db').replace(/\\/g, '/')}`;
process.env.TURSO_DATABASE_URL = url;

// the table as v0.170.0 left it, with two batches in it
const old = createClient({ url });
await old.execute(`CREATE TABLE pp_batches (id TEXT PRIMARY KEY, name TEXT NOT NULL, placed_date TEXT NOT NULL, book TEXT NOT NULL DEFAULT '', stake REAL NOT NULL, target_odds REAL NOT NULL, money TEXT NOT NULL DEFAULT 'real', scheme TEXT, notes TEXT NOT NULL DEFAULT '', tiers TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, ceiling REAL)`);
for (const [id, stake] of [['b-half', 0.5], ['b-one', 1]])
  await old.execute({ sql: `INSERT INTO pp_batches VALUES (?, 'Old', '2026-12-01', 'Bet365', ?, 20, 'bonus', NULL, '', '[{"id":"mm","name":"MM"}]', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z', 10)`, args: [id!, stake!] });
old.close();

const db = await import('@/lib/server/db');
const { validateBatch } = await import('@/lib/pp');
const { sizeOf } = await import('@/lib/ppSize');
const { buildExport, parseImport } = await import('@/lib/transfer');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

it('old batches keep everything and read as Micro or Custom', async () => {
  const [half, one] = [(await db.getBatch('b-half'))!, (await db.getBatch('b-one'))!];
  expect(half).toEqual({ id: 'b-half', name: 'Old', placedDate: '2026-12-01', book: 'Bet365', stake: 0.5, targetOdds: 20, money: 'bonus', scheme: null, ceiling: 10, notes: '', tiers: [{ id: 'mm', name: 'MM' }], legs: [], tickets: [], createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' });
  expect([sizeOf(half), sizeOf(one)]).toEqual(['micro', 'custom']);
  expect(one.stake).toBe(1);
});

it('a size and the lowest bets are saved, exported and imported', async () => {
  const v = validateBatch({ name: 'New', placedDate: '2026-12-18', book: 'Betano', stake: 1, size: 'small', lowest: 0.8 });
  if (!v.ok) throw new Error(v.error);
  const b = await db.saveBatch(v.value);
  expect(await db.getBatch(b.id)).toMatchObject({ size: 'small', lowest: 0.8, stake: 1 });

  expect(await db.getLowestBets()).toEqual({});
  await db.saveLowestBet('Betano', 0.8);
  expect(await db.saveLowestBet(' BET 365', 1)).toEqual({ betano: 0.8, bet365: 1 });

  const parsed = parseImport(JSON.parse(JSON.stringify(buildExport([], '0.0.0', undefined, [], await db.listBatches(), [], [], [], [], await db.getLowestBets()))));
  if (!parsed.ok) throw new Error(parsed.error);
  await db.deleteBatch(b.id);
  await db.saveLowestBet('betano', 0.5); // back to what most books take: no entry
  await db.saveLowestBet('Bet365', 2);
  expect(await db.importBatches(parsed.batches)).toEqual({ added: 1, skipped: 2 });
  expect(await db.getBatch(b.id)).toMatchObject({ size: 'small', lowest: 0.8, stake: 1 });
  expect(await db.importLowestBets(parsed.lowestBets)).toBe(1);
  expect(await db.getLowestBets()).toEqual({ betano: 0.8, bet365: 2 });
});
