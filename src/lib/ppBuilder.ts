// BT-31: the PP builder. Plain rules and arithmetic, no AI.
//
// Tier roles come from the batch's tier order: the first tier (Major-major) is on EVERY PP; the last (PP shot, when
// there are 3+ tiers) is the shots; the tiers between are Major levels. Owner, 2026-11-27: one Major per PP ("Majors per
// PP", per level, 1 by default).
//
// PP shots (owner, 2026-11-27, "VERY IMPORTANT"): every shot has the same weight: each is on EXACTLY the same number of
// PPs. Shots per PP is worked out from the target (or typed), and the shots split evenly only when
// PPs × shots per PP = shots × PPs each, in whole numbers. He plans how many shots he will send; when they do not split
// evenly the planner suggests the nearest numbers of shots (fewer or more) or of PPs that do, and Generate waits until
// the pool's shots split evenly.
//
// Majors (owner, 2026-12-18, BT-131: "mjs should appear always the same amount of times"): the same hard rule within
// each Major level (levels can differ). `evenCheck` says whether it can hold and, when not, why: the numbers do not
// divide, or a game's legs need more PPs than there are (gameRoom).
//
// Generator (ppDraw.ts): Majors and shots are laid out together, every count exact from the start. Owner, 2026-11-27: the
// target (about 20) is flexible a little, the MINIMUM is not: no PP may end under bandMin, and Generate waits while any
// PP would still be under it. bandMax is only reported.
//
// Hard rule (owner, 2026-11-27): two legs from the same game are never on the same PP, whatever their tiers (a combo:
// any of its parts' games). Major-majors from one game take turns: each PP gets exactly one of them, spread evenly.

import { normalize } from './autocomplete';
import { drawPPs } from './ppDraw';
import { legText, winsPer, type PPBatch, type PPLeg, type PPTicket, type PPTier } from './pp';
import { payBatch, type Paid } from './ppBonus';

export interface PPScheme {
  /** Number of PPs. */
  count: number;
  target: number;
  /** The minimum odds of a PP: hard, no PP under it (owner, 2026-11-27). */
  bandMin: number;
  /** Up to: flexible, only reported. */
  bandMax: number;
  /** Majors on each PP, for each Major level, highest level first (owner: 1). */
  majorsPerPP: number[];
  /** PP shots on each PP: typed, or (shotsPerPPAuto) worked out from the target. */
  shotsPerPP: number;
  shotsPerPPAuto: boolean;
  /** The PP shots he plans to send; null = the planner's suggestion. */
  plannedShots: number | null;
  /** PPs each PP shot is on: worked out by effectiveScheme (PPs × shots per PP ÷ the pool's shots), never typed. */
  shotCount: number;
  /** Toggle, off by default until the owner says otherwise. (Same-game legs are never together: always on.) */
  avoidPairs: boolean;
  /** Keeps a generation reproducible. */
  seed: number;
}

export type Role = 'every' | 'share' | 'fixed';

export const MAJORS_PER_PP = 1;
/** The PPs each shot is on that the planner's suggested number of shots aims at. */
export const PLANNING_EACH = 2;

/** Each tier's role by its place in the order. */
export function roles(tiers: PPTier[]): Map<string, { role: Role; level: number }> {
  const m = new Map<string, { role: Role; level: number }>();
  tiers.forEach((t, i) => {
    if (i === 0) m.set(t.id, { role: 'every', level: 0 });
    else if (i === tiers.length - 1 && tiers.length >= 3) m.set(t.id, { role: 'fixed', level: 0 });
    else m.set(t.id, { role: 'share', level: i - 1 });
  });
  return m;
}

export const majorLevels = (tiers: PPTier[]) => [...roles(tiers).values()].filter((r) => r.role === 'share').length;


/** The scheme a batch starts from: its own, else the last batch's (fitted to this batch's levels), else the defaults. */
export function startingScheme(batch: Pick<PPBatch, 'tiers' | 'targetOdds' | 'scheme'>, previous: Record<string, unknown> | null): PPScheme {
  const levels = majorLevels(batch.tiers);
  const base: PPScheme = { count: 20, target: batch.targetOdds, bandMin: 15, bandMax: 30, majorsPerPP: Array.from({ length: levels }, () => MAJORS_PER_PP), shotsPerPP: 1, shotsPerPPAuto: true, plannedShots: null, shotCount: 0, avoidPairs: false, seed: 1 };
  const from = (batch.scheme ?? previous) as Partial<PPScheme> | null;
  if (!from) return base;
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  // schemes from before (a share of PPs per Major level) start again at one Major per PP
  const per = Array.isArray(from.majorsPerPP) ? from.majorsPerPP.filter((x): x is number => typeof x === 'number' && x >= 0).map(Math.round) : [];
  return {
    count: Math.max(1, Math.round(num(from.count, base.count))),
    target: batch.scheme ? num(from.target, base.target) : batch.targetOdds,
    bandMin: num(from.bandMin, base.bandMin),
    bandMax: num(from.bandMax, base.bandMax),
    majorsPerPP: Array.from({ length: levels }, (_, i) => per[i] ?? per.at(-1) ?? MAJORS_PER_PP),
    shotsPerPP: Math.max(0, Math.round(num(from.shotsPerPP, base.shotsPerPP))),
    shotsPerPPAuto: from.shotsPerPPAuto !== false,
    plannedShots: null,
    shotCount: 0,
    avoidPairs: from.avoidPairs === true,
    seed: Math.round(num(from.seed, 1)),
  };
}

