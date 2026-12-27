// BT-264 in the database: the mark is saved on the bet, taken off by an undo, and never on a new bet copied from one.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-laddercancel-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'test.db').replace(/\\/g, '/')}`;

const db = await import('@/lib/server/db');
const { editBet } = await import('@/lib/server/editBet');
const { POST } = await import('@/app/api/bets/route');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const cancelled = [{ ladder: 'L', on: '2026-12-26', from: ['a'], name: 'Morant', placed: true }];
const input = { stake: 100, odds: 2, result: 'won', placedDate: '2026-12-10', gameDate: '2026-12-10', book: 'X', betText: 'x', legs: [], rolloverId: 'L', ladder: { goalRungs: null, goalAmount: null, taken: false } };
const make = async (over: Record<string, unknown> = {}) => (await (await POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ ...input, ...over }) }))).json()) as { id: string };

it('saved with the edit that cancels, kept by the next edit, gone with the undo', async () => {
  const { id } = await make();
  await editBet((await db.getBet(id))!, { rolloverId: null, ladder: null, cancelled });
  expect(await db.getBet(id)).toMatchObject({ rolloverId: null, ladder: null, cancelled });
  await editBet((await db.getBet(id))!, { stake: 50 });
  expect(await db.getBet(id)).toMatchObject({ stake: 50, cancelled });
  await editBet((await db.getBet(id))!, { rolloverId: 'L', ladder: input.ladder, cancelled: null });
  const back = (await db.getBet(id))!;
  expect(back.cancelled).toBeUndefined();
  expect(back.ladder).toEqual(input.ladder);
});

it('a new bet was in none', async () => {
  const { id } = await make({ cancelled });
  expect((await db.getBet(id))!.cancelled).toBeUndefined();
});
