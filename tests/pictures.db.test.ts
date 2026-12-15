// BT-111: the pictures table: save at the end of a box, counts with the bets (never the bytes), remove and put back,
// import without overwriting, and a bet with two pictures survives backup → restore byte for byte.
import { createClient } from '@libsql/client';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-pictures-'));
const url = (name: string) => `file:${join(dir, name).replace(/\\/g, '/')}`;
process.env.TURSO_DATABASE_URL = url('p.db');
const db = await import('@/lib/server/db');
const { validateBet } = await import('@/lib/validate');
const { formatBackup, parseBackup, restoreBackup, takeBackup } = await import('../scripts/backup-lib');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const PIXEL = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

async function newBet(text: string) {
  const v = validateBet({ stake: 10, odds: 2, result: 'pending', placedDate: '2026-12-15', gameDate: '2026-12-15', book: 'Bet365', betText: text, legs: [{ sport: 'Basketball', game: 'TOR @ CHA', market: 'Assists', selection: 'Scottie 6 ast' }] });
  if (!v.ok) throw new Error(v.error);
  return db.createBet(v.value);
}

describe('pictures in the database', () => {
  it('saves at the end of its box; the bets carry counts only; bytes come by id', async () => {
    const b = await newBet('scottie');
    const p1 = await db.addPicture({ betId: b.id, slot: 'pre', data: PIXEL, width: 1, height: 1 });
    const p2 = await db.addPicture({ betId: b.id, slot: 'pre', data: PNG, width: 1, height: 1 });
    await db.addPicture({ betId: b.id, slot: 'post', data: PIXEL, width: 1, height: 1 });
    expect([p1!.position, p2!.position]).toEqual([0, 1]);
    expect((await db.listBets()).find((x) => x.id === b.id)!.pictures).toEqual({ pre: 2, post: 1 });
    expect((await db.getBet(b.id))!.pictures).toEqual({ pre: 2, post: 1 });
    const list = await db.listPictures([b.id]);
    expect(list.map((p) => [p.slot, p.position])).toEqual([['post', 0], ['pre', 0], ['pre', 1]]);
    expect(list.every((p) => !('data' in p))).toBe(true);
    const bytes = await db.pictureBytes(p2!.id);
    expect(bytes!.mime).toBe('image/png');
    expect(Buffer.from(bytes!.bytes).toString('base64')).toBe(PNG.split(',')[1]);
    expect(await db.addPicture({ betId: 'no-such-bet', slot: 'pre', data: PIXEL, width: 1, height: 1 })).toBeNull();
  });

  it('remove, then put back with its id: same place; an id already here is left as it is', async () => {
    const b = await newBet('undo');
    const a = (await db.addPicture({ betId: b.id, slot: 'live', data: PIXEL, width: 1, height: 1 }))!;
    const c = (await db.addPicture({ betId: b.id, slot: 'live', data: PIXEL, width: 1, height: 1 }))!;
    expect(await db.deletePicture(a.id)).toBe(true);
    expect((await db.getBet(b.id))!.pictures).toEqual({ live: 1 });
    expect(await db.deletePicture(a.id)).toBe(false);
    await db.addPicture({ ...a, data: PIXEL });
    expect((await db.listPictures([b.id])).map((p) => p.id)).toEqual([a.id, c.id]);
    // an import of the same picture again changes nothing
    await db.addPicture({ ...a, data: PNG });
    expect((await db.pictureBytes(a.id))!.mime).toBe('image/webp');
    expect((await db.getBet(b.id))!.pictures).toEqual({ live: 2 });
  });

  it('a bet with two pictures survives backup → restore', async () => {
    const b = await newBet('backup');
    const x = (await db.addPicture({ betId: b.id, slot: 'pre', data: PIXEL, width: 1, height: 1 }))!;
    const y = (await db.addPicture({ betId: b.id, slot: 'post', data: PNG, width: 1, height: 1 }))!;
    const src = createClient({ url: url('p.db') });
    const text = formatBackup(await takeBackup(src));
    src.close();
    const target = createClient({ url: url('restored.db') });
    await restoreBackup(target, parseBackup(text));
    const rows = (await target.execute({ sql: 'SELECT id, mime, data FROM pictures WHERE bet_id = ? ORDER BY slot', args: [b.id] })).rows;
    const b64 = (v: unknown) => Buffer.from(v as ArrayBuffer).toString('base64');
    expect(rows.map((r) => [r.id, r.mime, b64(r.data)])).toEqual([
      [y.id, 'image/png', PNG.split(',')[1]],
      [x.id, 'image/webp', PIXEL.split(',')[1]],
    ]);
    // and the backup of the restored database is the same file
    expect(formatBackup(await takeBackup(target))).toBe(text);
    target.close();
  });
});