/** The game a leg is from; a leg with no game typed is a game of its own. */
export const gameKey = (l: Pick<PPLeg, 'id' | 'game'>) => (l.game.trim() ? `g:${normalize(l.game).replace(/\s+/g, ' ')}` : `id:${l.id}`);

/** Every game a leg is from: a combo's parts' games (a part with no game typed is a game of its own; a void part's no longer counts, BT-130), else its game. */
export function gameKeys(l: Pick<PPLeg, 'id' | 'game'> & { parts?: PPLeg['parts'] }): string[] {
  if (!l.parts?.length) return [gameKey(l)];
  return [...new Set(l.parts.flatMap((x, i) => (x.void ? [] : [gameKey({ id: `${l.id}#${i}`, game: x.game })])))];
}

/** Two different legs sharing a game (a combo: any of its parts' games): they can never share a PP. */
export const sameGame = (a: Pick<PPLeg, 'id' | 'game'> & { parts?: PPLeg['parts'] }, b: Pick<PPLeg, 'id' | 'game'> & { parts?: PPLeg['parts'] }) => {
  if (a.id === b.id) return false;
  const ka = new Set(gameKeys(a));
  return gameKeys(b).some((k) => ka.has(k));
};

/** A PP breaking the same-game rule: the pairs of its legs that share a game. */
export interface SameGameClash {
  ticket: PPTicket;
  pairs: [PPLeg, PPLeg][];
}

/**
 * PPs already holding two legs from the same game (owner, 2026-11-27: a pool leg edited or swapped afterwards can
 * break the rule the builder keeps). Only warned about, never changed: the PPs may already be placed. `only`: just the
 * pairs involving that leg.
 */
export function sameGameClashes(batch: Pick<PPBatch, 'legs' | 'tickets'>, only?: string): SameGameClash[] {
  const byId = new Map(batch.legs.map((l) => [l.id, l]));
  const out: SameGameClash[] = [];
  for (const t of [...batch.tickets].sort((a, b) => a.number - b.number)) {
    const legs = t.legIds.map((id) => byId.get(id)).filter((l): l is PPLeg => !!l);
    const pairs: [PPLeg, PPLeg][] = [];
    legs.forEach((a, i) => legs.slice(i + 1).forEach((b) => sameGame(a, b) && (!only || a.id === only || b.id === only) && pairs.push([a, b])));
    if (pairs.length) out.push({ ticket: t, pairs });
  }
  return out;
}

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Two PP shots together on more than one PP (made before the rule, by hand, or after a leg edit). */
export interface ShotPairRepeat {
  a: PPLeg;
  b: PPLeg;
  /** The PPs' numbers, ascending. */
  numbers: number[];
}

/** Owner, 2026-11-27: two PP shots share one PP at most. The pairs breaking it in a batch, in pool order. */
export function shotPairRepeats(batch: Pick<PPBatch, 'legs' | 'tickets' | 'tiers'>): ShotPairRepeat[] {
  const r = roles(batch.tiers);
  const shots = batch.legs.filter((l) => r.get(l.tier)?.role === 'fixed');
  const isShot = new Set(shots.map((l) => l.id));
  const on = new Map<string, number[]>();
  for (const t of [...batch.tickets].sort((x, y) => x.number - y.number)) {
    const mine = t.legIds.filter((id) => isShot.has(id));
    for (let i = 0; i < mine.length; i++) for (let j = i + 1; j < mine.length; j++) {
      const k = pairKey(mine[i]!, mine[j]!);
      on.set(k, [...(on.get(k) ?? []), t.number]);
    }
  }
  const out: ShotPairRepeat[] = [];
  shots.forEach((a, i) => shots.slice(i + 1).forEach((b) => {
    const numbers = on.get(pairKey(a.id, b.id)) ?? [];
    if (numbers.length > 1) out.push({ a, b, numbers });
  }));
  return out;
}

export const repeatText = (rs: ShotPairRepeat[]) => rs.map((x) => `${x.a.selection || 'a shot'} and ${x.b.selection || 'a shot'} on ${x.numbers.map((n) => `PP ${n}`).join(', ')}`).join('; ');

