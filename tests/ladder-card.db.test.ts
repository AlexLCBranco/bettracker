// BT-147: GET /api/ladders, read from the database: the same answer as from every bet, without reading every bet.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { betNames } from '@/lib/autocomplete';
import { toDutchNotes } from '@/lib/dutchNotes';
import { oneLadder, listLadders } from '@/lib/ladderCard';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-ladders-'));
process.env.NBA_SCHEDULE_FILE = 'tests/fixtures/nba-schedule.json';
process.env.FOOTBALL_SNAPSHOT_FILE = 'tests/fixtures/football-snapshot.json';
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'test.db').replace(/\\/g, '/')}`;

const db = await import('@/lib/server/db');
const { validateBet } = await import('@/lib/validate');
const { GET } = await import('@/app/api/ladders/route');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const DAY = '2026-11-20';
const add = async (over: Record<string, unknown>) => {
  const v = validateBet({ stake: 100, odds: 2, result: 'pending', placedDate: DAY, gameDate: DAY, book: 'Betano', betText: 'x', legs: [], ...over });
  if (!v.ok) throw new Error(v.error);
  return db.createBet(v.value);
};
const get = (query = '', headers: Record<string, string> = {}) => GET(new Request(`http://localhost/bets/api/ladders${query}`, { headers }));
const ladder = { goalRungs: null, goalAmount: 1000, taken: false };

beforeAll(async () => {
  // the proper spelling is only known from a bet that is on no ladder
  await add({ betText: 'McCain 20+ pts' });
  await add({ rolloverId: 'ro-shot', betText: 'A shot', result: 'won', banked: true });
  await add({ rolloverId: 'ro-l', ladder, betText: 'Mccain 25+ pts', result: 'won' });
  await add({ rolloverId: 'ro-l', ladder, betText: 'Rung two', stake: 200 });
  await add({ rolloverId: 'ro-over', ladder, betText: 'Dead', result: 'lost' });
  await db.patchDutchNote('ro-l', { label: 'streak', name: 'My ladder' });
  await db.saveLadderSeed({ id: 'ro-wait', amount: 40, money: 'real', book: '', source: null, goalRungs: null, goalAmount: null, createdAt: '2026-11-20T12:00:00.000Z' });
});

it('answers what every bet would give, and reads the ladders only', async () => {
  const bets = await db.listBets();
  const every = { bets, ladderSeeds: await db.listLadderSeeds(), names: betNames(bets), dutchNotes: toDutchNotes(await db.listDutchNotes()) };
  expect(await (await get()).json()).toEqual(listLadders(every));
  expect((await (await get()).json()).finished.map((l: { id: string }) => l.id)).toEqual(['ro-over']);
  expect(await (await get('?q=dead')).json()).toEqual(listLadders(every, 'dead'));
  for (const id of ['ro-l', 'ro-over', 'ro-wait']) expect(await (await get(`?id=${id}`)).json()).toEqual(oneLadder(id, every));
  expect((await (await get('?id=ro-l')).json()).ladder).toMatchObject({ title: 'My ladder', label: 'streak', picks: 'McCain 25+ pts → Rung two' });
  expect((await db.readLadders()).bets.map((b) => b.betText).sort()).toEqual(['Dead', 'Mccain 25+ pts', 'Rung two']);
});

it('BT-170: what started a ladder is read with it: a dutch, a rollover, a plain bet, for a waiting ladder too', async () => {
  const from = async (id: string) => (await (await get(`?id=${id}`)).json()).ladder.from;
  for (const name of ['AD 25+ pts', 'Trae 25+ pts']) await add({ dutchId: 'd-1', result: 'won', odds: 3, betText: '', legs: [{ sport: 'NBA', game: '', market: '', selection: name, odds: 3 }] });
  await db.patchDutchNote('d-1', { name: 'AD or Trae' });
  await add({ rolloverId: 'ro-d', ladder, betText: 'Rung', stake: 300, source: { kind: 'dutch-win', dutch: 'd-1' } });
  await db.saveLadderSeed({ id: 'ro-w2', amount: 40, money: 'real', book: '', source: { kind: 'bet-win', of: 'rollover', id: 'ro-shot' }, goalRungs: null, goalAmount: null, createdAt: '2026-11-20T12:00:00.000Z' });
  const kept = await add({ betText: 'Kept bet' });
  await add({ rolloverId: 'ro-c', ladder: { ...ladder, from: [kept.id, 'gone', 7] }, betText: 'Copied' });
  expect(await from('ro-d')).toEqual({ name: 'AD or Trae dutch', how: 'both won', url: '/bets?sel=dutch%3Ad-1' });
  expect(await from('ro-w2')).toEqual({ name: 'A shot rollover', how: 'still open', url: '/bets?sel=rollover%3Aro-shot' });
  expect(await from('ro-c')).toEqual({ name: 'Kept bet', how: 'pending', url: `/bets?sel=${encodeURIComponent(`bet:${kept.id}`)}` });
  expect(await from('ro-l')).toBeUndefined();
});

it('304 once the reader holds that stamp; 404 in plain words for a ladder that is gone, or a rollover', async () => {
  const res = await get('?id=ro-l');
  const again = await get('?id=ro-l', { 'If-None-Match': res.headers.get('etag')! });
  expect([res.status, again.status, await again.text()]).toEqual([200, 304, '']);
  for (const id of ['gone', 'ro-shot', '']) {
    const none = await get(`?id=${id}`);
    expect([none.status, await none.json()]).toEqual([404, { error: 'This ladder is not in bettracker any more' }]);
  }
});

it("BT-279: a football leg on the card links to its match's board; a match not found has no link", async () => {
  await add({ rolloverId: 'ro-foot', ladder, type: 'combination', gameDate: '2026-10-20', legs: ['Coventry x Chelsea', 'Flamengo x Palmeiras'].map((game) => ({ sport: 'Football', game, market: '', selection: game, odds: 1.5 })) });
  const { rows } = (await (await get('?id=ro-foot')).json()).ladder as { rows: { kind: string; url?: string }[] };
  expect(rows.filter((x) => x.kind === 'leg').map((x) => x.url)).toEqual(['https://gauntlet-home.vercel.app/?match=401876543', undefined]);
});
