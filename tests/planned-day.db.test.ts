// BT-171: GET /api/planned: a day's planned picks and what became of each, from the database.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, expect, it } from 'vitest';
import { plannedDay } from '@/lib/plannedDay';
import { readSkipped } from '@/lib/skippedBets';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-planned-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'test.db').replace(/\\/g, '/')}`;
const db = await import('@/lib/server/db');
const { validateBet } = await import('@/lib/validate');
const { GET, POST } = await import('@/app/api/planned/route');
const { DELETE, PUT } = await import('@/app/api/planned-bets/route');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const DAY = '2099-01-10';
const pick = (id: string, n: number, date = DAY) => ({ id, selection: `Pick ${id}`, odds: n === 1 ? 1.8 : null, date, createdAt: `2026-12-20T12:00:0${n}.000Z` });
const send = (f: typeof PUT | typeof DELETE, body: unknown) => f(new Request('http://localhost/bets/api/planned-bets', { method: 'POST', body: JSON.stringify(body) }));
const get = (date: string, headers = {}) => GET(new Request(`http://localhost/bets/api/planned?date=${date}`, { headers }));
const day = async (date = DAY) => (await (await get(date)).json()).picks as { id: string; state: string }[];
const bet = async () => {
  const v = validateBet({ stake: 10, odds: 2, result: 'pending', placedDate: DAY, gameDate: DAY, betText: 'x', legs: [] });
  if (!v.ok) throw new Error(v.error);
  return db.createBet(v.value);
};

beforeEach(async () => {
  for (const [i, id] of ['wait', 'placed', 'skipped', 'removed'].entries()) await send(PUT, pick(id, i + 1));
  await send(PUT, pick('other', 5, '2099-01-11'));
});

it('a day with placed, skipped and waiting picks, in the order written; a removed one and another day are left out', async () => {
  const made = await bet();
  await send(DELETE, { id: 'placed', bet: made.id });
  await db.saveSkippedBet(readSkipped({ id: 'sk', why: 'Odds melted', bet: { betText: 'Pick skipped', placedDate: DAY, legs: [] } })!);
  await send(DELETE, { id: 'skipped', skip: 'sk' });
  await send(DELETE, { id: 'removed' });
  const res = await get(DAY);
  expect(await res.json()).toMatchObject({
    api: 1,
    date: DAY,
    picks: [
      { id: 'wait', text: 'Pick wait', state: 'waiting', pill: { label: 'Planned' }, odds: '1.80', why: '', place: '/bets?place=wait' },
      { id: 'placed', state: 'placed', pill: { label: 'Placed' }, odds: '', url: `/bets?sel=${encodeURIComponent(`bet:${made.id}`)}` },
      { id: 'skipped', state: 'skipped', pill: { label: 'Skipped' }, why: 'Odds melted' },
    ],
  });
  expect((await get(DAY, { 'If-None-Match': res.headers.get('etag')! })).status).toBe(304);
  // off the plan for the app
  expect((await db.listPlannedBets()).map((p) => p.id)).toEqual(['other', 'wait']);

  // undone: it is on the plan again, once; its bet deleted: not listed
  await send(PUT, pick('skipped', 3));
  expect((await day()).map((p) => p.state)).toEqual(['waiting', 'placed', 'waiting']);
  await db.deleteBet(made.id);
  expect((await day()).map((p) => p.id)).toEqual(['wait', 'skipped']);
  expect((await get('soon')).status).toBe(400);
});

it('a day that is over: not placed, with no "Place"', () => {
  const of = (today: string) => plannedDay('2026-12-20', today, { planned: [pick('p', 1, '2026-12-20')], left: [], bets: new Set(), skipped: [] }).picks[0]!;
  expect(of('2026-12-20')).toMatchObject({ state: 'waiting', place: '/bets?place=p' });
  expect(of('2026-12-21')).toMatchObject({ state: 'not-placed', pill: { label: 'Not placed' } });
  expect(of('2026-12-21').place).toBeUndefined();
});

it('BT-183: a pick made from the whiteboard, and the bets placed from it with their result', async () => {
  const post = (body: unknown) => POST(new Request('http://localhost/bets/api/planned', { method: 'POST', body: JSON.stringify(body) }));
  const ask = async (id: string) => {
    const res = await GET(new Request(`http://localhost/bets/api/planned?pick=${id}`));
    return { status: res.status, body: await res.json() };
  };
  const made = await post({ date: DAY, selection: 'Lakers ML', game: 'Suns @ Lakers', reason: 'B2B', choice: 'Both', confidence: 4, board: 'https://x.app/?game=1' });
  expect(made.status).toBe(201);
  const { id } = (await made.json()) as { id: string };
  expect((await post({ date: DAY, selection: 'x', choice: 'Under' })).status).toBe(400);
  expect((await db.listPlannedBets()).find((p) => p.id === id)).toMatchObject({ selection: 'Lakers ML', game: 'Suns @ Lakers', reason: 'B2B', choice: 'Both', confidence: 4 });
  expect(await ask(id)).toMatchObject({ status: 200, body: { id, state: 'waiting', bets: [] } });

  // placed as a dutch: both splits, by the angle they carry
  const split = (selection: string) => {
    const v = validateBet({ stake: 10, odds: 2, result: 'pending', placedDate: DAY, gameDate: DAY, dutchId: 'du', legs: [{ selection }], angle: { pick: id, reason: 'B2B', choice: 'Both' } });
    if (!v.ok) throw new Error(v.error);
    return v.value;
  };
  const bets = await db.createBets([split('Lakers ML'), split('Reaves 20+')]);
  await send(DELETE, { id, bet: bets[0]!.id });
  const { updateBet, getBet } = db;
  // an edit keeps the angle
  await updateBet(bets[0]!, { ...bets[0]!, result: 'won' });
  expect((await getBet(bets[0]!.id))!.angle).toEqual({ pick: id, reason: 'B2B', choice: 'Both' });
  expect((await ask(id)).body).toMatchObject({ state: 'placed', bets: [{ id: bets[0]!.id, text: 'Lakers ML', result: 'won', profit: 10, url: `/bets?sel=${encodeURIComponent(`bet:${bets[0]!.id}`)}` }, { result: 'pending', profit: null }] });
  for (const b of bets) await db.deleteBet(b.id);
  expect((await ask(id)).status).toBe(404);

  // a pick made by hand is answered too, by the bet it became
  const plain = await bet();
  await send(DELETE, { id: 'placed', bet: plain.id });
  expect((await ask('placed')).body).toMatchObject({ state: 'placed', bets: [{ id: plain.id }] });
  expect((await ask('nothing')).status).toBe(404);
});
