// BT-105: the day's games and bets for SelfChat's Bets chat, read from the database with its own key; the links.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { todayISO } from '@/lib/dates';
import { slimSchedule } from '@/lib/boxScore';
import { rambleLadders } from '@/lib/ladderCard';
import { rambleBetUrl, rambleDay, rambleGameUrl, rambleLadderUrl, SELFCHAT_URL } from '@/lib/ramble';
import { rambleKeyOk } from '@/lib/rambleKey';
import { sessionToken, SESSION_COOKIE } from '@/lib/auth';
import type { Bet } from '@/lib/types';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-ramble-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'test.db').replace(/\\/g, '/')}`;
// BT-113: the route reads the NBA schedule from the saved copy, never the network
process.env.NBA_SCHEDULE_FILE = 'tests/fixtures/nba-schedule.json';
const schedule = slimSchedule(JSON.parse(readFileSync('tests/fixtures/nba-schedule.json', 'utf8')));

const db = await import('@/lib/server/db');
const { validateBet } = await import('@/lib/validate');
const { GET } = await import('@/app/api/ramble/route');
const { proxy } = await import('@/proxy');

const KEY = 'ramble-key-for-tests-0123456789';
const PASSWORD = 'app-password-for-tests';
const env0 = { ...process.env };

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

// BT-43: a game bet on at 02:00 of the 21st belongs to the 20th
const LATE = todayISO(new Date(2026, 10, 21, 2, 0));
const DAY = '2026-11-20';
const NEXT = '2026-11-21';

const input = (over: Record<string, unknown> = {}) => {
  const v = validateBet({ stake: 100, odds: 2, result: 'pending', placedDate: DAY, gameDate: DAY, book: 'Betano', betText: 'lakers ml', legs: [{ sport: 'Basketball', game: 'Lakers vs Celtics', selection: 'Lakers' }], ...over });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};
const add = (over: Record<string, unknown> = {}) => db.createBet(input(over));

let solo: Bet;
let settled: Bet;
let combo: Bet;
let late: Bet;

beforeAll(async () => {
  solo = await add({ betText: 'Jokic 10+ ast', odds: 1.9, legs: [{ sport: 'Basketball', game: 'Nuggets @ Lakers', selection: 'Jokic 10+ ast' }], preAnalysis: 'secret note', label: 'my label' });
  settled = await add({ betText: 'Lakers ML', odds: 2.1, result: 'won', legs: [{ sport: 'Basketball', game: 'Nuggets @ Lakers', selection: 'Lakers ML' }] });
  await db.createBets([
    input({ dutchId: 'd-murray', betText: '', odds: 3, stake: 40, legs: [{ sport: 'Basketball', game: 'Nuggets @ Lakers', selection: 'Murray 20+ pts' }] }),
    input({ dutchId: 'd-murray', betText: '', odds: 4, stake: 30, legs: [{ sport: 'Basketball', game: 'Nuggets @ Lakers', selection: 'Murray 25+ pts' }] }),
  ]);
  combo = await add({
    type: 'combination',
    odds: 3.4,
    betText: 'two-game combo',
    legs: [
      { sport: 'Basketball', game: 'Celtics @ Knicks', selection: 'Brunson 25+', odds: 1.8 },
      { sport: 'Football', game: 'Flamengo vs Palmeiras', selection: 'Flamengo ML', odds: 1.9 },
    ],
  });
  late = await add({ placedDate: LATE, gameDate: LATE, betText: 'Late game bet', legs: [{ sport: 'Basketball', game: 'Suns @ Warriors', selection: 'Curry 5+ threes' }] });
  await add({ placedDate: NEXT, gameDate: NEXT, betText: 'Next day bet', legs: [{ sport: 'Basketball', game: 'Heat @ Bulls', selection: 'Heat ML' }] });
  await add({ betText: 'No game at all', legs: [{ sport: '', game: '', selection: 'No game at all' }] });
});

const list = async (date: string) => rambleDay(date, { ...(await db.readDay(date)), schedule });

describe('the day\'s list', () => {
  it('a 02:00 game belongs to the day before (BT-43)', async () => {
    expect(LATE).toBe(DAY);
    expect((await list(DAY)).games.flatMap((g) => g.bets.map((b) => b.id))).toContain(late.id);
    expect((await list(NEXT)).games.flatMap((g) => g.bets.map((b) => b.id))).not.toContain(late.id);
  });

  it('games with their sport and shown name; a solo, a settled bet and a dutch as one entry', async () => {
    const day = await list(DAY);
    expect(day.date).toBe(DAY);
    // in the Bets table's order (newest first)
    expect(day.games.map((g) => g.name).sort()).toEqual(['Celtics @ Knicks', 'Flamengo x Palmeiras', 'Nuggets @ Lakers', 'Suns @ Warriors']);
    const nuggets = day.games.find((g) => g.name === 'Nuggets @ Lakers')!;
    expect(nuggets.sport).toBe('Basketball');
    expect(nuggets.bets).toHaveLength(3);
    expect(nuggets.bets).toEqual(expect.arrayContaining([
      { id: solo.id, kind: 'bet', text: 'Jokic 10+ ast', odds: '1.90', settled: false },
      { id: settled.id, kind: 'bet', text: 'Lakers ML', odds: '2.10', settled: true },
      { id: 'd-murray', kind: 'dutch', text: expect.stringContaining('Murray'), odds: expect.any(String), settled: false },
    ]));
  });

  it('a two-game combination is under both its games', async () => {
    const day = await list(DAY);
    for (const name of ['Celtics @ Knicks', 'Flamengo x Palmeiras']) expect(day.games.find((g) => g.name === name)!.bets.map((b) => b.id)).toEqual([combo.id]);
  });

  it('no money, stake, book, notes or label in the answer', async () => {
    const text = JSON.stringify(await list(DAY));
    for (const word of ['stake', 'money', 'book', 'Betano', 'secret note', 'my label', 'profit', 'R$', 'Analysis']) expect(text).not.toContain(word);
    const keys = new Set((await list(DAY)).games.flatMap((g) => g.bets.flatMap((b) => Object.keys(b))));
    expect([...keys].sort()).toEqual(['id', 'kind', 'odds', 'settled', 'text']);
  });

  it('the links open SelfChat on a bet or a game, in the shape SelfChat reads', () => {
    const bet = new URL(rambleBetUrl('abc-1'));
    expect(`${bet.origin}/`).toBe(SELFCHAT_URL);
    expect(bet.searchParams.get('ramble')).toBe('bet:abc-1');
    expect(new URL(rambleGameUrl(DAY, 'celtics vs knicks')).searchParams.get('ramble')).toBe(`game:${DAY}:celtics vs knicks`);
    expect(new URL(rambleLadderUrl('l 1')).searchParams.get('ramble')).toBe('ladder:l 1');
  });
});

describe('the way in: the ramble key, nothing else', () => {
  afterEach(() => {
    process.env = { ...env0 };
  });
  const setEnv = (over: Record<string, string | undefined>) => {
    process.env = { ...env0, NODE_ENV: 'production', APP_PASSWORD: PASSWORD, RAMBLE_KEY: KEY, ...over } as NodeJS.ProcessEnv;
  };
  const req = (path: string, headers: Record<string, string> = {}) => new NextRequest(`http://localhost${path}`, { headers });
  const cookie = async () => ({ cookie: `${SESSION_COOKIE}=${await sessionToken(PASSWORD)}` });
  const through = (r: Response) => r.headers.get('x-middleware-next') === '1';

  it('the key check refuses a short key and the app password as key', () => {
    expect(rambleKeyOk(KEY, { RAMBLE_KEY: KEY })).toBe(true);
    expect(rambleKeyOk(KEY, {})).toBe(false);
    expect(rambleKeyOk('short', { RAMBLE_KEY: 'short' })).toBe(false);
    const same = 'x'.repeat(30);
    expect(rambleKeyOk(same, { RAMBLE_KEY: same, APP_PASSWORD: same })).toBe(false);
  });

  it('the proxy: no key, a wrong key, the password as key or the password cookie → 401; the right key → through', async () => {
    setEnv({});
    const path = `/api/ramble?date=${DAY}`;
    expect((await proxy(req(path))).status).toBe(401);
    expect((await proxy(req(path, { 'x-ramble-key': `${KEY}x` }))).status).toBe(401);
    expect((await proxy(req(path, { 'x-ramble-key': PASSWORD }))).status).toBe(401);
    expect((await proxy(req(path, await cookie()))).status).toBe(401);
    expect(through(await proxy(req(path, { 'x-ramble-key': KEY })))).toBe(true);
    // no key set on the server: shut
    setEnv({ RAMBLE_KEY: undefined });
    expect((await proxy(req(path, { 'x-ramble-key': KEY }))).status).toBe(401);
  });

  it('every other path still needs the password, key or not', async () => {
    setEnv({});
    for (const path of ['/api/bets', '/api/cards?date=2026-11-20', '/api/ramble-other', '/']) {
      const r = await proxy(req(path, { 'x-ramble-key': KEY }));
      expect(through(r), path).toBe(false);
      expect([401, 307]).toContain(r.status);
      expect(through(await proxy(req(path, await cookie()))), path).toBe(true);
    }
  });

  it('the route checks the key again and answers the list', async () => {
    setEnv({});
    const url = `http://localhost/api/ramble?date=${DAY}`;
    expect((await GET(new Request(url))).status).toBe(401);
    expect((await GET(new Request(url, { headers: { 'x-ramble-key': PASSWORD } }))).status).toBe(401);
    const ok = await GET(new Request(url, { headers: { 'x-ramble-key': KEY } }));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ ...(await list(DAY)), ladders: [] });
    expect((await GET(new Request('http://localhost/api/ramble?date=bad', { headers: { 'x-ramble-key': KEY } }))).status).toBe(400);
  });
});

