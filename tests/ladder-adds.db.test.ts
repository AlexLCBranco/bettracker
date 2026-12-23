// BT-180 in the database: waiting amounts change all together or not at all, a rung keeps what was added to it, and one
// day's bets bring the ladder a dutch's win was added to.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { joinSeeds, type LadderSeed } from '@/lib/ladderSeed';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-ladderadds-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'test.db').replace(/\\/g, '/')}`;

const db = await import('@/lib/server/db');
const { validateBet } = await import('@/lib/validate');
const { POST } = await import('@/app/api/ladder-seeds/route');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const post = (body: unknown) => POST(new Request('http://x', { method: 'POST', body: JSON.stringify(body) }));
const seed = (id: string, over: Partial<LadderSeed> = {}): LadderSeed => ({ id, amount: 1747.52, money: 'hypothetical', book: '', source: null, goalRungs: null, goalAmount: null, createdAt: '2026-12-20T10:00:00.000Z', ...over });
const ids = async () => (await db.listLadderSeeds()).map((s) => s.id);
const add = async (over: Record<string, unknown>) => {
  const v = validateBet({ stake: 100, odds: 2, result: 'pending', placedDate: '2026-12-10', gameDate: '2026-12-10', book: 'X', betText: 'x', legs: [], ...over });
  if (!v.ok) throw new Error(v.error);
  return db.createBet(v.value);
};

it('two are joined and undone in one request; one that cannot be read changes nothing', async () => {
  const [a, b] = [seed('a'), seed('b')];
  await db.saveLadderSeed(a);
  await db.saveLadderSeed(b);
  const one = joinSeeds(a, b, 'j')!;
  expect((await post({ put: [one], gone: ['a', 'b'] })).status).toBe(200);
  expect(await db.listLadderSeeds()).toEqual([one]);
  expect((await post({ put: [a, b], gone: ['j'] })).status).toBe(200);
  expect(await db.listLadderSeeds()).toEqual([a, b]);
  for (const bad of [{ put: [{ ...one, amount: 0 }], gone: ['a'] }, { put: [one], gone: [5] }, {}, null]) expect((await post(bad)).status).toBe(400);
  expect(await ids()).toEqual(['a', 'b']);
});

it('a rung keeps what was added, and its dutch and it are read together', async () => {
  const source = { kind: 'dutch-win', dutch: 'D' };
  const added = [{ id: 'p', amount: 50, book: 'X', source, createdAt: '2026-12-11T10:00:00.000Z' }];
  const L = { goalRungs: null, goalAmount: null, taken: false };
  for (const n of [1, 2]) await add({ dutchId: 'D', stake: 25, result: 'won', betText: `split ${n}` });
  await add({ rolloverId: 'lad', ladder: L, result: 'won', gameDate: '2026-12-11' });
  const second = await add({ rolloverId: 'lad', ladder: { ...L, added }, stake: 250, gameDate: '2026-12-12' });
  expect((await db.listBets()).find((b) => b.id === second.id)!.ladder).toEqual({ ...L, added });
  expect((await db.readDay('2026-12-10')).bets.map((b) => b.rolloverId).filter(Boolean)).toHaveLength(2);
  expect((await db.readDay('2026-12-12')).bets.filter((b) => b.dutchId === 'D')).toHaveLength(2);
});
