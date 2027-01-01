// Dutch split stats (BT-41): how dutches do as a whole and which of their splits hit. A dutch is ONE bet in counts
// (win when its net profit is above 0, loss below 0); money stays bet by bet. A split banked into a rollover shot
// counts with the shot's result in money (as everywhere else), but by its own odds and hit in the split figures.
// BT-186: a dutch that is a ladder's rung is a dutch here too, by what its own splits made. Every other total counts the
// ladder, once: these figures are never added to them.

import { ODDS_RANGES, oddsRange, type Row } from './analytics';
import { groupOutcome, groupRows } from './dutch';
import { splitMark } from './hits';
import { profit, realStake } from './money';
import { chainAsBet, chainLegs, chainsOf, isLadder } from './rollover';
import { dutchTypes } from './dutchName';
import { DUTCH_LEVEL_LABEL, DUTCH_LEVELS, dutchLevel } from './dutchLevel';
import { DUTCH_TYPE_LABEL, DUTCH_TYPES, type DutchNotes, type DutchType } from './dutchNotes';
import { dutchSituations, SITUATION_VIEW_LABEL } from './situation';
import type { Bet } from './types';

const round2 = (n: number) => Math.round(n * 100) / 100;

/** 1 / Σ(1/odds) of the splits (a combination split by its total odds, which is its `odds`). */
export const dutchCombinedOdds = (splits: Pick<Bet, 'odds'>[]): number => 1 / splits.reduce((s, b) => s + 1 / b.odds, 0);

export type SplitPosition = 'lowest' | 'middle' | 'highest';
export const POSITION_LABEL: Record<SplitPosition, string> = { lowest: 'Lowest-odds split', middle: 'Middle splits', highest: 'Highest-odds split' };

/**
 * Each split's position by odds inside its dutch. Splits with equal odds share the lower position they span: [2, 2]
 * are both lowest, [2, 3, 3] is lowest, middle, middle. A two-split dutch has no middle.
 */
export function splitPositions(odds: number[]): SplitPosition[] {
  const sorted = [...odds].sort((a, b) => a - b);
  const n = sorted.length;
  return odds.map((o) => {
    const first = sorted.indexOf(o);
    return first === 0 ? 'lowest' : first === n - 1 ? 'highest' : 'middle';
  });
}

export interface PositionRow {
  key: SplitPosition;
  label: string;
  /** Settled splits in this position (void left out). */
  splits: number;
  hit: number;
  hitRate: number | null;
  averageOdds: number | null;
  /** Net profit of the dutches where a split in this position hit (each dutch once). */
  profitWhenHit: number;
}

export interface DutchStats {
  /** Settled dutches (none pending). */
  settled: number;
  pending: number;
  wagered: number;
  profit: number;
  roi: number | null;
  wins: number;
  losses: number;
  winRate: number | null;
  averageOdds: number | null;
  splitHits: number;
  splitMisses: number;
  splitHitRate: number | null;
  /** BT-367: dutches whose every side won, of the ones whose sides are all in: by the sides' own results, a shot one of them started may still be open. */
  everySide: { won: number; of: number };
  positions: PositionRow[];
  /** A row per number of splits (BT-330); pending dutches count in bets and wagered, as in the page's breakdown table. */
  bySplits: Row[];
  byOdds: Row[];
  /** BT-112: by level (Mini level … Solo level), from the combined odds; pending dutches count as in bySplits. */
  byLevel: Row[];
}

interface Dutch {
  dutchId: string;
  splits: Bet[];
  /** The splits as money counts them: a banked split as its whole shot. */
  money: Bet[];
  outcome: ReturnType<typeof groupOutcome>;
  odds: number;
}

function emptyRow(key: string, label: string): Row & { _settled: number } {
  return { key, label, bets: 0, pending: 0, wagered: 0, settledStake: 0, profit: 0, roi: null, wins: 0, losses: 0, winRate: null, needs: null, _settled: 0 };
}

function addTo(r: Row, d: Dutch) {
  r.bets++;
  const stake = d.money.reduce((s, b) => s + realStake(b), 0);
  r.wagered += stake;
  if (d.outcome === 'pending') {
    r.pending++;
    return;
  }
  r.settledStake += stake;
  r.profit += d.money.reduce((s, b) => s + profit(b), 0);
  if (d.outcome === 'won') r.wins++;
  if (d.outcome === 'lost') r.losses++;
  // BT-71: Σ 1 / combined odds, kept in needs until finish() averages it
  if (d.outcome === 'won' || d.outcome === 'lost') r.needs = (r.needs ?? 0) + 1 / d.odds;
}

