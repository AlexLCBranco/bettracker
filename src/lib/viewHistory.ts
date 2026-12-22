// BT-163: the pages walked by the top bar's ← → and by the browser's own back and forward. Every click that changes what
// is shown is one entry in the browser's history. What is not in the address (filters, an opened day or bet, the
// selected row) is kept here, per entry, so going back shows exactly that view. Only views: never a bet, never an undo.
//
// `step` = a new entry; `quiet` = the entry stays and remembers it; `typing:<box>` = one entry for a text typed in one go.

import { BASE_PATH, stripBase, withBase } from './base';

export type How = 'step' | 'quiet' | `typing:${string}`;

/** Letters typed in the same box within this long of each other are one step. */
export const TYPING_MS = 2000;

/** The browser, as this file needs it (tests/viewHistory.test.ts has a small one). */
export interface HistoryEnv {
  /** This site's entries of the tab, oldest first. `key` stays the same when an entry is replaced. */
  entries(): { key: string; url: string }[];
  index(): number;
  /** The address now. */
  url(): string;
  push(href?: string): void;
  replace(href: string): void;
  travel(key: string): void;
  load(): string | null;
  save(text: string): void;
  /** How this document was opened: only 'back_forward' keeps the entry's view (a reload starts it clean, as before). */
  opened(): string;
  /** Runs when the event being handled is over. */
  after(fn: () => void): void;
  /** Runs right after the code now running: the router writes the history while React is committing. */
  soon(fn: () => void): void;
  now(): number;
}

type View = Readonly<Record<string, unknown>>;
interface Entry {
  path: string;
  view: View;
  /** The remembered switches that apply to every page (period, money), as they were on this entry. */
  shared: Record<string, unknown>;
}
interface Shared {
  read(): unknown;
  write(v: unknown): void;
}

const pathOf = (url: string) => stripBase(new URL(url, 'http://x').pathname.replace(/(.)\/$/, '$1'));

/** A page of the app itself: gauntlet shares the origin, and the login and API pages are not places to go back to. */
export function inApp(url: string): boolean {
  const { pathname } = new URL(url, 'http://x');
  if (pathname !== BASE_PATH && !pathname.startsWith(`${BASE_PATH}/`)) return false;
  return !/^\/(login|api)(\/|$)/.test(stripBase(pathname));
}

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