/** "Dosunmu 20 pts and McDaniels 10 pts on PP 1, PP 3". */
export function clashText(clashes: SameGameClash[]): string {
  const pairs = new Map<string, number[]>();
  for (const c of clashes) for (const [a, b] of c.pairs) {
    const k = `${a.selection || 'a leg'} and ${b.selection || 'a leg'}`;
    pairs.set(k, [...(pairs.get(k) ?? []), c.ticket.number]);
  }
  return [...pairs].map(([k, ns]) => `${k} on ${ns.map((n) => `PP ${n}`).join(', ')}`).join('; ');
}

/**
 * The Major-majors grouped by game, in pool order: the legs of one group take turns. A combo Major-major is grouped
 * with every Major-major sharing any of its parts' games (they can never share a PP), so groups chain through combos.
 */
export function mmGroups(legs: PPLeg[], tiers: PPTier[]): PPLeg[][] {
  const r = roles(tiers);
  let groups: { keys: Set<string>; legs: PPLeg[] }[] = [];
  for (const l of legs) {
    if (r.get(l.tier)?.role !== 'every') continue;
    const ks = gameKeys(l);
    const hit = groups.filter((g) => ks.some((k) => g.keys.has(k)));
    const merged = { keys: new Set([...ks, ...hit.flatMap((g) => [...g.keys])]), legs: [...hit.flatMap((g) => g.legs), l] };
    // the merged group keeps the place of its first group, its legs in pool order
    merged.legs.sort((a, b) => legs.indexOf(a) - legs.indexOf(b));
    const at = hit.length ? groups.indexOf(hit[0]!) : groups.length;
    groups = groups.filter((g) => !hit.includes(g));
    groups.splice(Math.min(at, groups.length), 0, merged);
  }
  return groups.map((g) => g.legs);
}

/** The Major-majors on PP n (0-based): one per game, counting through the groups so every combination comes up. */
export function mmFor(groups: PPLeg[][], n: number): PPLeg[] {
  let k = n;
  return groups.map((g) => {
    const l = g[k % g.length]!;
    k = Math.floor(k / g.length);
    return l;
  });
}

/** Majors per PP on a level (never negative). */
export const perLevel = (s: Pick<PPScheme, 'majorsPerPP'>, level: number) => Math.max(0, Math.round(s.majorsPerPP[level] ?? MAJORS_PER_PP));

/** The average (log) odds Majors add to a PP: per level, its Majors per PP × the level's average log odds. */
function majorsLn(majors: PPLeg[], r: Map<string, { role: Role; level: number }>, s: PPScheme): number {
  const levels = new Map<number, PPLeg[]>();
  for (const l of majors) levels.set(r.get(l.tier)!.level, [...(levels.get(r.get(l.tier)!.level) ?? []), l]);
  let total = 0;
  for (const [k, ls] of levels) total += (Math.min(perLevel(s, k), ls.length) * ls.reduce((a, l) => a + Math.log(l.odds), 0)) / ls.length;
  return total;
}

/** How many PPs each leg should be on. */
export function appearances(legs: PPLeg[], tiers: PPTier[], s: PPScheme): Map<string, number> {
  const r = roles(tiers);
  const m = new Map<string, number>();
  const mmTurns = new Map<string, number>();
  const groups = mmGroups(legs, tiers);
  for (let n = 0; n < s.count; n++) for (const l of mmFor(groups, n)) mmTurns.set(l.id, (mmTurns.get(l.id) ?? 0) + 1);
  // a Major level's places (PPs × Majors per PP) split evenly over its legs; 0 while they do not
  const each = majorSplits({ legs, tiers }, s).map((x) => x.split.each ?? 0);
  for (const l of legs) {
    const role = r.get(l.tier);
    if (!role) continue;
    if (role.role === 'every') m.set(l.id, mmTurns.get(l.id) ?? 0);
    else m.set(l.id, role.role === 'fixed' ? s.shotCount : (each[role.level] ?? 0));
  }
  return m;
}

const ln = Math.log;

export interface Proposal {
  scheme: PPScheme;
  /** The average PP's odds with the proposal (geometric). */
  average: number;
  /** Plain words: what was proposed, or what is missing. */
  message: string;
  /** The pool cannot reach the target. */
  short: boolean;
}

