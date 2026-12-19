// BT-137 in the database: the link from a ladder to the PP it started from survives saves, the edit form, export and
// import, an undone delete and each kind of delete; the batch is never written.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NextRequest } from 'next/server';
import { afterAll, beforeEach, expect, it } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-ladderstart-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'test.db').replace(/\\/g, '/')}`;

const db = await import('@/lib/server/db');
const { validateBatch, ticketView } = await import('@/lib/pp');
const { ladderFromPP, ladderOrigin, laddersFrom } = await import('@/lib/ladderStart');
const { detachPlan } = await import('@/lib/rollover');
const { formFromBet, formToBet, editPatch, newForm } = await import('@/lib/form');
const { buildExport } = await import('@/lib/transfer');
const bets = await import('@/app/api/bets/route');
const betRoute = await import('@/app/api/bets/[id]/route');
const restore = await import('@/app/api/bets/restore/route');
const imports = await import('@/app/api/import/route');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const post = (body: unknown) => new Request('http://x', { method: 'POST', body: JSON.stringify(body) });
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const patch = async (id: string, body: unknown) => {
  expect((await betRoute.PATCH(new NextRequest('http://x', { method: 'PATCH', body: JSON.stringify(body) }), params(id))).status).toBe(200);
  return (await db.getBet(id))!;
};
const del = async (id: string) => expect((await betRoute.DELETE(new NextRequest('http://x', { method: 'DELETE' }), params(id))).status).toBe(200);
const chainNow = async (ro: string) => (await db.listBets()).filter((b) => b.rolloverId === ro);

let batch: Awaited<ReturnType<typeof db.saveBatch>>;
let n = 0;
beforeEach(async () => {
  const v = validateBatch({ name: 'A', placedDate: '2026-12-18', book: 'X', stake: 0.5, legs: [{ id: 'k', selection: 'K', odds: 2000, tier: 'mm', result: 'won' }], tickets: [{ id: 't7', number: 7, legIds: ['k'], placed: true, stake: 0.5 }, { id: 't8', number: 8, legIds: ['k'], placed: true, stake: 0.5 }] });
  if (!v.ok) throw new Error(v.error);
  batch = await db.saveBatch(v.value);
});

/** A ladder of two rungs from PP 7, saved as the app saves them. */
async function ladder() {
  const f = ladderFromPP(ticketView(batch.tickets[0]!, batch), batch)!;
  const ro = `ro-${++n}`;
  const add = async (over: object) => {
    const v = formToBet({ ...newForm({ book: '', sport: '', situation: 'pregame', type: 'solo' }, '2026-12-19'), odds: '2', ...f.prefill, ...over });
    if (!v.ok) throw new Error(v.error);
    const r = await bets.POST(post({ ...v.value, rolloverId: ro, ladder: { goalRungs: null, goalAmount: null, taken: false }, source: f.source }));
    expect(r.status).toBe(201);
    return (await db.getBet(((await r.json()) as { id: string }).id))!;
  };
  const one = await add({ betText: 'one', result: 'won' });
  await new Promise((ok) => setTimeout(ok, 5));
  return { ro, one, two: await add({ betText: 'two', stake: '2000' }), source: f.source };
}

it('survives settling, the edit form and the goal; the batch is not written', async () => {
  const { ro, one, two, source } = await ladder();
  expect([one.stake, one.book, one.money, one.source, two.source]).toEqual([1000, 'X', 'real', source, source]);
  let now = await patch(two.id, { result: 'lost' });
  const v = formToBet({ ...formFromBet(now), betText: 'mine' });
  if (!v.ok) throw new Error(v.error);
  now = await patch(two.id, editPatch(now, v.value));
  now = await patch(two.id, { ladder: { goalRungs: 3, goalAmount: null, taken: false } });
  expect([now.betText, now.source]).toEqual(['mine', source]);
  expect(ladderOrigin(await chainNow(ro), [batch])).toMatchObject({ name: 'PP 7, A', total: -0.5 });
  expect(await db.getBatch(batch.id)).toStrictEqual(batch);
});

it('a rung deleted or taken out leaves the link on the ladder; undone, it is as it was', async () => {
  const { ro, one, two } = await ladder();
  await del(one.id);
  expect(laddersFrom(await chainNow(ro), batch.id).get('t7')).toBe(ro);
  expect((await restore.POST(post([one]))).status).toBe(201);
  expect(await db.getBet(one.id)).toStrictEqual(one);

  const out = await patch(one.id, detachPlan([one, two], one)[0]!.patch);
  expect([out.rolloverId, 'source' in out]).toEqual([null, false]);
  expect(laddersFrom(await chainNow(ro), batch.id).get('t7')).toBe(ro);
  expect((await patch(one.id, { rolloverId: ro, ladder: one.ladder, banked: false, source: one.source })).source).toStrictEqual(one.source);
});

it('the whole ladder deleted frees the PP; undo, and export and import, bring the link back', async () => {
  const { ro, one, two } = await ladder();
  const file = JSON.parse(JSON.stringify(buildExport([one, two], '1', undefined, [], [batch])));
  const gone = async () => {
    await del(one.id);
    await del(two.id);
    expect(laddersFrom(await db.listBets(), batch.id).size).toBe(0);
  };
  await gone();
  expect((await restore.POST(post([one, two]))).status).toBe(201);
  expect(laddersFrom(await db.listBets(), batch.id).get('t7')).toBe(ro);
  await gone();
  await db.deleteBatch(batch.id);
  expect((await imports.POST(post(file))).status).toBe(200);
  expect([await db.getBet(one.id), await db.getBet(two.id)]).toStrictEqual([one, two]);
  expect(ladderOrigin(await chainNow(ro), [(await db.getBatch(batch.id))!])?.name).toBe('PP 7, A');
});

it('deleting the PP or its batch keeps the ladder and only drops the link', async () => {
  const { ro, one, two } = await ladder();
  const { id, createdAt: _c, updatedAt: _u, ...rest } = batch;
  void [_c, _u];
  await db.saveBatch({ ...rest, tickets: rest.tickets.slice(1) }, id);
  expect(ladderOrigin(await chainNow(ro), [(await db.getBatch(id))!])).toBeNull();
  await db.deleteBatch(id);
  expect([await db.getBet(one.id), await db.getBet(two.id)]).toStrictEqual([one, two]);
});
