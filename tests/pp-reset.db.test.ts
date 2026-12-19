// BT-135 in the database: one request resets every leg of one batch and nothing else; a refused one changes nothing.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NextRequest } from 'next/server';
import { afterAll, expect, it } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-ppreset-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'test.db').replace(/\\/g, '/')}`;

const db = await import('@/lib/server/db');
const { validateBatch } = await import('@/lib/pp');
const { resetLegs, undoReset } = await import('@/lib/ppReset');
const { PUT } = await import('@/app/api/pp/[id]/route');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const input = (name: string) => {
  const v = validateBatch({
    name, placedDate: '2026-12-19', book: 'X', stake: 1, money: 'real', bonus: 5, bonusNote: 'min 3', ceiling: 2, size: 'small', notes: 'keep',
    legs: [
      { id: 'w', selection: 'W', odds: 2, tier: 'mm', result: 'won', actual: '11', note: 'sure' },
      { id: 'l', selection: 'L', odds: 3, tier: 'major', result: 'lost', actual: '3' },
      { id: 'v', selection: 'V', odds: 4, tier: 'shot', result: 'void' },
      { id: 'k', selection: 'A + B', odds: 2.2, fullOdds: 3.5, tier: 'mm', parts: [{ selection: 'A', odds: 1.6, void: true }, { selection: 'B', odds: 2.2 }] },
      { id: 'p', selection: 'P', odds: 2, tier: 'mm', note: 'n' },
    ],
    tickets: [
      { id: 't1', number: 1, legIds: ['w', 'l', 'k'], placed: true, oddsOverride: 9, stake: 2, bonus: true, legOdds: { w: 1.9 }, was: [{ leg: 'l', text: 'Old' }] },
      { id: 't2', number: 2, legIds: ['w', 'v'], placed: false, stake: 1, out: ['v'] },
    ],
  });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};
const put = (id: string, body: unknown) => PUT(new NextRequest('http://x/api/pp/x', { method: 'PUT', body: JSON.stringify(body) }), { params: Promise.resolve({ id }) });

it('one request resets every leg and nothing else, refused when the batch changed, and one puts it all back', async () => {
  const a = await db.saveBatch(input('A'));
  const other = await db.saveBatch(input('Other'));
  const before = (await db.getBatch(a.id))!;
  const otherBefore = await db.getBatch(other.id);
  const body = { ...before, legs: resetLegs(before.legs) };

  // made from an older copy: refused, nothing changed
  expect((await put(a.id, { ...body, expect: '2020-01-01T00:00:00.000Z' })).status).toBe(409);
  expect(await db.getBatch(a.id)).toStrictEqual(before);

  expect((await put(a.id, { ...body, expect: before.updatedAt })).status).toBe(200);
  const reset = (await db.getBatch(a.id))!;
  expect(reset.legs.map((l) => [l.id, l.result, l.actual, l.note, l.odds, l.fullOdds])).toEqual([
    ['w', 'pending', '', 'sure', 2, undefined],
    ['l', 'pending', '', '', 3, undefined],
    ['v', 'pending', '', '', 4, undefined],
    ['k', 'pending', '', '', 3.5, undefined],
    ['p', 'pending', '', 'n', 2, undefined],
  ]);
  expect(reset.legs[3]!.parts.some((x) => x.void)).toBe(false);
  expect({ ...reset, legs: [], updatedAt: '' }).toStrictEqual({ ...before, legs: [], updatedAt: '' });
  expect(await db.getBatch(other.id)).toStrictEqual(otherBefore);

  expect((await put(a.id, { ...reset, legs: undoReset(reset.legs, before.legs), expect: reset.updatedAt })).status).toBe(200);
  expect({ ...(await db.getBatch(a.id))!, updatedAt: '' }).toStrictEqual({ ...before, updatedAt: '' });
});
