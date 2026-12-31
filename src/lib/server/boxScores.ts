import 'server-only';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { teamIndex, teamOf, type NbaSchedule } from '../boxScore';
import { BOX_VERSION, slimBox, type BoxScore, type BoxScores } from '../playerBox';
import { db } from './db';
import { nbaSchedule } from './nbaSchedule';

// BT-247: the box scores of finished NBA games, from ESPN's public data (no key; the source gauntlet's cards read). ESPN has its
// own game ids: the game is found by its day and teams on the day's scoreboard. A finished game never changes, so each one is
// asked for once and kept in the database. One that cannot be read is left out of the answer, and tried again later.
// BOX_SCORES_DIR: saved ESPN answers read instead, "<NBA game id>.json" (the e2e run makes no live request).

const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
const TIMEOUT_MS = 8000;
const RETRY_MS = 10 * 60 * 1000;
const AT_ONCE = 4;

const failed = new Map<string, number>();

async function get(url: string): Promise<unknown> {
  const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`ESPN: ${res.status}`);
  return res.json();
}

type Board = { events?: { id?: string; competitions?: { competitors?: { homeAway?: string; team?: { abbreviation?: string } }[] }[] }[] };

async function kept(ids: string[]): Promise<BoxScores> {
  const { rows } = await (await db()).execute({ sql: `SELECT id, data FROM box_scores WHERE id IN (${ids.map(() => '?').join(', ')})`, args: ids });
  const all = rows.map((r) => [String(r.id), JSON.parse(String(r.data)) as BoxScore] as const);
  // BT-256: one kept before its teams' numbers were is asked for once more
  return Object.fromEntries(all.filter(([, box]) => box.v === BOX_VERSION));
}

const nowAt = new Map<string, { at: number; box: Promise<BoxScore | null> }>();
const NOW_MS = 20_000;

/** BT-342: the box scores of these games as they stand this moment, for the ones being played; never kept. In the e2e run: "<id>.live.json". */
export async function boxNow(ids: string[]): Promise<BoxScores> {
  const dir = process.env.BOX_SCORES_DIR;
  const { games, teams } = dir ? { games: [], teams: [] } : await nbaSchedule();
  const index = teamIndex(teams);
  const read = await Promise.all(
    ids.map((id) => {
      const was = nowAt.get(id);
      if (!dir && was && Date.now() - was.at < NOW_MS) return was.box;
      const box = (async () => {
        if (dir) return slimBox(JSON.parse(await readFile(join(dir, `${id}.live.json`), 'utf8')), true);
        const event = await eventOf(id, games, index, (date) => get(`${ESPN}/scoreboard?dates=${date.replaceAll('-', '')}`) as Promise<Board>);
        return event ? slimBox(await get(`${ESPN}/summary?event=${encodeURIComponent(event)}`), true) : null;
      })().catch(() => null);
      nowAt.set(id, { at: Date.now(), box });
      return box;
    }),
  );
  return Object.fromEntries(ids.flatMap((id, i) => (read[i] ? [[id, read[i]]] : [])));
}

/** ESPN's own id of a game. */
async function eventOf(id: string, games: NbaSchedule['games'], index: Map<string, string>, boardOf: (date: string) => Promise<Board>): Promise<string | undefined> {
  const g = games.find((x) => x[0] === id);
  if (!g) throw new Error('not in the schedule');
  const [, date, away, home] = g;
  return ((await boardOf(date)).events ?? []).find((e) => {
    const side = (at: string) => teamOf(index, e.competitions?.[0]?.competitors?.find((c) => c.homeAway === at)?.team?.abbreviation ?? '');
    return side('away') === away && side('home') === home;
  })?.id;
}

/** BT-343: one kept is good for this long when it is asked for `again`. */
const AGAIN_MS = 3 * 60 * 60 * 1000;

/** The box scores of these NBA games that can be read now. `again` (BT-343): the ones kept are read from ESPN once more, since a number can be corrected after the game; the one kept stands when that fails. */
export async function boxScores(ids: string[], again = false): Promise<BoxScores> {
  if (!ids.length) return {};
  const dir = process.env.BOX_SCORES_DIR;
  if (dir) {
    const read = await Promise.all(ids.map((id) => readFile(join(dir, `${id}.json`), 'utf8').then((t) => slimBox(JSON.parse(t)), () => null)));
    return Object.fromEntries(ids.flatMap((id, i) => (read[i] ? [[id, read[i]]] : [])));
  }
  const out = await kept(ids);
  const missing = ids.filter((id) => (!out[id] || (again && Date.now() - (out[id].read ?? 0) > AGAIN_MS)) && Date.now() - (failed.get(id) ?? 0) > RETRY_MS);
  if (!missing.length) return out;

  const { games, teams } = await nbaSchedule();
  const index = teamIndex(teams);
  const boards = new Map<string, Promise<Board>>();
  const load = async (id: string) => {
    const event = await eventOf(id, games, index, (date) => {
      if (!boards.has(date)) boards.set(date, get(`${ESPN}/scoreboard?dates=${date.replaceAll('-', '')}`) as Promise<Board>);
      return boards.get(date)!;
    });
    const box = event ? slimBox(await get(`${ESPN}/summary?event=${encodeURIComponent(event)}`)) : null;
    if (!box) throw new Error('no box score yet');
    box.read = Date.now();
    out[id] = box;
    await (await db()).execute({ sql: 'INSERT INTO box_scores (id, data) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data', args: [id, JSON.stringify(box)] });
  };
  for (let i = 0; i < missing.length; i += AT_ONCE)
    await Promise.all(
      missing.slice(i, i + AT_ONCE).map((id) =>
        load(id).catch((e: Error) => {
          failed.set(id, Date.now());
          console.warn(`box score ${id}: ${e.message}`);
        }),
      ),
    );
  return out;
}
