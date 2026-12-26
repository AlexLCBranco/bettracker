import 'server-only';
import { readFile } from 'node:fs/promises';
import { NO_SCHEDULE, slimSchedule, type NbaSchedule } from '../boxScore';

// BT-74: the NBA schedule, fetched here (never by the browser) and kept in memory for an hour (BT-246: last night's scores come with the day's snapshot). A failed fetch serves
// the last good copy, or an empty schedule (no marks, nothing broken), and is tried again a little later.
// The source is calendarkit's daily snapshot of the NBA's feed (its repo's `main`, which the private site is built from,
// never the public site's `public-release` branch: BT-243; public/data/schedule.json, the feed's
// own JSON): cdn.nba.com/static/json/staticData/scheduleLeagueV2.json itself answers 403 to a server that does not
// pose as a browser (checked 2026-12-07), and the snapshot costs no Vercel request.
// NBA_SCHEDULE_FILE: a saved copy of the feed read instead (the e2e run makes no live request).

export const SCHEDULE_URL = 'https://raw.githubusercontent.com/AlexLCBranco/calendarkit/main/public/data/schedule.json';
const KEEP_MS = 60 * 60 * 1000;
const RETRY_MS = 10 * 60 * 1000;
const TIMEOUT_MS = 8000;

let cached: { at: number; ttl: number; data: NbaSchedule } | null = null;
let loading: Promise<NbaSchedule> | null = null;

async function load(): Promise<NbaSchedule> {
  const file = process.env.NBA_SCHEDULE_FILE;
  if (file) return slimSchedule(JSON.parse(await readFile(file, 'utf8')));
  const res = await fetch(SCHEDULE_URL, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`NBA schedule feed: ${res.status}`);
  const data = slimSchedule(await res.json());
  if (!data.games.length) throw new Error('NBA schedule feed: no games');
  return data;
}

export async function nbaSchedule(now = Date.now()): Promise<NbaSchedule> {
  if (cached && now - cached.at < cached.ttl) return cached.data;
  loading ??= load()
    .then((data) => {
      cached = { at: Date.now(), ttl: KEEP_MS, data };
      return data;
    })
    .catch(() => {
      cached = { at: Date.now(), ttl: RETRY_MS, data: cached?.data ?? NO_SCHEDULE };
      return cached.data;
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}