/** What the average PP comes to with the scheme (the PPs stay as typed). */
export function propose(batch: Pick<PPBatch, 'legs' | 'tiers'>, s: PPScheme): Proposal {
  const r = roles(batch.tiers);
  const of = (role: Role) => batch.legs.filter((l) => r.get(l.tier)?.role === role);
  const shots = of('fixed');
  if (!batch.legs.length) return { scheme: s, average: 1, message: 'Add legs to the pool first.', short: true };
  // Major-majors of one game take turns: each game adds its legs' average (log) odds
  const L0 = mmGroups(batch.legs, batch.tiers).reduce((a, g) => a + g.reduce((x, l) => x + ln(l.odds), 0) / g.length, 0);
  const shotTerm = shots.length ? (s.shotsPerPP * shots.reduce((a, l) => a + ln(l.odds), 0)) / shots.length : 0;
  const average = Math.exp(L0 + majorsLn(of('share'), r, s) + shotTerm);
  const levels = s.majorsPerPP.map((_, k) => perLevel(s, k));
  const what = `${s.count} PPs${levels.length ? `, ${levels.join(' / ')} Major${levels.length === 1 && levels[0] === 1 ? '' : 's'} per PP` : ''}${shots.length ? `, ${s.shotsPerPP} PP shot${s.shotsPerPP === 1 ? '' : 's'} per PP` : ''}`;
  if (average < s.bandMin) return { scheme: s, average, message: `${what}: the average PP is ${average.toFixed(2)}, under the band from ${s.bandMin}. Add a PP shot per PP or longer-priced legs.`, short: true };
  if (average > s.bandMax) return { scheme: s, average, message: `${what}: the average PP is ${average.toFixed(2)}, over the band to ${s.bandMax}. Take legs out or raise the band.`, short: true };
  return { scheme: s, average, message: `${what}: the average PP is ${average.toFixed(2)}.`, short: false };
}

/** A typical PP shot price when the pool has none yet. */
export const DEFAULT_SHOT_ODDS = 3;

/** The pool's PP shots at their average price (geometric), else DEFAULT_SHOT_ODDS. */
export function typicalShotOdds(batch: Pick<PPBatch, 'legs' | 'tiers'>): number {
  const r = roles(batch.tiers);
  const shots = batch.legs.filter((l) => r.get(l.tier)?.role === 'fixed');
  return shots.length ? Math.round(Math.exp(shots.reduce((a, l) => a + ln(l.odds), 0) / shots.length) * 100) / 100 : DEFAULT_SHOT_ODDS;
}

