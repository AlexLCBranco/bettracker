// PP board: what the board says while picks are typed: whether the pool makes even PPs now, and if not, the setups that do.
// Every one of them is drawn first with the builder's own rules (`generate`): never one that does not work.

import { SMALL, combineCards, unpack, type BoardState, type Card } from './ppBoard';
import type { PPBatch, PPLeg, PPTier } from './pp';
import { effectiveScheme, evenCheck, gameKeys, generate, mmGroups, perLevel, rng, roles, type EvenCheck, type PPScheme } from './ppBuilder';

type Pool = Pick<PPBatch, 'legs' | 'tiers'>;

export interface Drawn {
  ok: boolean;
  count: number;
  /** Shots on each PP, and PPs each shot is on. */
  per: number;
  each: number;
  low: number;
  high: number;
  seed: number;
  /** Shot pairs on more than one PP. */
  repeats: number;
  even: EvenCheck;
  underMin: number;
}

/** The pool drawn with this scheme: its own seed first, then a few others. */
export function drawSetup(pool: Pool, s: PPScheme, tries = 4): Drawn {
  const e = effectiveScheme(pool, s);
  const odds = new Map(pool.legs.map((l) => [l.id, l.odds]));
  let best: Drawn | null = null;
  for (let i = 0; i < tries; i++) {
    const seed = i ? i : s.seed;
    const g = generate(pool, { ...e, seed });
    const all = g.tickets.map((t) => t.legIds.reduce((p, id) => p * odds.get(id)!, 1));
    const d: Drawn = { ok: all.length > 0 && g.underMin === 0 && g.dropped === 0, count: s.count, per: e.shotsPerPP, each: e.shotCount, low: all.length ? Math.min(...all) : 0, high: all.length ? Math.max(...all) : 0, seed, repeats: g.shotRepeats, even: g.even, underMin: g.underMin };
    if (!g.even.ok) return d;
    if (!best || Number(d.ok) > Number(best.ok) || (d.ok === best.ok && d.repeats < best.repeats)) best = d;
    if (best.ok && !best.repeats) break;
  }
  return best!;
}

export interface Setup {
  count: number;
  per: number;
  low: number;
  high: number;
  seed: number;
  /** The minimum odds it needs, when lower than his. */
  min?: number;
  /** Shots that would go to Mulling. */
  drop: string[];
}

/**
 * The PPs' odds in the middle (geometric): the same in every draw, since each leg of a tier is on the same number of PPs.
 * Under the minimum, no draw can work.
 */
function middle(pool: Pool, s: PPScheme, per: number): number {
  const r = roles(pool.tiers);
  const avg = (legs: PPLeg[]) => (legs.length ? legs.reduce((a, l) => a + Math.log(l.odds), 0) / legs.length : 0);
  let ln = mmGroups(pool.legs, pool.tiers).reduce((a, g) => a + avg(g), 0);
  for (const t of pool.tiers) {
    const { role, level } = r.get(t.id)!;
    if (role !== 'every') ln += avg(pool.legs.filter((l) => l.tier === t.id)) * (role === 'share' ? perLevel(s, level) : per);
  }
  return Math.exp(ln);
}

const COUNTS = Array.from({ length: 28 }, (_, i) => i + 3);
const PER = [2, 3, 4, 5];
/** Shot pairs repeating more than this are not worth offering. */
const REPEATS = 2;

/**
 * Setups that work, nearest his number of PPs first, two at most for each number of shots per PP. As the pool is; when
 * none does, with fewer shots from the fullest games (the LOWEST cards in the column go first: its order is his), or with
 * a lower minimum. It stops for breath after every draw (`yield`), so the board can run it a little at a time.
 */
