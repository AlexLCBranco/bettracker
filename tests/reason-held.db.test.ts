// BT-184: "Did the reason hold?" on the bets placed from an Angle card: set, changed and cleared, in the app and from the whiteboard.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { angleOf, angleSide, heldChanges, readAngle, readHeldSave } from '@/lib/angle';
import type { AngleChoice, BetAngle, PlannedBet } from '@/lib/types';
import { bet, leg } from './helpers';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-held-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'test.db').replace(/\\/g, '/')}`;
const db = await import('@/lib/server/db');
const { validateBet } = await import('@/lib/validate');
const { GET, PUT } = await import('@/app/api/planned/route');
const { editBet } = await import('@/lib/server/editBet');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const DAY = '2099-01-10';
const board = 'https://gauntlet-home.vercel.app/?game=1';
const pick = (id: string, selection: string, choice: AngleChoice = 'Both', reason = 'Suns on a B2B'): PlannedBet => ({ id, selection, odds: null, date: DAY, createdAt: '2026-12-20T12:00:00.000Z', reason, choice, board });
const input = (angle: BetAngle | null) => {
  const v = validateBet({ stake: 10, odds: 2, result: 'pending', placedDate: DAY, gameDate: DAY, legs: [{ selection: 'x' }], angle });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};
const put = async (body: unknown) => {
  const res = await PUT(new Request('http://localhost/bets/api/planned', { method: 'PUT', body: JSON.stringify(body) }));
  return { status: res.status, body: await res.json() };
};
const held = async (id: string) => (await db.getBet(id))!.angle?.held;

it('the whiteboard sets, changes and clears it on both bets of a "Both", and on no other', async () => {
  const [ml, edge, other, plain] = await db.createBets([input(angleOf(pick('ml', 'Lakers ML'))), input(angleOf(pick('edge', 'Suns on a B2B'))), input(angleOf(pick('other', 'Celtics ML', 'ML'))), input(null)]);
  const ids = [ml!.id, edge!.id].sort();
  const said = async (v: boolean | null) => {
    const r = await put({ picks: ['ml', 'edge', 'never-placed'], held: v });
    expect([r.status, r.body.held, [...r.body.bets].sort()]).toEqual([200, v, ids]);
  };
  await said(true);
  expect([await held(ml!.id), await held(edge!.id), await held(other!.id)]).toEqual([true, true, undefined]);
  expect((await db.getBet(plain!.id))!.angle ?? null).toBeNull();
  const ask = await GET(new Request('http://localhost/bets/api/planned?pick=edge'));
  expect(await ask.json()).toMatchObject({ bets: [{ id: edge!.id, held: true }] });

  // an edit of something else keeps it, and so does the angle's rest
  await editBet((await db.getBet(ml!.id))!, { result: 'won' });
  expect((await db.getBet(ml!.id))!).toMatchObject({ result: 'won', angle: { pick: 'ml', reason: 'Suns on a B2B', choice: 'Both', board, side: 'ML', held: true } });

  await said(false);
  expect([await held(ml!.id), await held(edge!.id)]).toEqual([false, false]);
  await said(null);
  expect((await db.getBet(ml!.id))!.angle).toEqual(angleOf(pick('ml', 'Lakers ML')));
  expect(await put({ picks: ['never-placed'], held: true })).toMatchObject({ status: 200, body: { bets: [] } });
});

it("the app's own edit sets and clears it", async () => {
  const b = await db.createBet(input(angleOf(pick('app', 'Lakers ML', 'ML'))));
  await editBet(b, { angle: { ...b.angle!, held: false } });
  expect(await held(b.id)).toBe(false);
  await editBet((await db.getBet(b.id))!, { angle: b.angle });
  expect((await db.getBet(b.id))!.angle).toEqual(b.angle);
});

it('what does not read is refused', () => {
  for (const bad of [null, {}, { picks: [], held: true }, { picks: ['a b'], held: true }, { picks: ['a'] }, { picks: ['a'], held: 'yes' }, { picks: 'a', held: true }]) expect(readHeldSave(bad), JSON.stringify(bad)).toMatchObject({ ok: false });
  expect(readAngle({ pick: 'p', choice: 'ML', held: 'yes' })).toEqual({ pick: 'p', choice: 'ML' });
});

it('in the app one answer goes on the whole card: the pair, never another reason or board', () => {
  const of = (p: PlannedBet) => bet({ angle: angleOf(p) });
  const ml = of(pick('ml', 'Lakers ML'));
  const edge = of(pick('edge', 'Suns on a B2B'));
  const all = [ml, edge, of(pick('x', 'y', 'Edge', 'No Booker')), of({ ...pick('z', 'Lakers ML'), board: `${board}2` }), bet()];
  const changes = heldChanges(all, ml.angle!, true);
  expect(changes).toEqual([{ id: ml.id, angle: { ...ml.angle, held: true } }, { id: edge.id, angle: { ...edge.angle, held: true } }]);
  const after = all.map((b) => ({ ...b, angle: changes.find((c) => c.id === b.id)?.angle ?? b.angle }));
  expect(heldChanges(after, ml.angle!, true)).toEqual([]);
  expect(heldChanges(after, ml.angle!, null)).toEqual([{ id: ml.id, angle: ml.angle }, { id: edge.id, angle: edge.angle }]);
});

it('which bet of a "Both" it is: kept when placed, read from the text on an older one', () => {
  expect(angleOf(pick('a', 'Lakers ML'))).toMatchObject({ side: 'ML' });
  // the edge is the reason itself, even when it names the ML
  expect(angleOf(pick('a', 'Suns ML is a trap', 'Both', 'Suns ML is a trap'))).toMatchObject({ side: 'Edge' });
  expect(angleOf(pick('a', 'Lakers -5.5'))).toMatchObject({ side: 'Edge' });
  expect(angleOf(pick('a', 'Lakers ML', 'ML'))).not.toHaveProperty('side');
  const { side: _s, ...old } = angleOf(pick('a', 'Lakers ML'))!;
  void _s;
  expect(angleSide(bet({ legs: [leg({ selection: 'lakers ml' })] }), old)).toBe('ML');
  expect(angleSide(bet({ betText: 'Suns on a b2b', legs: [] }), old)).toBe('Edge');
});
