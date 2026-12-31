import 'server-only';
import { readFile } from 'node:fs/promises';
import { isPlayersFile, type PlayersFile } from '../playerBio';

// BT-318: who the NBA's players are: StatMuse Builder's own file (its SM-42), from its repo's `main` on GitHub, so it costs no
// Vercel request. Asked for only when a player's page is opened, or a pick names no game and his bets do not say his team (BT-361), and kept in memory for a day. A failed fetch serves the last good
// copy, or nothing (the page shows no face), and is tried again a little later.
// PLAYERS_FILE: a saved copy read instead (the e2e run makes no live request).

const PLAYERS_URL = 'https://raw.githubusercontent.com/AlexLCBranco/statmuse-builder/main/data/players.json';
const KEEP_MS = 24 * 60 * 60 * 1000;
const RETRY_MS = 10 * 60 * 1000;
const TIMEOUT_MS = 8000;

let cached: { until: number; data: PlayersFile | null } | null = null;
let loading: Promise<PlayersFile | null> | null = null;

async function load(): Promise<PlayersFile> {
  const file = process.env.PLAYERS_FILE;
  let data: unknown;
  if (file) data = JSON.parse(await readFile(file, 'utf8'));
  else {
    const res = await fetch(PLAYERS_URL, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error(`players file: ${res.status}`);
    data = await res.json();
  }
  if (!isPlayersFile(data)) throw new Error('players file: does not read');
  return data;
}

export async function playersFile(now = Date.now()): Promise<PlayersFile | null> {
  if (cached && now < cached.until) return cached.data;
  loading ??= load()
    .then((data) => {
      cached = { until: Date.now() + KEEP_MS, data };
      return data;
    })
    .catch((e: Error) => {
      console.warn(e.message);
      cached = { until: Date.now() + RETRY_MS, data: cached?.data ?? null };
      return cached.data;
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}
