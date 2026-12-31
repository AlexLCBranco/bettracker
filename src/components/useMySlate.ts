'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { addDays } from '@/lib/dates';
import { matchFinder, type FindMatch } from '@/lib/footballMatch';
import { FOOTBALL_SNAPSHOT, isSnapshot, PICKS_KEY, readPicks, slateMatches, type FootballSnapshot, type SlateMatch } from '@/lib/mySlate';
import { isFootball } from '@/lib/tidy';
import type { Bet } from '@/lib/types';

// a star clicked in another tab
const watch = (cb: () => void) => {
  window.addEventListener('storage', cb);
  return () => window.removeEventListener('storage', cb);
};
const picksText = () => {
  try {
    return localStorage.getItem(PICKS_KEY);
  } catch {
    return null;
  }
};

/** BT-279: finds a football bet's match, once the snapshot is here. */
let finder: FindMatch | null = null;
const waiting = new Set<() => void>();

/** Asked for once per page load, and only when something is starred or a football bet is shown (BT-279); a failure is asked again the next time. */
let asked: Promise<FootballSnapshot | null> | null = null;
const load = () =>
  (asked ??= fetch(FOOTBALL_SNAPSHOT)
    .then((r) => (r.ok ? r.json() : null))
    .then((s: unknown) => (isSnapshot(s) ? s : null))
    .catch(() => null)
    .then((s) => {
      if (!s) asked = null;
      else if (!finder) {
        finder = matchFinder(s);
        waiting.forEach((cb) => cb());
      }
      return s;
    }));

/** What is starred, and the snapshot it is in: asked for only while `wanted`, and with something starred unless `anyway`. */
function useStarred(wanted: boolean, anyway = false) {
  const text = useSyncExternalStore(watch, picksText, () => null);
  const picks = useMemo(() => readPicks(text), [text]);
  const [snapshot, setSnapshot] = useState<FootballSnapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const any = wanted && (anyway || picks.length > 0);
  useEffect(() => {
    if (!any) return;
    let live = true;
    void load().then((s) => {
      if (!live) return;
      setSnapshot(s);
      setFailed(!s);
    });
    return () => {
      live = false;
    };
  }, [any]);
  return { picks, snapshot, failed: any && failed };
}

/** BT-191: the matches of footykit's My Slate on this day; `failed`: some are starred but footykit did not answer. `football`: the day has a football bet, so the snapshot is wanted with nothing starred too (BT-345). */
export function useMySlate(date: string, football: boolean): { matches: SlateMatch[]; failed: boolean; snapshot: FootballSnapshot | null } {
  const { picks, snapshot, failed } = useStarred(true, football);
  const matches = useMemo(() => slateMatches(snapshot, picks, date), [snapshot, picks, date]);
  return { matches, failed: failed && picks.length > 0, snapshot };
}

/** BT-277: the same for a day and the ones next to it, nearest first; null: nothing is asked for. */
export function useSlateAround(date: string | null): SlateMatch[] {
  const { picks, snapshot } = useStarred(date != null);
  return useMemo(() => (date ? [0, -1, 1].flatMap((n) => slateMatches(snapshot, picks, addDays(date, n))) : []), [snapshot, picks, date]);
}

/** BT-328: every match of a day and the ones next to it, starred or not, for a bet window's League box; null: nothing is asked for. */
export function useMatchesAround(date: string | null): SlateMatch[] {
  const { snapshot } = useStarred(date != null, true);
  return useMemo(() => (date ? [0, -1, 1].flatMap((n) => slateMatches(snapshot, 'all', addDays(date, n))) : []), [snapshot, date]);
}

const whenFound = (cb: () => void) => {
  waiting.add(cb);
  return () => waiting.delete(cb);
};
/** Every row with a football bet wants it: after a failure they do not ask again, one request a page load. */
let wantedOnce = false;

/** BT-279: what finds the match of these bets' football legs; undefined while it is not known, or none of them is football. */
export function useFindMatch(bets: Pick<Bet, 'legs'>[]): FindMatch | undefined {
  const wanted = bets.some((b) => b.legs.some((l) => isFootball(l.sport)));
  const find = useSyncExternalStore(whenFound, () => (wanted ? finder : null), () => null);
  useEffect(() => {
    if (!wanted || wantedOnce) return;
    wantedOnce = true;
    void load();
  }, [wanted]);
  return find ?? undefined;
}