function finish(r: Row): Row {
  const { key, label, bets, pending, wins, losses } = r;
  return {
    key,
    label,
    bets,
    pending,
    wins,
    losses,
    wagered: round2(r.wagered),
    settledStake: round2(r.settledStake),
    profit: round2(r.profit),
    roi: r.settledStake > 0 ? r.profit / r.settledStake : null,
    winRate: wins + losses > 0 ? wins / (wins + losses) : null,
    needs: wins + losses > 0 && r.needs != null ? r.needs / (wins + losses) : null,
  };
}

/** Every dutch among the bets: the ones with a row of their own, and the ladders' rungs. */
function dutchGroups(bets: Bet[]): { dutchId: string; bets: Bet[]; rung: boolean }[] {
  return groupRows(bets).flatMap((row): { dutchId: string; bets: Bet[]; rung: boolean }[] => {
    if (row.kind === 'dutch') return [{ dutchId: row.dutchId, bets: row.bets, rung: false }];
    if (row.kind !== 'rollover' || !isLadder(row.bets)) return [];
    return chainLegs(row.bets).flatMap((leg) => (leg.length > 1 ? [{ dutchId: leg[0]!.dutchId!, bets: leg, rung: true }] : []));
  });
}

/** BT-66: each dutch's row in the "By number of splits" and "By combined odds" tables, by dutchId. */
type GroupKey = { key: string; label: string };
export function dutchGroupKeys(bets: Bet[]): Map<string, { splits: GroupKey; odds: GroupKey; level: GroupKey }> {
  const out = new Map<string, { splits: GroupKey; odds: GroupKey; level: GroupKey }>();
  for (const row of dutchGroups(bets)) {
    const sk = String(row.bets.length);
    const combined = dutchCombinedOdds(row.bets);
    const ok = oddsRange(combined);
    const lv = dutchLevel(combined);
    out.set(row.dutchId, { splits: { key: sk, label: `${sk} splits` }, odds: { key: ok, label: ok }, level: { key: lv, label: DUTCH_LEVEL_LABEL[lv] } });
  }
  return out;
}

/** The dutches among the bets, each with its splits as money counts them. */
function dutchesOf(bets: Bet[]): Dutch[] {
  const chains = chainsOf(bets);
  const dutches: Dutch[] = [];
  for (const row of dutchGroups(bets)) {
    // a rung's splits on their own: the win a ladder started from is the ladder's, not theirs
    const money = row.rung ? row.bets.map((b) => (b.fromWin ? { ...b, fromWin: undefined } : b)) : row.bets.map((b) => (b.rolloverId && chains.get(b.rolloverId) ? chainAsBet(chains.get(b.rolloverId)!, bets) : b));
    dutches.push({ dutchId: row.dutchId, splits: row.bets, money, outcome: groupOutcome(money), odds: dutchCombinedOdds(row.bets) });
  }
  return dutches;
}

/** Settled splits that hit and missed (void left out). */
function splitCounts(dutches: Dutch[]): { hits: number; misses: number } {
  let hits = 0;
  let misses = 0;
  for (const d of dutches)
    for (const b of d.splits) {
      const m = splitMark(b);
      if (m === 'hit') hits++;
      else if (m === 'miss') misses++;
    }
  return { hits, misses };
}

/** BT-85: a "By type" row: the breakdown's columns plus average combined odds and splits hit (settled dutches). */
export interface TypeRow extends Row {
  averageOdds: number | null;
  splitHits: number;
  splitMisses: number;
}

/** BT-85: Single player and Multi player dutches, each as the breakdown counts them (pending in bets and wagered). */
export function dutchTypeRows(bets: Bet[], notes: DutchNotes = {}): TypeRow[] {
  const types = dutchTypes(bets, notes);
  const all = dutchesOf(bets);
  return DUTCH_TYPES.flatMap((type) => typeRow(type, DUTCH_TYPE_LABEL[type], all.filter((d) => types.get(d.dutchId) === type)));
}

/** BT-204: pregame and live dutches, counted the same way; a dutch is live when any of its splits is. */
export function dutchSituationRows(bets: Bet[]): TypeRow[] {
  const of = dutchSituations(bets);
  const all = dutchesOf(bets);
  return (['pregame', 'live'] as const).flatMap((s) => typeRow(s, SITUATION_VIEW_LABEL[s], all.filter((d) => of.get(d.dutchId) === s)));
}

/** One line of those tables; none without a dutch. */
function typeRow(key: string, label: string, ds: Dutch[]): TypeRow[] {
  if (!ds.length) return [];
  const r = emptyRow(key, label);
  for (const d of ds) addTo(r, d);
  const settled = ds.filter((d) => d.outcome !== 'pending');
  const c = splitCounts(settled);
  return [{ ...finish(r), averageOdds: settled.length ? settled.reduce((s, d) => s + d.odds, 0) / settled.length : null, splitHits: c.hits, splitMisses: c.misses }];
}

