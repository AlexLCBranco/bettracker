// BT-120: two more marks a bet can carry, set on New bet / Edit bet / Log dutch / quick add.
// "TV game": the game is on US national TV (ticked by itself when the NBA schedule says so, never forced: nationalTv in boxScore.ts).
// "Special game": ticking it opens a list of occasions (Christmas Day, NBA Cup, against his old team ...), more than
// one allowed, plus the owner's own entries, which are offered again next time (read back from the bets that carry them).
// The owner has not settled the word: "Special game" is the box's label until he picks another (SPECIAL_LABEL).

import { normalize } from './normalize';
import { isFootball } from './tidy';
import type { Bet } from './types';

export const SPECIAL_LABEL = 'Special game';
export const TV_LABEL = 'TV game';

export const NBA_SPECIAL = ['Christmas Day', 'Opening night', 'NBA Cup', 'Against his old team', 'Against an old teammate', 'Trade between both teams', 'Rivalry', 'Holiday (other)'] as const;
export const FOOTBALL_SPECIAL = ['Derby', 'Final', 'Against his old team', 'Holiday (other)'] as const;

const MAX_TAGS = 12;
const MAX_TAG = 40;

/** One occasion as stored: one line, trimmed, at most 40 characters; '' when nothing is left. */
export const cleanTag = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, MAX_TAG) : '');

/**
 * The "Special game" mark as stored: null = not ticked; a list (maybe empty: ticked, nothing chosen) = ticked.
 * Accepts the list itself or its JSON (the database column); repeats (any case) and blanks are dropped.
 */
export function readSpecial(v: unknown): string[] | null {
  if (v == null || v === '' || v === false) return null;
  let raw = v;
  if (typeof v === 'string') {
    try {
      raw = JSON.parse(v);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(raw)) return null;
  const out: string[] = [];
  for (const x of raw) {
    const t = cleanTag(x);
    if (t && !out.some((o) => normalize(o) === normalize(t)) && out.length < MAX_TAGS) out.push(t);
  }
  return out;
}

/** The column's value: JSON of the list, or null when the box is not ticked. */
export const specialJSON = (s: string[] | null | undefined): string | null => (s == null ? null : JSON.stringify(s));

/** Is this a football bet (its sport, or its legs' sports)? Football gets its own starting list. */
export const footballBet = (sports: string[]): boolean => {
  const named = sports.map((s) => s.trim()).filter(Boolean);
  return named.length > 0 && named.every(isFootball);
};

/**
 * The list the box offers: the sport's built-in occasions, then the owner's own entries (on any earlier bet, newest
 * first), then anything already ticked on this bet that is in neither (a football entry on an NBA bet, say).
 */
export function specialChoices(football: boolean, bets: Pick<Bet, 'special' | 'createdAt'>[], ticked: string[] = []): string[] {
  const base: string[] = [...(football ? FOOTBALL_SPECIAL : NBA_SPECIAL)];
  const known = new Set([...NBA_SPECIAL, ...FOOTBALL_SPECIAL].map(normalize));
  const out = [...base];
  const seen = new Set(out.map(normalize));
  const add = (t: string) => {
    const k = normalize(t);
    if (!t || seen.has(k)) return;
    seen.add(k);
    out.push(t);
  };
  const own = [...bets].filter((b) => b.special?.length).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const b of own) for (const t of b.special!) if (!known.has(normalize(t))) add(t);
  for (const t of ticked) add(t);
  return out;
}

/** Ticks or unticks one occasion (case-insensitive), keeping the list's order. */
export function toggleTag(list: string[], tag: string): string[] {
  const t = cleanTag(tag);
  if (!t) return list;
  return list.some((x) => normalize(x) === normalize(t)) ? list.filter((x) => normalize(x) !== normalize(t)) : [...list, t];
}

/** The small tags a row, card or detail shows: "TV", then each occasion (or "Special" when none was chosen). */
export function occasionTags(b: Pick<Bet, 'tvGame' | 'special'>): string[] {
  const out: string[] = [];
  if (b.tvGame) out.push('TV');
  if (b.special) out.push(...(b.special.length ? b.special : ['Special']));
  return out;
}

/** The tags of several bets (a dutch, a rollover): each once, in the order first seen. */
export function groupTags(bets: Pick<Bet, 'tvGame' | 'special'>[]): string[] {
  const out: string[] = [];
  for (const b of bets) for (const t of occasionTags(b)) if (!out.some((o) => normalize(o) === normalize(t))) out.push(t);
  return out;
}
