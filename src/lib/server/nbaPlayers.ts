import 'server-only';
import { readFile } from 'node:fs/promises';
import type { NbaPlayer } from '../boxScore';
import { joinPlayers } from '../databallr';
import { playersFile } from './playersFile';

// BT-373: the NBA's own id of each player, which databallr's addresses go by. The list is Hoop Rotations' (rotationkit's repo, `main`:
// data/<season>/quarters.json, `names`, updated every day: who has played this season), read from GitHub, so it costs no Vercel request;
// the teams are in playersFile. Kept in memory for a day; a failed fetch serves the last good copy, or nobody (the links open the
// tool, not the player), and is tried again a little later.
// NBA_PLAYERS_FILE: a saved copy read instead (the e2e run makes no live request).

const DATA_URL = 'https://raw.githubusercontent.com/AlexLCBranco/rotationkit/main/data';
const KEEP_MS = 24 * 60 * 60 * 1000;
const RETRY_MS = 10 * 60 * 1000;
/** Short: the schedule is answered with it. */
const TIMEOUT_MS = 4000;

type Ids = Record<string, string[]>;
let cached: { until: number; data: Ids } | null = null;
let loading: Promise<Ids> | null = null;

const read = async (path: string, signal: AbortSignal): Promise<unknown> => {
  const res = await fetch(`${DATA_URL}/${path}`, { cache: 'no-store', signal });
  if (!res.ok) throw new Error(`player ids: ${res.status}`);
  return res.json();
};

async function load(): Promise<Ids> {
  const file = process.env.NBA_PLAYERS_FILE;
  let data: unknown;
  if (file) data = JSON.parse(await readFile(file, 'utf8'));
  else {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    const season = ((await read('seasons.json', signal)) as { season?: string }[]).at(-1)?.season;
    if (!season || !/^\d{4}-\d{2}$/.test(season)) throw new Error('player ids: no season');
    data = await read(`${season}/quarters.json`, signal);
  }
  const names = (data as { names?: unknown } | null)?.names;
  const ids = names && typeof names === 'object' ? Object.entries(names).filter((e): e is [string, string[]] => /^\d+$/.test(e[0]) && Array.isArray(e[1]) && typeof e[1][0] === 'string') : [];
  if (!ids.length) throw new Error('player ids: does not read');
  return Object.fromEntries(ids);
}

async function playerIds(now = Date.now()): Promise<Ids> {
  if (cached && now < cached.until) return cached.data;
  loading ??= load()
    .then((data) => {
      cached = { until: Date.now() + KEEP_MS, data };
      return data;
    })
    .catch((e: Error) => {
      console.warn(e.message);
      cached = { until: Date.now() + RETRY_MS, data: cached?.data ?? {} };
      return cached.data;
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}

/** Every player known, [] when the ids could not be read. */
export async function nbaPlayers(): Promise<NbaPlayer[]> {
  const [ids, file] = await Promise.all([playerIds(), playersFile()]);
  return Object.keys(ids).length ? joinPlayers(ids, file?.players ?? []) : [];
}
