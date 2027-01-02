// BT-372: the watched games as the whiteboard's Slate reads and changes them.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { NO_SCHEDULE, type NbaSchedule } from '@/lib/boxScore';
import { watchKey } from '@/lib/watched';
import { watchedDay } from '@/lib/watchedDay';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-watched-day-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'x.db').replace(/\\/g, '/')}`;
process.env.NBA_SCHEDULE_FILE = 'tests/fixtures/nba-schedule.json';

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const DAY = '2027-01-01';
const schedule: NbaSchedule = {
  teams: [],
  games: [
    ['1', DAY, 'BOS', 'UTA', `2027-01-02T02:30:00Z`],
    ['2', DAY, 'WAS', 'SAS', `2027-01-01T22:00:00Z`],
    // 01:30 in Brazil, and still the night of the 1st in the app
    ['3', DAY, 'DEN', 'LAL', `2027-01-02T04:30:00Z`],
    ['4', '2027-01-02', 'BOS', 'UTA', ''],
  ],
};

describe('a day for the Slate', () => {
  it('says watched, not watched or not said of every game, under the key the app marks it by', () => {
    const marks = { [watchKey('Celtics @ Jazz', 'NBA', DAY)]: true, [watchKey('spurs vs wizards', 'Basketball', DAY)]: false, [watchKey('Celtics @ Jazz', 'NBA', '2027-01-02')]: false };
    const day = watchedDay(DAY, schedule, marks);
    expect(day).toMatchObject({ api: 1, date: DAY, nbaSchedule: 'ok' });
    expect(day.games).toEqual([
      { id: '1', key: `${DAY}|BOS vs UTA`, away: 'BOS', home: 'UTA', watched: true },
      { id: '2', key: `${DAY}|SAS vs WAS`, away: 'WAS', home: 'SAS', watched: false },
      { id: '3', key: `${DAY}|DEN vs LAL`, away: 'DEN', home: 'LAL', watched: null },
    ]);
  });
  it('without the schedule, and for other sports, gives the marks by their keys', () => {
    const marks = { [`${DAY}|BOS vs UTA`]: true, [`${DAY}|arsenal vs chelsea`]: false };
    expect(watchedDay(DAY, NO_SCHEDULE, marks)).toMatchObject({ nbaSchedule: 'missing', games: [{ id: '', key: `${DAY}|BOS vs UTA`, watched: true }, { id: '', key: `${DAY}|arsenal vs chelsea`, watched: false }] });
    expect(watchedDay(DAY, schedule, marks).games.map((g) => [g.id, g.watched])).toEqual([['1', true], ['2', null], ['3', null], ['', false]]);
  });
});

it('a change sent from outside is stored, and the newest wins', async () => {
  const { GET, PUT } = await import('@/app/api/watched/route');
  const units = await import('@/app/api/units/route');
  const day = async () => (await (await GET(new Request('http://x/api/watched?date=2026-10-22'))).json()) as ReturnType<typeof watchedDay>;
  const put = (body: unknown) => PUT(new Request('http://x/api/watched', { method: 'PUT', body: JSON.stringify(body) }));
  const first = (await day()).games[0]!;
  expect(first).toMatchObject({ id: '0022600006', watched: null });
  await put({ [first.key]: true });
  expect((await day()).games[0]!.watched).toBe(true);
  expect(((await (await units.GET()).json()) as { watched: unknown }).watched).toEqual({ [first.key]: true });
  await put({ [first.key]: false });
  expect((await day()).games[0]!.watched).toBe(false);
  await put({ [first.key]: null });
  expect((await day()).games[0]!.watched).toBeNull();
  expect((await GET(new Request('http://x/api/watched?date=today'))).status).toBe(400);
});

it('BT-377: several days in one answer, each as ?date= gives it; more than 20 is refused', async () => {
  const { GET, PUT } = await import('@/app/api/watched/route');
  const get = async (q: string) => {
    const r = await GET(new Request(`http://x/api/watched?${q}`));
    return { status: r.status, body: await r.json() };
  };
  const one = (await get('date=2026-10-22')).body as ReturnType<typeof watchedDay>;
  await PUT(new Request('http://x/api/watched', { method: 'PUT', body: JSON.stringify({ [one.games[0]!.key]: true }) }));
  const { status, body } = await get('dates=2026-10-30,2026-10-22,2026-10-30');
  expect(status).toBe(200);
  expect(body).toEqual({ api: 1, days: [(await get('date=2026-10-30')).body, (await get('date=2026-10-22')).body] });
  const days = body.days as ReturnType<typeof watchedDay>[];
  expect(days[0]!.games.map((g) => [g.home, g.watched])).toEqual([['WAS', null]]);
  expect(days[1]!.games.map((g) => [g.home, g.watched])).toEqual([['PHI', true], ['OKC', null]]);
  const many = (n: number) => `dates=${Array.from({ length: n }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`).join()}`;
  expect((await get(many(20))).body.days).toHaveLength(20);
  expect(await get(many(21))).toEqual({ status: 400, body: { error: 'Ask for 20 days at most: this asks for 21' } });
  for (const bad of ['dates=', 'dates=2026-10-22,today']) expect((await get(bad)).status).toBe(400);
});
