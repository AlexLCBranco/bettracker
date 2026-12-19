// BT-136 in the database: the link between a bet and the PP legs it came from survives every save of the bet, export and
// import, an undone delete and each kind of delete on the batch's side; the batch itself is never written.
import { createClient } from '@libsql/client';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NextRequest } from 'next/server';
import { afterAll, beforeEach, expect, it } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-ppbets-'));
const url = `file:${join(dir, 'test.db').replace(/\\/g, '/')}`;
process.env.TURSO_DATABASE_URL = url;

const db = await import('@/lib/server/db');
const { validateBatch } = await import('@/lib/pp');
const { betFromLegs, betsOnLeg, legPicks, ppLegsOf, settleSource } = await import('@/lib/ppBets');
const { formToBet, formFromBet, editPatch, newForm } = await import('@/lib/form');
const { editDutchDraft, planDutchEdit } = await import('@/lib/dutch');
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
const patch = async (id: string, body: unknown) => {
  const r = await betRoute.PATCH(new NextRequest('http://x', { method: 'PATCH', body: JSON.stringify(body) }), { params: Promise.resolve({ id }) });
  expect(r.status).toBe(200);
  return (await db.getBet(id))!;
};

let batch: Awaited<ReturnType<typeof db.saveBatch>>;
const input = () => {
  const v = validateBatch({
    name: 'A', placedDate: '2026-12-19', book: 'X', stake: 0.5,
    legs: [
      { id: 'k', selection: 'Kane 2+', game: 'G1', odds: 1.9, tier: 'mm' },
      { id: 'c', selection: 'P + Q', odds: 3, tier: 'major', parts: [{ selection: 'P', game: 'G2', odds: 1.5 }, { selection: 'Q', game: 'G3', odds: 2.2 }] },
    ],
    tickets: [{ id: 't', number: 1, legIds: ['k', 'c'], stake: 0.5 }],
  });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};
async function log(...ids: string[]) {
  const f = betFromLegs(batch, batch.legs, batch.legs.filter((l) => ids.includes(l.id)).flatMap(legPicks))!;
  const v = formToBet({ ...newForm({ book: '', sport: '', situation: 'pregame', type: 'solo' }, '2026-12-19'), stake: '50', ...f.prefill });
  if (!v.ok) throw new Error(v.error);
  const r = await bets.POST(post({ ...v.value, source: settleSource(f.source, v.value.legs) }));
  expect(r.status).toBe(201);
  return (await db.getBet(((await r.json()) as { id: string }).id))!;
}
beforeEach(async () => {
  batch = await db.saveBatch(input());
});

it('a bets table from before gets the column, and its bets read exactly as they did', async () => {
  const c = createClient({ url });
  const plain = await bets.POST(post({ stake: 1, odds: 2, result: 'pending', placedDate: '2026-12-19', legs: [{ selection: 'old' }] }));
  const { id } = (await plain.json()) as { id: string };
  const before = await db.getBet(id);
  expect('source' in before!).toBe(false);
  await c.execute('ALTER TABLE bets DROP COLUMN source');
  await db.migrate(c);
  expect(await db.getBet(id)).toStrictEqual(before);
  c.close();
});

it('the link survives settling, the edit form, a dutch edit and a patch of the legs; the batch is not written', async () => {
  const bet = await log('k', 'c');
  expect(bet.source).toMatchObject({ kind: 'pp-legs', batch: batch.id, count: 3 });
  let now = await patch(bet.id, { result: 'won', cashout: null, legs: bet.legs.map((l) => ({ ...l, result: 'won' })) });
  expect(now.source).toStrictEqual(bet.source);
  const edited = formToBet({ ...formFromBet(now), stake: '20', betText: 'mine' });
  if (!edited.ok) throw new Error(edited.error);
  now = await patch(bet.id, editPatch(now, edited.value));
  expect([now.stake, now.source]).toStrictEqual([20, bet.source]);

  now = await patch(bet.id, { dutchId: 'd1' });
  const other = await patch((await log('k')).id, { dutchId: 'd1' });
  const plan = planDutchEdit(editDutchDraft([now, other]), [now, other], 'X', 'd1');
  if (!plan.ok) throw new Error(plan.error);
  now = await patch(bet.id, plan.plan.updates[0]!.patch);
  expect(now.source).toStrictEqual(bet.source);
  expect(ppLegsOf(now, batch).map((l) => l.id)).toEqual(['k', 'c']);
  expect(await db.getBatch(batch.id)).toStrictEqual(batch);
});

it('export and import, and an undone delete, bring the link back', async () => {
  const bet = await log('c');
  const file = JSON.parse(JSON.stringify(buildExport([bet], '1', undefined, [], [batch])));
  const gone = async () => {
    expect((await betRoute.DELETE(new NextRequest('http://x', { method: 'DELETE' }), { params: Promise.resolve({ id: bet.id }) })).status).toBe(200);
    // the mark is read from the bets: it goes with the bet
    expect(betsOnLeg(await db.listBets(), batch.id, batch.legs[1]!)).toEqual([]);
  };
  await gone();
  expect((await restore.POST(post([bet]))).status).toBe(201);
  expect(await db.getBet(bet.id)).toStrictEqual(bet);
  await gone();
  await db.deleteBatch(batch.id);
  expect((await imports.POST(post(file))).status).toBe(200);
  expect(await db.getBet(bet.id)).toStrictEqual(bet);
  expect(betsOnLeg([bet], batch.id, (await db.getBatch(batch.id))!.legs[1]!)).toHaveLength(1);
});

it('deleting the leg or the batch keeps the bet, with nothing to open', async () => {
  const bet = await log('k');
  const { id, createdAt: _c, updatedAt: _u, ...rest } = batch;
  void [_c, _u];
  await db.saveBatch({ ...rest, legs: rest.legs.slice(1), tickets: [] }, id);
  expect(ppLegsOf((await db.getBet(bet.id))!, (await db.getBatch(id))!)).toEqual([]);
  await db.deleteBatch(id);
  expect(await db.getBet(bet.id)).toStrictEqual(bet);
});
