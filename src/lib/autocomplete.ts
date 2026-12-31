// Suggestions for every text field, learned from saved bets.
// Empty query: most recent first. Typed query: matches anywhere (case- and accent-insensitive), ranked by
// "frecency" — each past use counts, recent uses count more (half-life 30 days).
// A game narrows to the chosen sport, falling back to all sports when that finds nothing. BT-98: a market or selection
// comes only from bets of the same sport, never another sport's (no fall-back): the sport typed, else the one the typed
// game was last used with; with neither, nothing is suggested.
// BT-109: a label follows the bet's sport and market: labels used on that sport + market (most used first), then the
// starter list (src/lib/labelStarters.ts), then the other labels.

import { ALWAYS_LABELS, isStarterLabel, starterLabels } from './labelStarters';
import { normalize } from './normalize';
import { bestSpelling, nameCasing, showGame, tidyGame, tidyNames, tidyUnits, type NameCasing } from './tidy';
import { toWolves } from './wolves';
import type { Bet } from './types';

export const FIELDS = ['book', 'sport', 'game', 'market', 'selection', 'betText', 'label', 'league', 'spot'] as const;
export type Field = (typeof FIELDS)[number];

interface Use {
  t: number;
  sport: string;
  /** BT-109: labels only, the bet's market (normalized) when all its legs share one. */
  market?: string;
}
interface Entry {
  value: string;
  uses: Use[];
}
export type SuggestIndex = Record<Field, Map<string, Entry>>;

const HALF_LIFE_DAYS = 30;
const DAY = 86_400_000;

/** Every proper name spelling ("McCain") in the bets' texts (BT-20). */
export function betNames(bets: Bet[]): NameCasing {
  return nameCasing(bets.flatMap((b) => [b.betText, ...b.legs.flatMap((l) => [l.game, l.selection, l.market])]));
}

/** A value as suggested (BT-20): one game format, stat units in one form, known names cased properly. */
function tidyValue(field: Field, value: string, names: NameCasing): string {
  const v = field === 'game' ? tidyGame(value) : field === 'selection' || field === 'market' || field === 'betText' ? tidyUnits(value.trim()) : value.trim();
  // BT-322: one name for the team, however the old bets write it
  return field === 'book' || field === 'sport' || field === 'label' || field === 'league' || field === 'spot' ? v : toWolves(tidyNames(v, names));
}

/** `asked`: the leagues missions ask for (BT-301), so a bet's is typed the same way. `plans`: planned picks, for their spots (BT-333). */
export function buildIndex(bets: Bet[], asked: { league: string; sport: string; createdAt: string }[] = [], plans: { spot?: string }[] = []): SuggestIndex {
  const index = Object.fromEntries(FIELDS.map((f) => [f, new Map<string, Entry>()])) as SuggestIndex;
  const names = betNames(bets);
  const add = (field: Field, value: string, t: number, sport = '', market?: string) => {
    const v = tidyValue(field, value, names);
    if (!v) return;
    const key = normalize(v);
    const map = index[field];
    const e = map.get(key);
    const use: Use = market === undefined ? { t, sport } : { t, sport, market };
    if (!e) map.set(key, { value: v, uses: [use] });
    else {
      const latest = Math.max(...e.uses.map((u) => u.t));
      // the proper spelling ("McCain" over "Mccain"), else the most recent one
      e.value = bestSpelling([e.value, v], t >= latest ? v : e.value);
      e.uses.push(use);
    }
  };
  for (const b of bets) {
    const t = Date.parse(b.createdAt) || 0;
    add('book', b.book, t);
    add('betText', b.betText, t);
    if (b.label) add('label', b.label, t, one(b.legs.map((l) => l.sport)), one(b.legs.map((l) => l.market)));
    for (const l of b.legs) {
      const sport = normalize(l.sport);
      add('sport', l.sport, t);
      add('game', l.game, t, sport);
      add('market', l.market, t, sport);
      add('selection', l.selection, t, sport);
      add('league', l.league ?? '', t, sport);
      add('spot', l.spot ?? '', t);
    }
  }
  for (const m of asked) add('league', m.league, Date.parse(m.createdAt) || 0, normalize(m.sport));
  for (const p of plans) add('spot', p.spot ?? '', 0);
  return index;
}