/** How a tier's legs (shots, or a Major level) split over the PPs: every one on the same number of PPs. */
export interface Split {
  /** Shot places: PPs × shots per PP. */
  places: number;
  shots: number;
  /** PPs each shot is on; null when they do not split evenly. */
  each: number | null;
  /** The nearest numbers of shots that split evenly (fewer / more). Numbers of PPs: nearestCounts, the whole batch at once. */
  fewer: { shots: number; each: number } | null;
  more: { shots: number; each: number } | null;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** Owner, 2026-11-27: the shots split evenly when PPs × shots per PP = shots × PPs each, all whole numbers (and no shot twice on a PP). */
export function split(count: number, perPP: number, shots: number): Split {
  const places = count * perPP;
  const each = shots >= perPP && places > 0 && places % shots === 0 ? places / shots : null;
  let fewer: Split['fewer'] = null;
  let more: Split['more'] = null;
  if (places > 0 && shots > 0) {
    for (let d = Math.min(shots - 1, places); d >= perPP; d--) if (places % d === 0) { fewer = { shots: d, each: places / d }; break; }
    for (let d = Math.max(shots + 1, perPP); d <= places; d++) if (places % d === 0) { more = { shots: d, each: places / d }; break; }
  }
  return { places, shots, each, fewer, more };
}

/** A tier that has to split evenly: its legs, and how many of them each PP takes. */
export interface EvenGroup {
  legs: number;
  per: number;
}

/**
 * The numbers of PPs nearest to `count` (fewer / more) that split EVERY group evenly, shots and Major levels alike; null
 * when there is none near (from half of it to double). Groups with no legs or 0 per PP are left out.
 */
export function nearestCounts(count: number, groups: EvenGroup[]): { fewer: number | null; more: number | null } {
  const on = groups.filter((g) => g.legs > 0 && g.per > 0);
  if (count < 1 || on.some((g) => g.per > g.legs)) return { fewer: null, more: null };
  const step = on.reduce((a, g) => {
    const x = g.legs / gcd(g.legs, g.per);
    return (a * x) / gcd(a, x);
  }, 1);
  const fewer = Math.floor((count - 1) / step) * step;
  const more = (Math.floor(count / step) + 1) * step;
  return { fewer: fewer > 0 && fewer >= count / 2 ? fewer : null, more: more <= count * 2 ? more : null };
}

/** A Major level on the PPs, and (BT-131) what to change when its Majors cannot all be on the same number of them. */
export interface MajorSplit {
  tier: PPTier;
  level: number;
  per: number;
  /** `shots` is the level's Majors here; `each` null: they do not split evenly. */
  split: Split;
}

/** Every Major level of the batch, highest first (also the ones with no Majors yet, or with 0 per PP). */
export function majorSplits(batch: Pick<PPBatch, 'legs' | 'tiers'>, s: Pick<PPScheme, 'count' | 'majorsPerPP'>): MajorSplit[] {
  const r = roles(batch.tiers);
  return batch.tiers.flatMap((tier) => {
    const role = r.get(tier.id)!;
    if (role.role !== 'share') return [];
    const per = perLevel(s, role.level);
    return [{ tier, level: role.level, per, split: split(s.count, per, batch.legs.filter((l) => l.tier === tier.id).length) }];
  });
}

const uneven = (x: MajorSplit) => x.per > 0 && x.split.shots > 0 && x.split.places > 0 && x.split.each == null;

/** The batch's shots and Major levels as even groups (`shots`: that many shots instead of the pool's, for a plan). */
export function evenGroups(batch: Pick<PPBatch, 'legs' | 'tiers'>, s: PPScheme, shotsPerPP: number, shots?: number): EvenGroup[] {
  const r = roles(batch.tiers);
  const have = shots ?? batch.legs.filter((l) => r.get(l.tier)?.role === 'fixed').length;
  return [...majorSplits(batch, s).map((x) => ({ legs: x.split.shots, per: x.per })), { legs: have, per: shotsPerPP }];
}

/** A game whose legs need more PPs than there are: two legs from one game never share a PP. */
export interface FullGame {
  game: string;
  /** PPs its legs need, each leg's added up. */
  need: number;
  legs: { leg: PPLeg; on: number }[];
}

/** The PPs each game's legs need (a combo counts in each part's game), most first. `s`: an effective scheme. */
export function gameRoom(batch: Pick<PPBatch, 'legs' | 'tiers'>, s: PPScheme): FullGame[] {
  const want = appearances(batch.legs, batch.tiers, s);
  const games = new Map<string, FullGame>();
  for (const leg of batch.legs) {
    const on = want.get(leg.id) ?? 0;
    if (!on) continue;
    for (const k of gameKeys(leg)) {
      const name = [leg.game, ...leg.parts.map((x) => x.game)].find((g) => g.trim() && gameKey({ id: '', game: g }) === k)?.trim() || leg.selection;
      const g = games.get(k) ?? { game: name, need: 0, legs: [] };
      g.need += on;
      g.legs.push({ leg, on });
      games.set(k, g);
    }
  }
  return [...games.values()].sort((a, b) => b.need - a.need);
}

/** What stops a Major level from splitting evenly, and the nearest changes that work for the rest of the batch too. */
export interface MajorFix {
  major: MajorSplit;
  /** Majors in the level: fewer / more (the PPs stay). */
  fewer: { majors: number; each: number } | null;
  more: { majors: number; each: number } | null;
  /** Majors per PP, with the average PP still inside the odds wanted. */
  per: { per: number; each: number }[];
  /** PPs: the shots and every Major level split evenly with them. */
  counts: { count: number; each: number }[];
}

export interface EvenCheck {
  /** The pool's shots do not split evenly (shotPlan has its suggestions). */
  shots: boolean;
  /** The Major levels that do not, each with what to change. */
  majors: MajorFix[];
  /** Only once everything divides: the games whose legs need more PPs than there are. */
  full: FullGame[];
  ok: boolean;
}

/** Whether every shot and every Major can be on the same number of PPs (counted, nothing drawn). `s`: an effective scheme. */
function evenState(batch: Pick<PPBatch, 'legs' | 'tiers'>, s: PPScheme): { shots: boolean; majors: MajorSplit[]; full: FullGame[]; ok: boolean } {
  const r = roles(batch.tiers);
  const have = batch.legs.filter((l) => r.get(l.tier)?.role === 'fixed').length;
  const shots = have > 0 && s.shotsPerPP > 0 && (s.shotsPerPP > have || s.shotCount <= 0 || s.count * s.shotsPerPP !== have * s.shotCount);
  const majors = majorSplits(batch, s).filter(uneven);
  const full = shots || majors.length ? [] : gameRoom(batch, s).filter((g) => g.need > s.count);
  return { shots, majors, full, ok: !shots && !majors.length && !full.length };
}

/** Takes legs of a tier out, one by one, each time the one whose game is the fullest. */
export function without(batch: Pick<PPBatch, 'legs' | 'tiers'>, s: PPScheme, tier: string, n: number): Pick<PPBatch, 'legs' | 'tiers'> {
  let legs = batch.legs;
  for (let i = 0; i < n; i++) {
    const load = (l: PPLeg) => Math.max(...gameKeys(l).map((k) => legs.filter((x) => gameKeys(x).includes(k)).length));
    const out = legs.filter((l) => l.tier === tier).reduce((a, l) => (load(l) > load(a) ? l : a));
    legs = legs.filter((l) => l !== out);
  }
  return { legs, tiers: batch.tiers };
}

/**
 * BT-131: can every Major (within its level) and every shot be on the same number of PPs? When not, which cause it is and
 * what to change. Every suggestion is tried on the whole batch first, so it never breaks the shots or another level.
 * `s`: an effective scheme. Meant for BT-132 and BT-134 too.
 */
export function evenCheck(batch: Pick<PPBatch, 'legs' | 'tiers'>, s: PPScheme): EvenCheck {
  const state = evenState(batch, s);
  const majors = state.majors.map((major): MajorFix => {
    const { tier, level, per, split: sp } = major;
    // the other levels have their own message: here it is this level, the shots and the games that must come out right
    const works = (b: Pick<PPBatch, 'legs' | 'tiers'>, x: PPScheme) => {
      const after = evenState(b, x);
      return !after.shots && !after.full.length && !after.majors.some((m) => m.level === level);
    };
    const eachOf = (count: number, p: number, n: number) => (count * p) / n;
    const inBand = (x: PPScheme) => !propose(batch, x).short;
    let fewer: MajorFix['fewer'] = null;
    for (let d = sp.shots - 1; d >= per && !fewer; d--) {
      if (sp.places % d) continue;
      // a game the remaining Majors would overfill rules a number out; uneven shots have their own message
      const b = without(batch, s, tier.id, sp.shots - d);
      if (!gameRoom(b, s).some((g) => g.need > s.count)) fewer = { majors: d, each: sp.places / d };
    }
    const perOptions = [-1, 1].flatMap((dir) => {
      for (let p = per + dir; p >= 1 && p <= sp.shots; p += dir) {
        if ((s.count * p) % sp.shots) continue;
        const typed = { ...s, majorsPerPP: s.majorsPerPP.map((x, i) => (i === level ? p : x)) };
        const x = effectiveScheme(batch, typed);
        if (works(batch, x) && inBand(x)) return [{ per: p, each: eachOf(s.count, p, sp.shots) }];
      }
      return [];
    });
    const near = nearestCounts(s.count, evenGroups(batch, s, s.shotsPerPP));
    const counts = [near.fewer, near.more].flatMap((count) => {
      if (count == null) return [];
      const x = effectiveScheme(batch, { ...s, count });
      return works(batch, x) ? [{ count, each: eachOf(count, per, sp.shots) }] : [];
    });
    return { major, fewer, more: sp.more && { majors: sp.more.shots, each: sp.more.each }, per: perOptions, counts };
  });
  return { shots: state.shots, majors, full: state.full, ok: state.ok };
}

/** "Kings @ Pelicans needs 22 of 20 PPs: Acuff 26 pts 8, Acuff 8 ass 8, Zion 24 pts 3, Zion 4 ass 3. Take one out or use another game." */
export const fullGameText = (g: FullGame, count: number) => `${g.game} needs ${g.need} of ${count} PPs: ${g.legs.map((x) => `${x.leg.selection || 'a leg'} ${x.on}`).join(', ')}. Take one out or use another game.`;

/** The shots the planner suggests sending: the number that splits evenly with each shot nearest PLANNING_EACH PPs. */
export function suggestedShots(count: number, perPP: number): number {
  const places = count * perPP;
  if (places <= 0) return 0;
  // ties: fewer shots to find
  let best = 0;
  for (let d = 1; d <= places; d++) if (places % d === 0 && (!best || Math.abs(places / d - PLANNING_EACH) < Math.abs(places / best - PLANNING_EACH))) best = d;
  return best;
}

export interface ShotPlan {
  /** The batch has a PP-shot tier (3+ tiers). */
  hasShotTier: boolean;
  mm: number;
  majors: number;
  /** The average PP's odds before any shot (geometric): Major-majors (same-game ones at their average) and its Majors per PP. */
  base: number;
  /** PP shots a PP needs on average to land on the target (a fraction); 0 when the base already reaches it. */
  need: number;
  /** Shots per PP worked out from the target: need rounded (up when rounding down leaves the average PP under the minimum), at least 1 when any is needed. */
  autoPerPP: number;
  /** Shots per PP used: worked out, or typed. */
  perPP: number;
  /** The average PP with perPP shots at the shot price. */
  average: number;
  /** The shots he plans to send (typed, else suggested) and how they split. */
  planned: number;
  plannedSplit: Split;
  /** The pool's shots and how they split (what Generate uses). */
  have: number;
  poolSplit: Split;
}

/**
 * Owner, 2026-11-27: "how many PP shots do I need?", then "I should plan the number of PP shots I'll send and it should
 * suggest more or less if there isn't a round system". Plain arithmetic on log odds, as the proposal.
 */
export function shotPlan(batch: Pick<PPBatch, 'legs' | 'tiers'>, s: PPScheme, shotOdds: number): ShotPlan {
  const r = roles(batch.tiers);
  const of = (role: Role) => batch.legs.filter((l) => r.get(l.tier)?.role === role);
  const majors = of('share');
  const L0 = mmGroups(batch.legs, batch.tiers).reduce((a, g) => a + g.reduce((x, l) => x + ln(l.odds), 0) / g.length, 0);
  const majorLn = majorsLn(majors, r, s);
  const base = Math.exp(L0 + majorLn);
  const gap = ln(s.target) - L0 - majorLn;
  const need = gap > 1e-9 && shotOdds > 1 ? gap / ln(shotOdds) : 0;
  // the nearer to the target of the whole numbers around need, never leaving the average PP under the minimum
  let autoPerPP = 0;
  if (need > 0) {
    const avgWith = (m: number) => base * Math.pow(shotOdds, m);
    const options = [...new Set([Math.max(1, Math.floor(need)), Math.max(1, Math.ceil(need))])].filter((m) => avgWith(m) >= s.bandMin - 1e-9);
    if (options.length) autoPerPP = options.sort((a, b) => Math.abs(ln(avgWith(a)) - ln(s.target)) - Math.abs(ln(avgWith(b)) - ln(s.target)))[0]!;
    else for (autoPerPP = Math.max(1, Math.ceil(need)); autoPerPP < 10 && avgWith(autoPerPP) < s.bandMin - 1e-9; autoPerPP++);
  }
  const perPP = s.shotsPerPPAuto ? autoPerPP : Math.max(0, Math.round(s.shotsPerPP));
  const planned = s.plannedShots ?? suggestedShots(s.count, perPP);
  const have = of('fixed').length;
  return {
    hasShotTier: batch.tiers.length >= 3,
    mm: of('every').length,
    majors: majors.length,
    base,
    need,
    autoPerPP,
    perPP,
    average: base * Math.pow(shotOdds, perPP),
    planned,
    plannedSplit: split(s.count, perPP, planned),
    have,
    poolSplit: split(s.count, perPP, have),
  };
}

/** The scheme the generator and preview use: shots per PP worked out (or typed), and PPs each from the pool's shots (0 when they do not split evenly). */
export function effectiveScheme(batch: Pick<PPBatch, 'legs' | 'tiers'>, s: PPScheme): PPScheme {
  const p = shotPlan(batch, s, typicalShotOdds(batch));
  return { ...s, shotsPerPP: p.perPP, shotCount: p.poolSplit.each ?? 0 };
}

/** A small seeded random generator (mulberry32): the same seed gives the same PPs. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Generated {
  tickets: PPTicket[];
  /** PPs the same as an earlier one (too few legs to make them all different). */
  dropped: number;
  /** The shots and every Major level can each be on the same number of PPs; when not, nothing is generated and this says why. */
  even: EvenCheck;
  /** It all adds up, but no draw kept every game apart: nothing is generated, another seed may. */
  noDraw: boolean;
  /**
   * Owner, 2026-11-27: two shots together on more than one PP is heavily discouraged, and said plainly when it happens.
   * ok: no pair repeats; unavoidable: each shot needs more different partners than there are other shots, so some pairs
   * must repeat (as few as it can); repeats: this draw could not avoid it (Shuffle may).
   */
  shotPairs: 'ok' | 'unavoidable' | 'repeats';
  /** Shot pairings beyond the first of each pair (Garland + McDaniels on 2 PPs = 1). */
  shotRepeats: number;
  /** PPs under the minimum odds (hard: Generate waits while any is). */
  underMin: number;
}


