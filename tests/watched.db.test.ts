// BT-223: the games marked watched, as stored; they come with /api/units.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-watched-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'x.db').replace(/\\/g, '/')}`;

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

it('marks a game, changes it, takes the mark off, and an import adds only what has none', async () => {
  const { PUT } = await import('@/app/api/watched/route');
  const units = await import('@/app/api/units/route');
  const { importWatched } = await import('@/lib/server/db');
  const put = (body: unknown) => PUT(new Request('http://x/api/watched', { method: 'PUT', body: JSON.stringify(body) }));
  const read = async () => ((await (await units.GET()).json()) as { watched: unknown }).watched;
  const [a, b] = ['2026-12-25|NYK vs SAS', '2026-12-25|BOS vs LAL'];
  expect(await read()).toEqual({});
  await put({ [a]: true, [b]: true });
  await put({ [b]: false });
  expect(await read()).toEqual({ [a]: true, [b]: false });
  expect((await put({ 'no day': true })).status).toBe(400);
  await put({ [a]: null });
  expect(await read()).toEqual({ [b]: false });
  await importWatched({ [a]: false, [b]: true });
  expect(await read()).toEqual({ [a]: false, [b]: false });
});
