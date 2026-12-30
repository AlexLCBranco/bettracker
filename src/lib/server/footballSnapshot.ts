import 'server-only';
import { readFile } from 'node:fs/promises';
import { GAUNTLET_URL } from '../dayLinks';
import { matchFinder, type FindMatch } from '../footballMatch';
import { FOOTBALL_SNAPSHOT, isSnapshot } from '../mySlate';

// BT-279: footykit's matches, for the football legs of a ladder's card on the whiteboard (the app's own pages read them in
// the browser). Asked for only when a ladder has a football leg, and kept for six hours: a match's id and day hardly ever
// change. A failed fetch serves the last good copy, or finds nothing (no board link), and is tried again a little later.
// FOOTBALL_SNAPSHOT_FILE: a saved copy read instead (the e2e run makes no live request).

const KEEP_MS = 6 * 60 * 60 * 1000;
const RETRY_MS = 10 * 60 * 1000;
const TIMEOUT_MS = 8000;

let cached: { until: number; find: FindMatch } | null = null;
let loading: Promise<FindMatch> | null = null;

async function load(): Promise<FindMatch> {
  const file = process.env.FOOTBALL_SNAPSHOT_FILE;
  let data: unknown;
  if (file) data = JSON.parse(await readFile(file, 'utf8'));
  else {
    const res = await fetch(new URL(FOOTBALL_SNAPSHOT, GAUNTLET_URL), { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error(`footykit's snapshot: ${res.status}`);
    data = await res.json();
  }
  if (!isSnapshot(data)) throw new Error("footykit's snapshot does not read");
  return matchFinder(data);
}

export async function footballFinder(now = Date.now()): Promise<FindMatch> {
  if (cached && now < cached.until) return cached.find;
  loading ??= load()
    .then((find) => {
      cached = { until: Date.now() + KEEP_MS, find };
      return find;
    })
    .catch(() => {
      cached = { until: Date.now() + RETRY_MS, find: cached?.find ?? matchFinder(null) };
      return cached.find;
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}
