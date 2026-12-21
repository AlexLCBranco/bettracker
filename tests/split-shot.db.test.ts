// Splitting a banked shot, joined back and undone, as the database and the API keep it.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import type { Bet } from '@/lib/types';
import type { Swap } from '@/lib/splitShot';
import { bet, dutchBets } from './helpers';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-split-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 's.db').replace(/\\/g, '/')}`;
afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const strip = (bets: Bet[]) => bets.map(({ updatedAt: _u, ...b }) => (void _u, b)).sort((a, b) => a.id.localeCompare(b.id));

it('splits, undoes, splits and joins: the bets, their times and the notes come back as they were', async () => {
  const db = await import('@/lib/server/db');
  const { withLadderWins } = await import('@/lib/ladderMoney');
  const { POST: restore } = await import('@/app/api/bets/restore/route');
  const { POST: create } = await import('@/app/api/bets/route');
  const { POST, PUT } = await import('@/app/api/bets/split/route');
  const req = (body: unknown) => new Request('http://x/api', { method: 'POST', body: JSON.stringify(body) });
  const d = dutchBets('d', [{ stake: 1000, odds: 2.1, result: 'won', rolloverId: 'r', banked: true, unitSize: 1000 }, { stake: 1000, odds: 2.4, result: 'won', unitSize: 1000 }]);
  const rung = bet({ stake: 2400, rolloverId: 'l', gameDate: '2026-11-25', ladder: { goalRungs: null, goalAmount: null, taken: false }, source: { kind: 'dutch-win', dutch: 'd' }, createdAt: '2026-11-21T12:00:00.000Z' });
  await restore(req([...d, rung]));
  await db.patchDutchNote('d', { name: 'Big double' });
  const before = strip(await db.listBets());

  const res = await POST(req({ split: 'r' }));
  expect(res.status).toBe(200);
  const { back } = (await res.json()) as { back: Swap };
  const now = await db.listBets();
  expect(now).toHaveLength(5);
  expect(now.filter((b) => b.dutchId).map((b) => [b.stake, b.createdAt.slice(0, 10), b.splitFrom?.id])).toEqual(Array(4).fill([500, '2026-11-20', 'r']));
  expect((await db.listDutchNotes()).map((n) => n.name)).toEqual(['Big double', 'Big double']);
  // one day's cards read both halves with the ladder: its money is whole there too
  const day = await db.readDay('2026-11-25');
  expect(withLadderWins(day.bets).find((b) => b.id === rung.id)!.fromWin).toBe(2400);

  expect((await PUT(req(back))).status).toBe(200);
  expect(strip(await db.listBets())).toEqual(before);
  expect(await db.listDutchNotes()).toHaveLength(1);

  await POST(req({ split: 'r' }));
  expect((await POST(req({ join: 'r' }))).status).toBe(200);
  expect(strip(await db.listBets())).toEqual(before);
  expect((await POST(req({ join: 'r' }))).status).toBe(409);
  expect((await POST(req({}))).status).toBe(400);

  // a copy of a half is a bet of its own
  const { back: _b, put } = (await (await POST(req({ split: 'r' }))).json()) as { back: Swap; put: Bet[] };
  void _b;
  const copy = (await (await create(req({ ...put[0]!, rolloverId: null, dutchId: null, banked: false }))).json()) as Bet;
  expect((await db.getBet(copy.id))!.splitFrom).toBeUndefined();
});
