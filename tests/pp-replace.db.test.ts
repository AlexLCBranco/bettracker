// BT-130 in the database: tables from before get the new columns, the new fields survive save, export and import, and a
// save made from a batch that changed meanwhile is refused and changes nothing.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@libsql/client';
import { NextRequest } from 'next/server';
import { afterAll, describe, expect, it, vi } from 'vitest';

/** Runs once, right before the next write transaction of the app's own client. */
const hook = vi.hoisted(() => ({ beforeWrite: null as null | (() => Promise<void>) }));
vi.mock('@libsql/client', async (original) => {
  const real = await original<typeof import('@libsql/client')>();
  return {
    ...real,
    createClient: (config: Parameters<typeof real.createClient>[0]) => {
      const c = real.createClient(config);
      const batch = c.batch.bind(c);
      c.batch = async (...args: Parameters<typeof c.batch>) => {
        const run = hook.beforeWrite;
        if (args[1] === 'write' && run) {
          hook.beforeWrite = null;
          await run();
        }
        return batch(...args);
      };
      return c;
    },
  };
});

const dir = mkdtempSync(join(tmpdir(), 'bettracker-ppreplace-'));
const url = `file:${join(dir, 'test.db').replace(/\\/g, '/')}`;
process.env.TURSO_DATABASE_URL = url;

// the tables as v0.167.0 made them, with one batch's PP and leg in them
const old = createClient({ url });
await old.execute(`CREATE TABLE pp_legs (id TEXT NOT NULL, batch_id TEXT NOT NULL, position INTEGER NOT NULL, sport TEXT NOT NULL DEFAULT '', game TEXT NOT NULL DEFAULT '', market TEXT NOT NULL DEFAULT '', selection TEXT NOT NULL DEFAULT '', odds REAL NOT NULL, tier TEXT NOT NULL, result TEXT NOT NULL DEFAULT 'pending', actual TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', parts TEXT NOT NULL DEFAULT '[]', PRIMARY KEY (batch_id, id))`);
await old.execute(`CREATE TABLE pp_tickets (id TEXT NOT NULL, batch_id TEXT NOT NULL, number INTEGER NOT NULL, leg_ids TEXT NOT NULL, placed INTEGER NOT NULL DEFAULT 1, odds_override REAL, stake REAL, PRIMARY KEY (batch_id, id))`);
await old.execute(`CREATE TABLE pp_batches (id TEXT PRIMARY KEY, name TEXT NOT NULL, placed_date TEXT NOT NULL, book TEXT NOT NULL DEFAULT '', stake REAL NOT NULL, target_odds REAL NOT NULL, money TEXT NOT NULL DEFAULT 'real', scheme TEXT, notes TEXT NOT NULL DEFAULT '', tiers TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`);
await old.execute(`INSERT INTO pp_batches VALUES ('b-old', 'Old', '2026-12-01', '', 1, 20, 'real', NULL, '', '[{"id":"mm","name":"MM"}]', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z')`);
await old.execute(`INSERT INTO pp_legs (id, batch_id, position, odds, tier) VALUES ('l1', 'b-old', 0, 2, 'mm')`);
await old.execute(`INSERT INTO pp_tickets (id, batch_id, number, leg_ids) VALUES ('t1', 'b-old', 1, '["l1"]')`);
old.close();

const db = await import('@/lib/server/db');
const { validateBatch } = await import('@/lib/pp');
const { PUT } = await import('@/app/api/pp/[id]/route');
const { PATCH } = await import('@/app/api/pp/[id]/legs/[legId]/route');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const input = () => {
  const v = validateBatch({
    name: 'New',
    placedDate: '2026-12-18',
    stake: 0.5,
    legs: [
      { id: 'k', selection: 'A + B', odds: 2.2, fullOdds: 3.5, tier: 'mm', parts: [{ selection: 'A', odds: 1.6, void: true }, { selection: 'B', odds: 2.2 }] },
      { id: 's', selection: 'S', odds: 3, tier: 'mm' },
    ],
    tickets: [
      { id: 't1', number: 1, legIds: ['k', 's'], legOdds: { s: 2.8 }, out: ['k'], was: [{ leg: 's', text: 'Liverpool ML' }] },
      { id: 't2', number: 2, legIds: ['s'] },
    ],
  });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};