describe('BT-263: the ladders', () => {
  const ladder = { goalRungs: null, goalAmount: 1000, taken: false };
  const rung = (rolloverId: string, day: string, betText: string, result: string, over: object = {}) => add({ rolloverId, ladder, placedDate: day, gameDate: day, betText, result, stake: 777, legs: [{ sport: 'Basketball', game: 'Heat @ Bulls', selection: betText }], ...over });

  it('the ones alive whatever their day, one waiting for a bet, and one that died that day; not one over on another day', async () => {
    await rung('alive', '2026-10-01', 'Jokic 10+ ast', 'won');
    await rung('alive', '2026-10-02', 'Celtics ML', 'pending');
    await rung('dead-today', '2026-11-19', 'Heat ML', 'won');
    await rung('dead-today', DAY, 'Nets ML', 'lost');
    await rung('older', '2026-11-19', 'Bulls ML', 'lost');
    await db.saveLadderSeed({ id: 'waits', amount: 777, money: 'real', book: '', source: null, goalRungs: null, goalAmount: null, createdAt: '2026-11-01T12:00:00.000Z' });
    process.env.RAMBLE_KEY = KEY;
    const ask = async (date: string) => (await (await GET(new Request(`http://localhost/api/ramble?date=${date}`, { headers: { 'x-ramble-key': KEY } }))).json()).ladders;
    const alive = { id: 'alive', name: 'Ladder ×2 · Jokic 10+ ast → Celtics ML', status: 'alive', rung: 2, board: 'https://gauntlet-home.vercel.app/?ladder=alive' };
    const waits = { id: 'waits', name: 'Ladder', status: 'waiting', rung: 1, board: 'https://gauntlet-home.vercel.app/?ladder=waits' };
    const got = await ask(DAY);
    expect(got).toEqual([alive, waits, { id: 'dead-today', name: 'Ladder ×2 · Heat ML → Nets ML', status: 'dead', rung: 2, board: 'https://gauntlet-home.vercel.app/?ladder=dead-today' }]);
    expect(JSON.stringify(got)).not.toMatch(/777|R\$|money|amount|stake/);
    expect((await ask('2026-11-19')).map((l: { id: string }) => l.id)).toEqual(['alive', 'waits', 'older']);
  });

  it('a ladder whose rung won waits for the next one: that is its rung', async () => {
    await rung('won-one', '2026-10-05', 'Suns ML', 'won');
    expect(rambleLadders(DAY, await db.readLadders()).find((l) => l.id === 'won-one')).toMatchObject({ status: 'alive', rung: 2, name: 'Ladder ×1 · Suns ML' });
  });
});
