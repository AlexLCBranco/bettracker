// BT-368: a bet keeps when it was settled; the server sets it.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { settledTime } from '@/lib/settledAt';
import { buildExport, parseImport } from '@/lib/transfer';
import { validateBet } from '@/lib/validate';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-settled-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'd.db').replace(/\\/g, '/')}`;
const db = await import('@/lib/server/db');
const { PATCH } = await import('@/app/api/bets/[id]/route');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const input = (over: Record<string, unknown> = {}) => {
  const v = validateBet({ stake: 100, odds: 2, result: 'pending', placedDate: '2026-11-20', gameDate: '2026-11-20', betText: 'lakers ml', legs: [], ...over });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};
const patch = async (id: string, body: unknown) => (await PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify(body) }) as never, { params: Promise.resolve({ id }) } as never)).json();
const T = '2026-11-20T10:00:00.000Z';

describe('when a bet was settled', () => {
  it('is set when its result comes, kept by every other edit, and gone when it is open again', async () => {
    const made = await db.createBet(input());
    expect((await db.getBet(made.id))!.settledAt).toBeUndefined();
    const won = await patch(made.id, { result: 'won' });
    expect(won.settledAt >= made.createdAt).toBe(true);
    await (await db.db()).execute({ sql: 'UPDATE bets SET settled_at = ? WHERE id = ?', args: [T, made.id] });
    expect(await patch(made.id, { stake: 50 })).toMatchObject({ stake: 50, settledAt: T });
    expect(await patch(made.id, { result: 'lost' })).toMatchObject({ result: 'lost', settledAt: T });
    expect((await patch(made.id, { result: 'pending' })).settledAt).toBeUndefined();
  });
  it('a bet logged with its result is settled as it is logged; one settled before this was kept stays not known', async () => {
    const made = await db.createBet(input({ result: 'won' }));
    expect(made.settledAt).toBe(made.createdAt);
    expect((await db.getBet(made.id))!.settledAt).toBe(made.createdAt);
    expect(settledTime({ result: 'won' }, { result: 'lost' }, T)).toBeNull();
  });
  it('the JSON backup brings it back', async () => {
    const made = await db.createBet(input({ result: 'won' }));
    const parsed = parseImport(JSON.parse(JSON.stringify(buildExport([made], '0.0.0'))));
    if (!parsed.ok) throw new Error(parsed.error);
    await db.deleteBet(made.id);
    await db.importBets(parsed.bets);
    expect((await db.getBet(made.id))!.settledAt).toBe(made.settledAt);
  });
  it('a database from before gets the column', async () => {
    const c = await db.db();
    await c.execute('ALTER TABLE bets DROP COLUMN settled_at');
    await db.migrate(c);
    expect((await c.execute('PRAGMA table_info(bets)')).rows.map((r) => r.name)).toContain('settled_at');
  });
});