export function* searchSetups(pool: Pool, s: PPScheme, max = 4): Generator<undefined, Setup[]> {
  const r = roles(pool.tiers);
  const isShot = (l: PPLeg) => r.get(l.tier)?.role === 'fixed';
  const shots = pool.legs.filter(isShot);
  if (!shots.length) return [];
  const near = [...COUNTS].sort((a, b) => Math.abs(a - s.count) - Math.abs(b - s.count) || a - b);
  function* at(p: Pool, min: number, limit: number): Generator<undefined, Setup[]> {
    const n = p.legs.filter(isShot).length;
    const out: Setup[] = [];
    for (const per of PER) {
      if (middle(p, s, per) < min) continue;
      let got = 0;
      for (const count of near) {
        if (got >= limit) break;
        if (per > n || (count * per) % n) continue;
        const d = drawSetup(p, { ...s, count, bandMin: min, shotsPerPPAuto: false, shotsPerPP: per }, 2);
        yield;
        if (!d.ok || d.repeats > REPEATS) continue;
        got++;
        out.push({ count, per, low: d.low, high: d.high, seed: d.seed, drop: [] });
      }
    }
    return out;
  }
  // the odds nearest his target first
  const best = (all: Setup[]) => [...all].sort((a, b) => far(a) - far(b));
  const far = (x: Setup) => Math.abs(Math.log(Math.sqrt(x.low * x.high) / s.target));
  const asIs = best(yield* at(pool, s.bandMin, 2));
  if (asIs.length) return asIs.slice(0, max);

  const out: Setup[] = [];
  const perGame = new Map<string, number>();
  for (const l of shots) for (const k of gameKeys(l)) perGame.set(k, (perGame.get(k) ?? 0) + 1);
  for (let cap = Math.max(...perGame.values()) - 1; cap >= 1 && !out.length; cap--) {
    const left = new Map<string, number>();
    const drop = shots.filter((l) => {
      const ks = gameKeys(l);
      if (ks.some((k) => (left.get(k) ?? 0) >= cap)) return true;
      for (const k of ks) left.set(k, (left.get(k) ?? 0) + 1);
      return false;
    });
    const fewer = { tiers: pool.tiers, legs: pool.legs.filter((l) => !drop.includes(l)) };
    out.push(...best(yield* at(fewer, s.bandMin, 1)).slice(0, 2).map((x) => ({ ...x, drop: drop.map((l) => l.id) })));
  }
  // as it is, the most odds it gives: the minimum that lets it through
  const lower = (yield* at(pool, 1.01, 2))
    .map((x) => ({ ...x, min: Math.floor(x.low * 2) / 2 }))
    .filter((x) => x.min > 1 && x.min < s.bandMin)
    .filter((x) => drawSetup(pool, { ...s, count: x.count, bandMin: x.min, shotsPerPPAuto: false, shotsPerPP: x.per, seed: x.seed }, 1).ok);
  return [...out, ...best(lower)].slice(0, max);
}

export function findSetups(pool: Pool, s: PPScheme, max = 4): Setup[] {
  const it = searchSetups(pool, s, max);
  for (;;) {
    const r = it.next();
    if (r.done) return r.value;
  }
}

const shuffled = <T,>(xs: T[], rand: () => number): T[] => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
};

/**
 * "Pair them for me": the small picks put together semi-randomly (owner, 2026-12-25), two each, three when two do not
 * reach the line. Never two from one game. Of a few draws it takes the one that leaves fewest over, then the one the
 * system still splits evenly with. `made`: the new cards' ids.
 */
export function pairSmall(state: BoardState, tiers: PPTier[], s: PPScheme, seed: number): { state: BoardState; made: string[]; left: number } {
  const small = unpack(state).filter((c) => c.col === SMALL && c.odds > 1 && c.result !== 'void');
  const rand = rng(seed);
  let best: { state: BoardState; made: string[]; left: number; score: number } | null = null;
  for (let i = 0; i < 12; i++) {
    const groups: Card[][] = [];
    let free = shuffled(small, rand);
    const apart = (a: Card[], c: Card) => !a.some((x) => gameKeys(x).some((k) => gameKeys(c).includes(k)));
    const worth = (g: Card[]) => g.reduce((p, c) => p * c.odds, 1) >= state.board.line - 0.005;
    while (free.length) {
      const [first, ...rest] = free as [Card, ...Card[]];
      free = rest;
      const two = rest.find((c) => apart([first], c) && worth([first, c]));
      let group = two ? [first, two] : null;
      if (!group) {
        for (const b of rest) {
          if (!apart([first], b)) continue;
          const c = rest.find((x) => x !== b && apart([first, b], x) && worth([first, b, x]));
          if (c) {
            group = [first, b, c];
            break;
          }
        }
      }
      if (group) {
        groups.push(group);
        free = free.filter((c) => !group.includes(c));
      }
    }
    if (!groups.length) continue;
    let next = state;
    const made: string[] = [];
    for (const g of groups) {
      const before = new Set(unpack(next).map((c) => c.id));
      next = combineCards(next, tiers, g[0]!.id, g.map((c) => c.id));
      made.push(...unpack(next).filter((c) => !before.has(c.id)).map((c) => c.id));
    }
    const left = small.length - groups.reduce((n, g) => n + g.length, 0);
    const pool = { legs: next.legs, tiers };
    const even = evenCheck(pool, effectiveScheme(pool, s));
    const score = left * 100 + even.full.length * 10 + (even.ok ? 0 : 1);
    if (!best || score < best.score) best = { state: next, made, left, score };
    if (score === 0) break;
  }
  return best ?? { state, made: [], left: small.length };
}
