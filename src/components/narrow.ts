'use client';

// BT-351: smaller windows (docs/NARROW.md). The styles are the variants `small:`, `half:` and `slim:` (globals.css) and
// src/app/narrow.css; this is for the few places that must say something else there, not only look different.

import { useSyncExternalStore } from 'react';

/** Half of the small monitor: the same width as `slim:` in globals.css. */
const SLIM = '(width < 760px)';

const watch = (cb: () => void) => {
  const m = window.matchMedia(SLIM);
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
};

export const useSlim = () =>
  useSyncExternalStore(
    watch,
    () => window.matchMedia(SLIM).matches,
    () => false,
  );

/** The bottom of the top bar, one line high or two: what pops up on a page never goes over it. */
export const barBottom = () => document.querySelector('header')?.offsetHeight ?? 57;