/** BT-85: the bets with only the dutches of one type left in (every other bet kept, so shots still count whole). */
export function onlyDutchType(bets: Bet[], type: DutchType | null, notes: DutchNotes = {}): Bet[] {
  if (!type) return bets;
  const types = dutchTypes(bets, notes);
  return bets.filter((b) => !b.dutchId || types.get(b.dutchId) === type);
}

/** BT-330: the numbers of splits there are dutches with, lowest first, as `onlyDutchSplits` takes them. */
export const splitSizes = (bets: Bet[]): string[] => [...new Set([...dutchGroupKeys(bets).values()].map((k) => k.splits.key))].sort((a, b) => Number(a) - Number(b));

/** BT-330: the same for the dutches of one number of splits ("3"). One placed as a leg of a rollover stays: it is in no dutch figure, and its rollover needs it. */
export function onlyDutchSplits(bets: Bet[], size: string | null): Bet[] {
  if (!size) return bets;
  const keys = dutchGroupKeys(bets);
  return bets.filter((b) => (keys.get(b.dutchId ?? '')?.splits.key ?? size) === size);
}

export function dutchStats(bets: Bet[]): DutchStats {
  const dutches = dutchesOf(bets);

  const all = emptyRow('all', 'All');
  const settled = dutches.filter((d) => d.outcome !== 'pending');
  for (const d of settled) addTo(all, d);
  const total = finish(all);

  let splitHits = 0;
  let splitMisses = 0;
  const pos = new Map<SplitPosition, { splits: number; hit: number; oddsSum: number; profit: number }>();
  for (const d of settled) {
    const marks = d.splits.map(splitMark);
    const places = splitPositions(d.splits.map((b) => b.odds));
    const net = d.money.reduce((s, b) => s + profit(b), 0);
    const hitIn = new Set<SplitPosition>();
    d.splits.forEach((b, i) => {
      const m = marks[i];
      if (m !== 'hit' && m !== 'miss') return;
      if (m === 'hit') splitHits++;
      else splitMisses++;
      const p = places[i]!;
      const r = pos.get(p) ?? { splits: 0, hit: 0, oddsSum: 0, profit: 0 };
      r.splits++;
      r.oddsSum += b.odds;
      if (m === 'hit') {
        r.hit++;
        hitIn.add(p);
      }
      pos.set(p, r);
    });
    for (const p of hitIn) pos.get(p)!.profit += net;
  }
  const positions: PositionRow[] = (['lowest', 'middle', 'highest'] as const)
    .filter((k) => pos.has(k))
    .map((k) => {
      const r = pos.get(k)!;
      return { key: k, label: POSITION_LABEL[k], splits: r.splits, hit: r.hit, hitRate: r.splits ? r.hit / r.splits : null, averageOdds: r.splits ? r.oddsSum / r.splits : null, profitWhenHit: round2(r.profit) };
    });

  const sidesIn = dutches.map((d) => d.splits.map(splitMark)).filter((marks) => !marks.includes('pending'));
  const everySide = { won: sidesIn.filter((marks) => marks.every((m) => m === 'hit')).length, of: sidesIn.length };

  const sizes = new Map<string, Row>();
  const ranges = new Map<string, Row>();
  const levels = new Map<string, Row>();
  for (const d of dutches) {
    const sk = String(d.splits.length);
    if (!sizes.has(sk)) sizes.set(sk, emptyRow(sk, `${sk} splits`));
    addTo(sizes.get(sk)!, d);
    const ok = oddsRange(d.odds);
    if (!ranges.has(ok)) ranges.set(ok, emptyRow(ok, ok));
    addTo(ranges.get(ok)!, d);
    const lv = dutchLevel(d.odds);
    if (!levels.has(lv)) levels.set(lv, emptyRow(lv, DUTCH_LEVEL_LABEL[lv]));
    addTo(levels.get(lv)!, d);
  }
  const oddsOrder = ODDS_RANGES.map((r) => r.label as string);

  return {
    settled: settled.length,
    pending: dutches.length - settled.length,
    wagered: total.settledStake,
    profit: total.profit,
    roi: total.roi,
    wins: total.wins,
    losses: total.losses,
    winRate: total.winRate,
    averageOdds: settled.length ? settled.reduce((s, d) => s + d.odds, 0) / settled.length : null,
    splitHits,
    splitMisses,
    splitHitRate: splitHits + splitMisses ? splitHits / (splitHits + splitMisses) : null,
    everySide,
    positions,
    bySplits: [...sizes.values()].map(finish).sort((a, b) => Number(a.key) - Number(b.key)),
    byOdds: [...ranges.values()].map(finish).sort((a, b) => oddsOrder.indexOf(a.key) - oddsOrder.indexOf(b.key)),
    byLevel: [...levels.values()].map(finish).sort((a, b) => DUTCH_LEVELS.indexOf(a.key as never) - DUTCH_LEVELS.indexOf(b.key as never)),
  };
}