/** The one value (normalized) all legs share; '' when they differ or none is set. */
const one = (vs: string[]) => {
  const set = new Set(vs.map(normalize).filter(Boolean));
  return set.size === 1 ? [...set][0]! : '';
};

/** BT-109: the sport and market a bet's label is suggested for: the one all its legs share ('' when they differ). */
export const labelContext = (legs: { sport: string; market: string }[]) => ({ sport: one(legs.map((l) => l.sport)), market: one(legs.map((l) => l.market)) });

const LEG_FIELDS: Field[] = ['game', 'market', 'selection', 'league'];

export interface SuggestOptions {
  sport?: string;
  /** BT-98: the game typed on the same leg, to take the sport from when none is set. */
  game?: string;
  /** BT-109: labels only, the bet's market (with its sport, it picks the labels and the starter list). */
  market?: string;
  limit?: number;
  now?: number;
}

export function suggest(index: SuggestIndex, field: Field, query: string, opts: SuggestOptions = {}): string[] {
  const { limit = 8, now = Date.now() } = opts;
  const sport = opts.sport && LEG_FIELDS.includes(field) ? normalize(opts.sport) : '';
  // BT-78: a game is suggested as it is shown, with the separator of the sport it was last used with
  const shown = (v: string) => {
    if (field !== 'game') return v;
    const uses = index.game.get(normalize(v))?.uses.filter((u) => u.sport) ?? [];
    return showGame(v, uses.reduce((a, u) => (u.t >= a.t ? u : a), { t: -Infinity, sport: '' }).sport);
  };
  if (field === 'label') return labels(index, query, opts.sport ?? '', opts.market ?? '', limit, now);
  const run = (bySport: string) => rank([...index[field].values()], query, bySport, now).slice(0, limit).map(shown);
  if (field === 'market' || field === 'selection') {
    const s = sport || gameSport(index, opts.game ?? '');
    return s ? run(s) : [];
  }
  if (sport) {
    const narrowed = run(sport);
    if (narrowed.length) return narrowed;
  }
  return run('');
}

/** BT-255: everything he has used in a field, the last used first: what a Sport or Book box opens with. */
export const openAll = (index: SuggestIndex, field: Field): string[] => rank([...index[field].values()], '', '', 0);

/** BT-255: the `n` he used most (ties: the last used first), for the sport picked, else the game's; with neither, over all of them. */
export function openTop(index: SuggestIndex, field: Field, n: number, opts: Pick<SuggestOptions, 'sport' | 'game'> = {}): string[] {
  const sport = normalize(opts.sport ?? '') || gameSport(index, opts.game ?? '');
  return [...index[field].values()]
    .map((e) => ({ value: e.value, uses: sport ? e.uses.filter((u) => u.sport === sport) : e.uses }))
    .filter((e) => e.uses.length)
    .map((e) => ({ ...e, last: Math.max(...e.uses.map((u) => u.t)) }))
    .sort((a, b) => b.uses.length - a.uses.length || b.last - a.last)
    .slice(0, n)
    .map((e) => e.value);
}

/** BT-98: the sport (normalized) a game was last used with; '' when the game is new or never had a sport. */
export function gameSport(index: SuggestIndex, game: string): string {
  const uses = index.game.get(normalize(tidyGame(game)))?.uses.filter((u) => u.sport) ?? [];
  return uses.reduce((a, u) => (u.t >= a.t ? u : a), { t: -Infinity, sport: '' }).sport;
}

