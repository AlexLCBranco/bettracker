// BT-209: names joined by hand, as stored; they come with /api/units.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-same-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'x.db').replace(/\\/g, '/')}`;

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

it('joins one name, keeps the others, and separates it again', async () => {
  const { PUT } = await import('@/app/api/same-names/route');
  const units = await import('@/app/api/units/route');
  const put = (body: unknown) => PUT(new Request('http://x/api/same-names', { method: 'PUT', body: JSON.stringify(body) }));
  const read = async () => ((await (await units.GET()).json()) as { sameNames: unknown }).sameNames;
  expect(await read()).toEqual({});
  await put({ 'nba|wemby': 'nba|wembanyama' });
  await put({ 'nba|sga': 'nba|shai' });
  expect(await read()).toEqual({ 'nba|wemby': 'nba|wembanyama', 'nba|sga': 'nba|shai' });
  expect((await put({ 'nba|a': 'nfl|a' })).status).toBe(400);
  await put({ 'nba|wemby': null });
  expect(await read()).toEqual({ 'nba|sga': 'nba|shai' });
});