export function createViewHistory(env: HistoryEnv) {
  const entries = new Map<string, Entry>();
  /** What each page on screen shows. A page being left keeps its last view until it is gone. */
  const shown = new Map<string, View>();
  const mounted = new Map<string, number>();
  const listeners = new Set<() => void>();
  const shared = new Map<string, Shared>();
  let at: string | null = null;
  let started = false;
  /** A step was made in this event: whatever else the same click changes belongs to it. */
  let stepping = false;
  let typed: { key: string; box: string; at: number } | null = null;

  const emit = () => [...listeners].forEach((l) => l());
  const current = () => env.entries()[env.index()] ?? { key: '-', url: env.url() };
  const readShared = () => Object.fromEntries([...shared].map(([k, s]) => [k, s.read()]));
  const save = () => env.save(JSON.stringify([...entries]));

  /** Catches up with the browser: a new entry, or one gone back or forward to. */
  function sync() {
    const e = current();
    const path = pathOf(e.url);
    const known = entries.get(e.key);
    if (known?.path === path) {
      if (e.key === at) return;
      for (const [k, v] of Object.entries(known.shared)) {
        const s = shared.get(k);
        if (s && !same(s.read(), v)) s.write(v);
      }
    } else {
      // a new entry of the same page goes on from the one before it; another page starts clean
      const from = at === null || known ? undefined : entries.get(at);
      entries.set(e.key, { path, view: from?.path === path ? from.view : {}, shared: readShared() });
    }
    at = e.key;
    const alive = new Set([e.key, ...env.entries().map((x) => x.key)]);
    for (const k of [...entries.keys()]) if (!alive.has(k)) entries.delete(k);
    shown.set(path, entries.get(e.key)!.view);
    save();
  }

  function start() {
    if (started) return;
    started = true;
    try {
      for (const [k, e] of JSON.parse(env.load() ?? '[]') as [string, Entry][]) entries.set(k, e);
    } catch {
      entries.clear();
    }
    if (env.opened() !== 'back_forward') entries.delete(current().key);
    sync();
  }

  function step() {
    if (stepping) return;
    env.push();
    stepped();
  }
  function stepped() {
    sync();
    stepping = true;
    env.after(() => (stepping = false));
  }
  function make(how: How) {
    if (how === 'step') return step();
    if (how === 'quiet') return;
    const box = how.slice('typing:'.length);
    if (!(typed && typed.key === current().key && typed.box === box && env.now() - typed.at < TYPING_MS)) step();
    typed = { key: current().key, box, at: env.now() };
  }

  return {
    /** The browser's history moved (its own event). */
    moved() {
      if (!started) return;
      sync();
      env.soon(emit);
    },
    subscribe(path: string | null, cb: () => void) {
      start();
      listeners.add(cb);
      if (path !== null) {
        mounted.set(path, (mounted.get(path) ?? 0) + 1);
        if (!shown.has(path) && pathOf(current().url) === path) shown.set(path, entries.get(current().key)?.view ?? {});
      }
      env.soon(cb);
      return () => {
        listeners.delete(cb);
        if (path === null) return;
        const n = mounted.get(path)! - 1;
        if (n > 0) mounted.set(path, n);
        else {
          mounted.delete(path);
          shown.delete(path);
        }
      };
    },
    read: (path: string, name: string): unknown => shown.get(path)?.[name],
    /** Changes one thing of the page's view. A page no longer on screen changes nothing. */
    set<T>(path: string, name: string, initial: T, next: T | ((was: T) => T), how: How) {
      start();
      sync();
      if (pathOf(current().url) !== path) return;
      const has = entries.get(current().key)!.view[name];
      const was = has === undefined ? initial : (has as T);
      const value = typeof next === 'function' ? (next as (was: T) => T)(was) : next;
      if (how !== 'quiet' && same(was, value)) return;
      if (how === 'quiet' && has !== undefined && same(has, value)) return;
      make(how);
      const e = entries.get(current().key)!;
      e.view = { ...e.view, [name]: value };
      shown.set(path, e.view);
      save();
      emit();
    },
    /** Another address of the page on screen ("/?tab=open"): one step, with no request to the server. */
    go(href: string) {
      start();
      sync();
      const to = new URL(withBase(href), env.url());
      if (to.href === new URL(env.url()).href) return;
      if (stepping) env.replace(withBase(href));
      else env.push(withBase(href));
      stepped();
      emit();
    },
    /** A remembered switch that every page reads (period, money). */
    share: (name: string, s: Shared) => void shared.set(name, s),
    setShared(name: string, value: unknown, how: How) {
      const s = shared.get(name)!;
      if (same(s.read(), value)) return;
      start();
      sync();
      make(how);
      s.write(value);
      // quiet: the next page is opened with it, this one keeps its own
      if (how === 'quiet') return;
      entries.get(current().key)!.shared = readShared();
      save();
    },
    can(dir: -1 | 1): boolean {
      const to = env.entries()[env.index() + dir];
      return env.index() >= 0 && !!to && inApp(to.url);
    },
    travel(dir: -1 | 1) {
      const to = env.entries()[env.index() + dir];
      if (env.index() >= 0 && to && inApp(to.url)) env.travel(to.key);
    },
  };
}

const STORE = 'bettracker:views';

/** The part of the Navigation API used here (TypeScript's DOM types have no `window.navigation` yet). Without it the arrows stay grey. */
interface Navigation extends EventTarget {
  entries(): { key: string; url: string | null }[];
  readonly currentEntry: { index: number } | null;
  traverseTo(key: string): { committed?: Promise<unknown>; finished?: Promise<unknown> };
}
const nav = () => (window as unknown as { navigation?: Navigation }).navigation;

const browser: HistoryEnv = {
  entries: () => (nav()?.entries() ?? []).map((e) => ({ key: e.key, url: e.url ?? '' })),
  index: () => nav()?.currentEntry?.index ?? -1,
  url: () => window.location.href,
  push: (href) => window.history.pushState(null, '', href),
  replace: (href) => window.history.replaceState(null, '', href),
  // by key, not history.back(): two quick clicks can not run past the first page of the app
  travel(key) {
    const r = nav()?.traverseTo(key);
    r?.committed?.catch(() => undefined);
    r?.finished?.catch(() => undefined);
  },
  load: () => {
    try {
      return sessionStorage.getItem(STORE);
    } catch {
      return null;
    }
  },
  save: (text) => {
    try {
      sessionStorage.setItem(STORE, text);
    } catch {
      // full or blocked: back and forward still work until a reload
    }
  },
  opened: () => (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type ?? 'navigate',
  after: (fn) => void setTimeout(fn, 0),
  soon: (fn) => queueMicrotask(fn),
  now: () => Date.now(),
};

/** The tab's own. */
export const views = createViewHistory(browser);

if (typeof window !== 'undefined') {
  nav()?.addEventListener('currententrychange', () => views.moved());
  window.addEventListener('pageshow', () => views.moved());
}
