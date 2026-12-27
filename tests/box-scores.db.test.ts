// BT-247: the server's way to a box score: found on ESPN by its day and teams, asked for once, kept; a failure is left out.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it, vi } from 'vitest';
import type { BoxScores } from '@/lib/playerBox';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-box-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'x.db').replace(/\\/g, '/')}`;

afterAll(() => {
  vi.unstubAllGlobals();
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const team = (teamId: number, teamTricode: string, score: number) => ({ teamId, teamTricode, score });
const feed = {
  leagueSchedule: {
    gameDates: [
      {
        games: [
          { gameId: '0022600010', gameDateEst: '2026-12-25T00:00:00Z', gameStatus: 3, awayTeam: team(1, 'SAS', 93), homeTeam: team(2, 'NYK', 91) },
          { gameId: '0022600011', gameDateEst: '2026-12-25T00:00:00Z', gameStatus: 3, awayTeam: team(3, 'MIA', 85), homeTeam: team(4, 'BOS', 131) },
        ],
      },
    ],
  },
};
const event = (id: string, away: string, home: string) => ({ id, competitions: [{ competitors: [{ homeAway: 'home', team: { abbreviation: home } }, { homeAway: 'away', team: { abbreviation: away } }] }] });

it('asks ESPN once per game and keeps it', async () => {
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url);
    if (url.includes('schedule.json')) return Response.json(feed);
    // ESPN's own short names
    if (url.includes('/scoreboard?dates=20261225')) return Response.json({ events: [event('9', 'MIA', 'BOS'), event('8', 'SA', 'NY')] });
    if (url.includes('/summary?event=8')) return new Response(readFileSync('tests/fixtures/box-scores/0022600010.json'));
    return new Response('', { status: 503 });
  });
  const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const { GET } = await import('@/app/api/box-scores/route');
  const ask = async (ids: string) => {
    const r = await GET(new Request(`http://x/api/box-scores?ids=${ids}`));
    return { status: r.status, cache: r.headers.get('Cache-Control'), body: (await r.json()) as BoxScores };
  };

  // one of the two is down: the other is there, and the browser keeps nothing
  const first = await ask('0022600010,0022600011');
  expect(Object.keys(first.body)).toEqual(['0022600010']);
  expect(first.cache).toBe('no-store');
  expect(first.body['0022600010']!.players.find((p) => p.name === 'Jalen Brunson')!.game).toEqual([32, 7, 5, 0, 0, 3, 1]);
  expect(asked.filter((u) => u.includes('scoreboard'))).toHaveLength(1);
  expect(quiet).toHaveBeenCalledTimes(1);

  // from the database now, and the one that failed is not tried at once
  const before = asked.length;
  const again = await ask('0022600010');
  expect(again.body).toEqual(first.body);
  expect(again.cache).toContain('max-age=2592000');
  await ask('0022600011');
  expect(asked).toHaveLength(before);

  expect((await ask('')).status).toBe(400);
  expect((await ask('../secret')).status).toBe(400);
});