/** The fewest shots with which no two need to share more than one PP: shots × (shots - 1) ≥ PPs × perPP × (perPP - 1). */
export function shotsForNoRepeats(count: number, perPP: number): number {
  let n = perPP;
  while (n * (n - 1) < count * perPP * (perPP - 1)) n++;
  return n;
}

/** Generates the PPs (reproducible by seed). Tickets are numbered 1..n, not placed yet. Every shot ends on exactly s.shotCount PPs, every Major on its level's number. */
export function generate(batch: Pick<PPBatch, 'legs' | 'tiers'>, s: PPScheme, makeId: (i: number) => string = (i) => `pp-${s.seed}-${i + 1}`): Generated {
  const even = evenCheck(batch, s);
  const none = { tickets: [], dropped: 0, even, noDraw: false, underMin: 0, shotPairs: 'ok' as const, shotRepeats: 0 };
  // every shot, and every Major of a level, the same weight: nothing until they can be
  if (!even.ok) return none;
  const order = new Map(batch.legs.map((l, i) => [l.id, i]));
  const tierPos = new Map(batch.tiers.map((t, i) => [t.id, i]));
  const byId = new Map(batch.legs.map((l) => [l.id, l]));
  const sortLegs = (ids: string[]) => [...ids].sort((a, b) => tierPos.get(byId.get(a)!.tier)! - tierPos.get(byId.get(b)!.tier)! || order.get(a)! - order.get(b)!);
  const r = roles(batch.tiers);
  const shots = batch.legs.filter((l) => r.get(l.tier)?.role === 'fixed');
  const groups = [
    ...majorSplits(batch, s).map((x) => ({ shots: false, per: x.per, each: x.split.each ?? 0, legs: batch.legs.filter((l) => l.tier === x.tier.id) })),
    { shots: true, per: s.shotsPerPP, each: s.shotCount, legs: shots },
  ]
    .filter((g) => g.per > 0 && g.legs.length > 0)
    .map((g) => ({ ...g, legs: g.legs.map((l) => ({ id: l.id, odds: l.odds, games: gameKeys(l) })) }));
  const mms = mmGroups(batch.legs, batch.tiers);
  const fixed = Array.from({ length: s.count }, (_, n) => {
    const mine = mmFor(mms, n);
    return { ids: mine.map((l) => l.id), games: mine.flatMap(gameKeys), odds: mine.reduce((p, l) => p * l.odds, 1) };
  });
  const draw = drawPPs({ fixed, groups, min: s.bandMin, target: s.target, avoidPairs: s.avoidPairs, rand: rng(s.seed) });
  if (draw.clashes) return { ...none, noDraw: true };
  // each shot sits with shotsPerPP - 1 others on each of its PPs: when that is more than the other shots, pairs must repeat
  const unavoidable = s.shotsPerPP > 1 && s.shotCount * (s.shotsPerPP - 1) > shots.length - 1;
  return {
    tickets: draw.pps.map((ids, i) => ({ id: makeId(i), number: i + 1, legIds: sortLegs([...fixed[i]!.ids, ...ids]), placed: false, oddsOverride: null, stake: null })),
    dropped: draw.repeats,
    even,
    noDraw: false,
    underMin: draw.underMin,
    shotPairs: draw.shotRepeats === 0 ? 'ok' : unavoidable ? 'unavoidable' : 'repeats',
    shotRepeats: draw.shotRepeats,
  };
}