/** BT-109: labels used on this sport + market (most used first), then the starter list, then the other labels. */
function labels(index: SuggestIndex, query: string, sport: string, market: string, limit: number, now: number): string[] {
  const q = normalize(query);
  const s = normalize(sport);
  const m = normalize(market);
  const fits = (v: string) => !q || normalize(v).includes(q);
  const used =
    s && m
      ? [...index.label.values()]
          .map((e) => ({ e, n: e.uses.filter((u) => u.sport === s && u.market === m) }))
          .filter((x) => x.n.length && fits(x.e.value))
          .sort((a, b) => b.n.length - a.n.length || Math.max(...b.n.map((u) => u.t)) - Math.max(...a.n.map((u) => u.t)))
          .map((x) => x.e.value)
      : [];
  const out: string[] = [];
  const seen = new Set<string>();
  const starters = starterLabels(sport, market);
  // the other labels, without another sport's starter labels (a football one is never offered on an NBA bet)
  const others = rank([...index.label.values()], query, '', now).filter((v) => !isStarterLabel(v));
  // BT-110, BT-216: these are always offered (when they match what is typed), in their own spelling, never cut by the limit
  const always = ALWAYS_LABELS.filter(fits);
  const own = new Map(ALWAYS_LABELS.map((v) => [normalize(v), v]));
  for (const v of [...used, ...starters.filter(fits), ...always, ...others]) {
    const k = normalize(v);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(own.get(k) ?? v);
  }
  // the first of them is one of the limit, as before BT-216; the others come on top of it, so no other label is lost
  const room = limit + Math.max(0, always.length - 1);
  let left = room - always.length;
  return out.filter((v) => always.includes(v) || left-- > 0);
}

function rank(entries: Entry[], query: string, sport: string, now: number): string[] {
  const q = normalize(query);
  const scored: { value: string; score: number; last: number }[] = [];
  for (const e of entries) {
    const uses = sport ? e.uses.filter((u) => u.sport === sport) : e.uses;
    if (!uses.length) continue;
    if (q && !normalize(e.value).includes(q)) continue;
    let score = 0;
    let last = 0;
    for (const u of uses) {
      score += Math.pow(0.5, Math.max(0, now - u.t) / DAY / HALF_LIFE_DAYS);
      if (u.t > last) last = u.t;
    }
    scored.push({ value: e.value, score, last });
  }
  scored.sort(q ? (a, b) => b.score - a.score || b.last - a.last : (a, b) => b.last - a.last || b.score - a.score);
  return scored.map((s) => s.value);
}

/** The stake amounts used most, most used first (ties: most recent). */
export function stakePresets(bets: Bet[], limit = 5): number[] {
  const m = new Map<number, { n: number; last: number }>();
  for (const b of bets) {
    const t = Date.parse(b.createdAt) || 0;
    const e = m.get(b.stake) ?? { n: 0, last: 0 };
    e.n++;
    e.last = Math.max(e.last, t);
    m.set(b.stake, e);
  }
  return [...m.entries()]
    .sort((a, b) => b[1].n - a[1].n || b[1].last - a[1].last)
    .slice(0, limit)
    .map(([s]) => s);
}

/** Defaults for a new bet: the values of the most recently entered bet. */
/** The book the tests' own bets carry: never offered as the next bet's, or every bet after it would inherit it. */
const TEST_BOOK = 'E2E Book';

export function lastUsed(bets: Bet[]) {
  let latest: Bet | undefined;
  let booked: Bet | undefined;
  for (const b of bets) {
    if (!latest || b.createdAt > latest.createdAt) latest = b;
    if (b.book !== TEST_BOOK && (!booked || b.createdAt > booked.createdAt)) booked = b;
  }
  return {
    book: booked?.book ?? '',
    sport: latest?.legs.find((l) => l.sport)?.sport ?? '',
    situation: latest?.situation ?? 'pregame',
    type: latest?.type ?? 'solo',
    money: latest?.money ?? 'real',
  } as const;
}

export { normalize };
