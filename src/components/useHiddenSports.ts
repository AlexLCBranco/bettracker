'use client';

// BT-191: the sports hidden in the "Tonight" list, remembered in this browser; a click is a step of ← → (BT-163).

import { useMemo, useSyncExternalStore } from 'react';
import { views } from '@/lib/viewHistory';
import type { RailSport } from '@/lib/dayRail';

const KEY = 'bettracker:rail-hidden';
const listeners = new Set<() => void>();
const read = () => localStorage.getItem(KEY) ?? '';

views.share('rail-hidden', {
  read,
  write: (v) => {
    localStorage.setItem(KEY, v as string);
    listeners.forEach((l) => l());
  },
});

export function useHiddenSports(): [RailSport[], (sport: RailSport) => void] {
  const text = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => '',
  );
  const hidden = useMemo(() => text.split(',').filter(Boolean) as RailSport[], [text]);
  return [hidden, (s) => views.setShared('rail-hidden', (hidden.includes(s) ? hidden.filter((x) => x !== s) : [...hidden, s]).join(), 'step')];
}