describe('BT-130 in the database', () => {
  it('a batch from before reads exactly as it did', async () => {
    const b = (await db.getBatch('b-old'))!;
    expect(b.tickets).toStrictEqual([{ id: 't1', number: 1, legIds: ['l1'], placed: true, oddsOverride: null, stake: null }]);
    expect(b.legs).toStrictEqual([{ id: 'l1', sport: '', game: '', market: '', selection: '', odds: 2, tier: 'mm', result: 'pending', actual: '', note: '', parts: [] }]);
  });
  it('own prices, left-out legs, what was swapped and void parts survive save, export and import', async () => {
    const v = input();
    const b = await db.saveBatch(v);
    const read = (await db.getBatch(b.id))!;
    expect(read.legs).toEqual(v.legs);
    expect(read.tickets).toEqual(v.tickets);
    expect(read.tickets[0]).toMatchObject({ legOdds: { s: 2.8 }, out: ['k'], was: [{ leg: 's', text: 'Liverpool ML' }] });
    expect(read.legs[0]).toMatchObject({ fullOdds: 3.5, parts: [{ void: true }, {}] });
    // the export is the batch as JSON; the import checks it and adds it
    const again = validateBatch(JSON.parse(JSON.stringify(read)));
    if (!again.ok) throw new Error(again.error);
    await db.deleteBatch(b.id);
    await db.importBatches([{ ...again.value, id: b.id, createdAt: b.createdAt, updatedAt: b.updatedAt }]);
    expect(await db.getBatch(b.id)).toEqual(read);
  });
  it('a save from an older copy is refused (409) and changes nothing', async () => {
    const b = await db.saveBatch(input());
    const ctx = { params: Promise.resolve({ id: b.id }) };
    const put = (body: unknown) => PUT(new NextRequest('http://x/api/pp/x', { method: 'PUT', body: JSON.stringify(body) }), ctx);
    const before = await db.getBatch(b.id);
    const res = await put({ ...input(), name: 'Changed', tickets: [], expect: '2020-01-01T00:00:00.000Z' });
    expect(res.status).toBe(409);
    expect(await db.getBatch(b.id)).toEqual(before);
    // a settle answers with the batch's new stamp, and a save with that one goes through
    await new Promise((r) => setTimeout(r, 5));
    const patched = (await (await PATCH(new NextRequest('http://x', { method: 'PATCH', body: '{"result":"won"}' }), { params: Promise.resolve({ id: b.id, legId: 's' }) })).json()) as { updatedAt: string };
    expect((await put({ ...input(), name: 'Changed', expect: b.updatedAt })).status).toBe(409);
    const ok = await put({ ...input(), name: 'Changed', expect: patched.updatedAt });
    expect(ok.status).toBe(200);
    expect((await db.getBatch(b.id))!.name).toBe('Changed');
    // without a stamp, saves work as before
    expect((await put({ ...input(), name: 'Plain' })).status).toBe(200);
  });
  it('changed between the check and the write: the whole save is dropped', async () => {
    const b = await db.saveBatch(input());
    // another device writes right after this save's own check, just before its write
    hook.beforeWrite = async () => {
      const c = createClient({ url });
      await c.execute({ sql: 'UPDATE pp_batches SET updated_at = ?, name = ? WHERE id = ?', args: ['2030-01-01T00:00:00.000Z', 'Other', b.id] });
      c.close();
    };
    await expect(db.saveBatch({ ...input(), name: 'Lost', tickets: [] }, b.id, undefined, b.updatedAt)).rejects.toBeInstanceOf(db.StaleBatchError);
    expect(hook.beforeWrite).toBeNull();
    const now = (await db.getBatch(b.id))!;
    expect(now.name).toBe('Other');
    expect(now.tickets).toHaveLength(2);
  });
});
