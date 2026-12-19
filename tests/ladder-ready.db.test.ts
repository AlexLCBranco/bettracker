// BT-138 in the database: dismissals survive a reload, an export and an import; wins from before this version give no
// reminder; and one day's cards count a dutch and its ladder as the whole log does.
import { createClient } from '@libsql/client';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, expect, it, vi } from 'vitest';
import type { BetInput } from '@/lib/types';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-ladderready-'));
let n = 0;
let url = '';

/** The app as a new server process: every module loaded again, on the database named. */
async function start(file = url) {
  url = file;
  process.env.TURSO_DATABASE_URL = url;
  vi.resetModules();
  const db = await import('@/lib/server/db');
  return { db, units: await import('@/app/api/units/route'), ready: await import('@/app/api/ladder-ready/route'), imports: await import('@/app/api/import/route'), ...(await import('@/lib/ladderReady')), ...(await import('@/lib/transfer')), ...(await import('@/lib/validate')), ...(await import('@/lib/pp')) };
}
type App = Awaited<ReturnType<typeof start>>;
const fresh = () => `file:${join(dir, `t${++n}.db`).replace(/\\/g, '/')}`;

let app: App;
beforeEach(async () => {
  app = await start(fresh());
});
afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const req = (method: string, body: unknown) => new Request('http://x', { method, body: JSON.stringify(body) });
const input = (a: App, over: Record<string, unknown>): BetInput => {
  const v = a.validateBet({ stake: 50, odds: 3, result: 'won', placedDate: '2026-12-10', gameDate: '2026-12-10', book: 'X', legs: [{ selection: 'A' }], ...over });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};
const win = (a: App, id: string, over: Record<string, unknown> = {}) => a.db.createBets([input(a, { dutchId: id, ...over }), input(a, { dutchId: id, ...over })]);
const batch = (a: App, name = 'A') => {
  const v = a.validateBatch({ name, placedDate: '2026-12-18', book: 'X', stake: 0.5, legs: [{ id: 'k', selection: 'K', odds: 2000, tier: 'mm', result: 'won' }], tickets: [{ id: 't7', number: 7, legIds: ['k'], placed: true, stake: 0.5 }] });
  if (!v.ok) throw new Error(v.error);
  return a.db.saveBatch(v.value);
};
const dismissed = async (a: App) => ((await (await a.units.GET()).json()) as { ladderDismissed: string[] }).ladderDismissed;
/** The lines the Bets page shows. */
const lines = async (a: App) => {
  const bets = await a.db.listBets();
  return a.readyWins([...a.dutchWins(bets), ...a.ppWins(await a.db.listBatches())], bets, await dismissed(a)).map((w) => w.key).sort();
};
const exported = async (a: App) => JSON.parse(JSON.stringify(a.buildExport(await a.db.listBets(), 'x', undefined, [], await a.db.listBatches(), [], [], [], [], {}, await a.db.listLadderDismissed())));

it('a dismissal survives a restart, can be taken back, and refuses anything that is no win', async () => {
  await win(app, 'D');
  const b = await batch(app);
  expect(await lines(app)).toEqual(['dutch:D', `pp:${b.id}:t7`]);
  expect((await app.ready.PUT(req('PUT', { key: 'dutch:D', dismissed: true }))).status).toBe(200);
  expect((await app.ready.PUT(req('PUT', { key: 'dutch:D', dismissed: true }))).status).toBe(200);
  const before = await app.db.listBets();
  app = await start();
  expect(await lines(app)).toEqual([`pp:${b.id}:t7`]);
  expect(await app.db.listBets()).toEqual(before);
  await app.ready.PUT(req('PUT', { key: 'dutch:D', dismissed: false }));
  expect(await lines(app)).toHaveLength(2);
  for (const bad of [{ key: "dutch:x' OR 1", dismissed: true }, { key: 'dutch:D' }, { key: 'bet:1', dismissed: true }, null]) expect((await app.ready.PUT(req('PUT', bad))).status).toBe(400);
  expect(await dismissed(app)).toEqual([]);
});

