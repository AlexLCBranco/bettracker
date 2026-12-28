'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { addDays } from '@/lib/dates';
import { FOOTBALL_SNAPSHOT, isSnapshot, PICKS_KEY, readPicks, slateMatches, type FootballSnapshot, type SlateMatch } from '@/lib/mySlate';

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

/** Asked for once per page load, and only when something is starred; a failure is asked again the next time. */
let asked: Promise<FootballSnapshot | null> | null = null;
const load = () =>
  (asked ??= fetch(FOOTBALL_SNAPSHOT)
    .then((r) => (r.ok ? r.json() : null))
    .then((s: unknown) => (isSnapshot(s) ? s : null))
    .catch(() => null)
    .then((s) => {
      if (!s) asked = null;
      return s;
    }));

/** What is starred, and the snapshot it is in: asked for only while `wanted`. */
function useStarred(wanted: boolean) {
  const text = useSyncExternalStore(watch, picksText, () => null);
  const picks = useMemo(() => readPicks(text), [text]);
  const [snapshot, setSnapshot] = useState<FootballSnapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const any = wanted && picks.length > 0;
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

/** BT-191: the matches of footykit's My Slate on this day; `failed`: some are starred but footykit did not answer. */
export function useMySlate(date: string): { matches: SlateMatch[]; failed: boolean } {
  const { picks, snapshot, failed } = useStarred(true);
  const matches = useMemo(() => slateMatches(snapshot, picks, date), [snapshot, picks, date]);
  return { matches, failed };
}

/** BT-277: the same for a day and the ones next to it, nearest first; null: nothing is asked for. */
export function useSlateAround(date: string | null): SlateMatch[] {
  const { picks, snapshot } = useStarred(date != null);
  return useMemo(() => (date ? [0, -1, 1].flatMap((n) => slateMatches(snapshot, picks, addDays(date, n))) : []), [snapshot, picks, date]);
}
