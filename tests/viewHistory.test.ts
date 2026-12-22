import { describe, expect, it } from 'vitest';
import { createViewHistory, inApp, TYPING_MS, type HistoryEnv } from '../src/lib/viewHistory';

/** A small browser: a list of entries, and what runs after an event. */
function tab(start = '/bets', before: string[] = []) {
  let n = 0;
  const entry = (url: string) => ({ key: `k${n++}`, url: `http://x${url}` });
  let list = [...before, start].map(entry);
  let i = list.length - 1;
  let clock = 0;
  let stored: string | null = null;
  let later: (() => void)[] = [];
  let opened = 'navigate';
  let h: ReturnType<typeof createViewHistory>;
  const env: HistoryEnv = {
    entries: () => list,
    index: () => i,
    url: () => list[i]!.url,
    push(href) {
      list = [...list.slice(0, i + 1), href ? entry(href) : { ...entry(''), url: list[i]!.url }];
      i++;
      h.moved();
    },
    replace(href) {
      list = list.map((e, at) => (at === i ? { ...e, url: `http://x${href}` } : e));
      h.moved();
    },
    travel(key) {
      i = list.findIndex((e) => e.key === key);
      h.moved();
    },
    load: () => stored,
    save: (s) => void (stored = s),
    opened: () => opened,
    after: (fn) => void later.push(fn),
    soon: (fn) => fn(),
    now: () => clock,
  };
  const open = () => {
    h = createViewHistory(env);
    h.subscribe('/', () => {});
    return h;
  };
  open();
  return {
    get h() {
      return h;
    },
    env,
    count: () => list.length,
    /** The event is over, and some time passes. */
    done(ms = 10_000) {
      later.forEach((f) => f());
      later = [];
      clock += ms;
    },
    reload(how: string) {
      opened = how;
      return open();
    },
  };
}

describe('BT-163: the views ← and → walk', () => {
  it('brings each view back, and forward again', () => {
    const t = tab();
    t.h.set('/', 'filter', '', 'a', 'step');
    t.done();
    t.h.go('/?tab=open');
    t.h.set('/', 'filter', '', 'b', 'step');
    t.done();
    // one click, one step: the address and the filter changed together
    expect(t.count()).toBe(3);
    expect(t.h.read('/', 'filter')).toBe('b');
    t.h.travel(-1);
    expect(t.h.read('/', 'filter')).toBe('a');
    t.h.travel(-1);
    expect(t.h.read('/', 'filter')).toBeUndefined();
    expect([t.h.can(-1), t.h.can(1)]).toEqual([false, true]);
    t.h.travel(1);
    t.h.travel(1);
    expect(t.h.read('/', 'filter')).toBe('b');
    expect([t.h.can(-1), t.h.can(1)]).toEqual([true, false]);
  });

  it('quiet changes are no step but belong to their view; no change is no step', () => {
    const t = tab();
    t.h.set('/', 'row', null as string | null, 'x', 'quiet');
    t.h.set('/', 'filter', '', '', 'step');
    t.h.go('/');
    expect(t.count()).toBe(1);
    t.h.go('/?tab=open');
    t.h.set('/', 'row', null as string | null, null, 'quiet');
    t.done();
    t.h.travel(-1);
    expect(t.h.read('/', 'row')).toBe('x');
  });

  it('a text typed in one go is one step, a later one another', () => {
    const t = tab();
    for (const s of ['l', 'le', 'leb']) {
      t.h.set('/', 'text', '', s, 'typing:text');
      t.done(TYPING_MS - 1);
    }
    expect(t.count()).toBe(2);
    t.done(TYPING_MS);
    t.h.set('/', 'text', '', 'curry', 'typing:text');
    expect(t.count()).toBe(3);
    t.h.travel(-1);
    expect(t.h.read('/', 'text')).toBe('leb');
  });

  it('another page starts clean, and the page left keeps what it shows until it is gone', () => {
    const t = tab();
    t.h.set('/', 'filter', '', 'a', 'step');
    t.done();
    t.env.push('/bets/analytics');
    expect(t.h.read('/analytics', 'filter')).toBeUndefined();
    expect(t.h.read('/', 'filter')).toBe('a');
    // a late change from the page left behind touches nothing
    t.h.set('/', 'filter', '', 'late', 'step');
    expect(t.count()).toBe(3);
    t.h.travel(-1);
    expect(t.h.read('/', 'filter')).toBe('a');
  });

  it('the period and money switches come back too; quiet leaves the view behind as it was', () => {
    const t = tab();
    let period: unknown = 'all';
    t.h.share('period', { read: () => period, write: (v) => void (period = v) });
    t.h.setShared('period', '7d', 'step');
    t.done();
    t.h.setShared('period', 'month', 'quiet');
    t.env.push('/bets/ladders');
    expect(t.count()).toBe(3);
    t.h.travel(-1);
    expect(period).toBe('7d');
    t.h.travel(1);
    expect(period).toBe('month');
  });

  it('never leaves the app', () => {
    for (const url of ['/', '/calendar', '/betsy', '/bets/login', '/bets/login?next=/pp', '/bets/api/bets']) {
      expect(inApp(`http://x${url}`), url).toBe(false);
      const t = tab('/bets', [url]);
      expect(t.h.can(-1), url).toBe(false);
      t.h.travel(-1);
      expect(t.env.index(), url).toBe(1);
    }
    for (const url of ['/bets', '/bets?tab=open', '/bets/pp/1']) expect(inApp(`http://x${url}`), url).toBe(true);
  });

  it('a reload starts its view clean and keeps the others', () => {
    const t = tab();
    t.h.set('/', 'filter', '', 'a', 'step');
    t.done();
    t.h.set('/', 'filter', '', 'b', 'step');
    t.done();
    t.reload('reload');
    expect(t.h.read('/', 'filter')).toBeUndefined();
    t.h.travel(-1);
    expect(t.h.read('/', 'filter')).toBe('a');
    t.reload('back_forward');
    expect(t.h.read('/', 'filter')).toBe('a');
  });
});
