// 2026-12-11 (BT-94 deploy): two serverless instances starting at once both saw a column missing and both added it;
// the second got "duplicate column name" and kept answering 500. A migration that runs on a stale view of the columns
// (another instance added them in between) must still succeed.
import type { Client } from '@libsql/client';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-race-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'r.db').replace(/\\/g, '/')}`;
const db = await import('@/lib/server/db');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

describe('schema migration racing another instance', () => {
  it('a column added by someone else after this instance looked is not an error', async () => {
    const c = await db.db();
    // this instance's look at the columns happened before the other instance added them: every table looks bare
    const stale = new Proxy(c, {
      get(target, k, recv) {
        if (k === 'execute')
          return (stmt: Parameters<Client['execute']>[0]) =>
            typeof stmt === 'string' && stmt.startsWith('PRAGMA table_info') ? Promise.resolve({ rows: [{ name: 'id' }] }) : target.execute(stmt);
        const v = Reflect.get(target, k, recv) as unknown;
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(target) : v;
      },
    });
    await expect(db.migrate(stale)).resolves.toBeUndefined();
    // and the database still works
    expect(await db.listBets()).toEqual([]);
  });
});