export interface Preview {
  legs: { min: number; avg: number; max: number };
  odds: { min: number; avg: number; max: number };
  outside: number;
  /** Under the minimum (hard). */
  under: number;
  appearances: { leg: PPLeg; wanted: number; got: number }[];
  /** Each PP's stake, same payout on every PP (payBatch). */
  stakes: number[];
  /** BT-134: per PP, as `stakes`: paid by the bonus? */
  onBonus: boolean[];
  totalStake: number;
  bonusUsed: number;
  /** His own (or hypothetical) money; 0 in an all-bonus batch. */
  own: number;
  /** BT-132: what the batch is over its ceiling by (with a bonus: his own money only); 0 when it fits or there is none. */
  over: number;
  /** BT-132: the stakes' amount before and after coming down to fit the ceiling (soft sizes only). */
  lowered: { from: number; to: number } | null;
  /** Every PP won; a bonus PP without its stake. */
  totalPotential: number;
}

/** The live preview of a generation. */
export function preview(batch: Pick<PPBatch, 'legs' | 'tiers'> & Paid, s: PPScheme, g: Generated): Preview {
  const byId = new Map(batch.legs.map((l) => [l.id, l]));
  const odds = g.tickets.map((t) => t.legIds.reduce((p, id) => p * (byId.get(id)?.odds ?? 1), 1));
  const { stakes, total, over, lowered, onBonus, bonusUsed, own } = payBatch(odds, batch);
  const counts = g.tickets.map((t) => t.legIds.length);
  const stat = (xs: number[]) => (xs.length ? { min: Math.min(...xs), avg: xs.reduce((a, b) => a + b, 0) / xs.length, max: Math.max(...xs) } : { min: 0, avg: 0, max: 0 });
  const want = appearances(batch.legs, batch.tiers, s);
  const got = new Map<string, number>();
  for (const t of g.tickets) for (const id of t.legIds) got.set(id, (got.get(id) ?? 0) + 1);
  return {
    legs: stat(counts),
    odds: stat(odds),
    outside: odds.filter((o) => o < s.bandMin - 1e-9 || o > s.bandMax + 1e-9).length,
    under: odds.filter((o) => o < s.bandMin - 1e-9).length,
    appearances: batch.legs.map((leg) => ({ leg, wanted: want.get(leg.id) ?? 0, got: got.get(leg.id) ?? 0 })),
    stakes,
    onBonus,
    totalStake: total,
    bonusUsed,
    own,
    over,
    lowered,
    totalPotential: Math.round(odds.reduce((a, o, i) => a + winsPer(o, onBonus[i]!) * stakes[i]!, 0) * 100) / 100,
  };
}

/** The copy-friendly line of a PP: "PP 3 · Jokic 12+ ast + Celtics ML + Curry 5+ threes · 18.40"; a leg left out of it (BT-130) is not in it. */
export function placeLine(t: PPTicket, legs: PPLeg[], odds: number): string {
  const byId = new Map(legs.map((l) => [l.id, l]));
  return `PP ${t.number} · ${t.legIds.filter((id) => !t.out?.includes(id)).map((id) => (byId.has(id) ? legText(byId.get(id)!) : '?')).join(' + ')} · ${odds.toFixed(2)}`;
}