it('export and import carry it: the same lines on a fresh database, and importing twice changes nothing', async () => {
  await win(app, 'D');
  await win(app, 'E');
  const b = await batch(app);
  await app.db.setLadderDismissed('dutch:D', true);
  const file = await exported(app);
  expect(file.ladderDismissed).toEqual(['dutch:D']);
  app = await start(fresh());
  expect((await app.imports.POST(req('POST', file))).status).toBe(200);
  expect(await lines(app)).toEqual(['dutch:E', `pp:${b.id}:t7`]);
  // here already: the file does not touch what was decided since
  await app.db.setLadderDismissed('dutch:D', false);
  expect((await app.imports.POST(req('POST', file))).status).toBe(200);
  expect(await lines(app)).toEqual(['dutch:D', 'dutch:E', `pp:${b.id}:t7`]);
});

it('a file from before this version brings no reminder', async () => {
  await win(app, 'D');
  await batch(app);
  const { ladderDismissed: _d, ...old } = await exported(app);
  void _d;
  app = await start(fresh());
  expect((await app.imports.POST(req('POST', old))).status).toBe(200);
  expect(await lines(app)).toEqual([]);
  await win(app, 'N');
  expect(await lines(app)).toEqual(['dutch:N']);
});

it('wins that were there when this version first opens the database give no reminder; later ones do', async () => {
  await win(app, 'old');
  await win(app, 'half', { result: 'pending' });
  const b = await batch(app);
  const bets = await app.db.listBets();
  // the database as the version before left it, however much later it is opened by this one
  const c = createClient({ url });
  await c.batch(['DROP TABLE ladder_dismissed', "DELETE FROM meta WHERE key = 'bt138-ready-since'"], 'write');
  c.close();

  app = await start();
  expect(await lines(app)).toEqual([]);
  expect(await dismissed(app)).toEqual(['dutch:old', `pp:${b.id}:t7`]);
  expect(await app.db.listBets()).toEqual(bets);
  // the button is still there: the win is, only its reminder is not
  expect(app.dutchWins(bets).map((w) => w.key)).toEqual(['dutch:old']);

  // a dutch logged before and won after does remind, also after another restart
  for (const x of bets.filter((y) => y.dutchId === 'half')) await app.db.updateBet(x, input(app, { ...x, result: 'won' }));
  expect(await lines(app)).toEqual(['dutch:half']);
  app = await start();
  expect(await lines(app)).toEqual(['dutch:half']);
});

it("one day's cards: the dutch and its ladder on different days share the money as in the whole log", async () => {
  await win(app, 'D');
  await app.db.createBet(input(app, { rolloverId: 'L', stake: 150, odds: 2, result: 'lost', placedDate: '2026-12-11', gameDate: '2026-12-11', ladder: { goalRungs: null, goalAmount: null, taken: false }, source: { kind: 'dutch-win', dutch: 'D' } }));
  await app.db.createBet(input(app, { placedDate: '2026-12-12', gameDate: '2026-12-12' }));
  const { dayCards } = await import('@/lib/dayCards');
  const nets = async (d: string) => dayCards(d, await app.db.readDay(d)).cards.map((c) => c.net);
  expect(await nets('2026-12-10')).toEqual([50]);
  expect(await nets('2026-12-11')).toEqual([0]);
  expect((await app.db.readDay('2026-12-12')).bets).toHaveLength(1);
});

it('a ladder waiting for its first bet survives a restart, is exported and imported once, and can be removed', async () => {
  const seed = { id: 'ro-wait', amount: 150, money: 'hypothetical' as const, book: '', source: null, goalRungs: null, goalAmount: 900, createdAt: '2026-12-19T10:00:00.000Z' };
  await app.db.saveLadderSeed(seed);
  expect(((await (await app.units.GET()).json()) as { ladderSeeds: unknown[] }).ladderSeeds).toEqual([seed]);
  await app.db.importLadderSeeds([{ ...seed, amount: 1 }]);
  expect(await app.db.listLadderSeeds()).toEqual([seed]);
  await app.db.deleteLadderSeed('ro-wait');
  expect(await app.db.listLadderSeeds()).toEqual([]);
});
