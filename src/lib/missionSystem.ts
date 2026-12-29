// BT-306: a mission's system builder: his picks made into the mission's combinations, each with its odds and its stake, and
// each one checked against the mission's own rule as the bet it would be saved as. Pure; src/components/MissionBuilder.tsx
// draws it.

import type { copyLegs } from './copyBet';
import { formatDate } from './dates';
import { formToBet, legsOdds, newForm, type LegForm } from './form';
import { leagueMark } from './league';
import { comboKey, MAX_PICKS, SYSTEM_LABEL, SYSTEMS, type BuildDraft, type MissionPick, type System } from './missionBuild';
import { amountMoney, betCount, missReasons, type Mission } from './missions';
import { formatOdds, oddsFromText, winReturn } from './money';
import type { Bet, BetInput } from './types';

/** What `POST /api/bets` takes at once. */
export const MAX_BETS = 50;
const MAX_ANCHORS = 3;

const typed = (p: MissionPick) => [p.game, p.market, p.selection, p.odds].some((x) => x.trim());
/** The rows with something in them (the sport and tier alone are not a pick). */
export const typedPicks = (picks: MissionPick[]) => picks.filter(typed);

/**
 * A logged or planned bet's legs copied into the rows: the empty ones first (each keeps the tier chosen on it), then new
 * ones at the end; no other row changes. Null when they do not all fit.
 */
export function withCopiedPicks(picks: MissionPick[], legs: ReturnType<typeof copyLegs>, newId: () => string): MissionPick[] | null {
  const left = [...legs];
  const fill = (row: MissionPick): MissionPick => {
    const l = left.shift()!;
    return { id: row.id, tier: row.tier, sport: l.sport || row.sport, ...leagueMark(l.league), game: l.game ?? '', market: l.market ?? '', selection: l.selection, odds: formatOdds(l.odds) };
  };
  const rows = picks.map((p) => (left.length && !typed(p) ? fill(p) : p));
  while (left.length) rows.push(fill({ id: newId(), tier: '', sport: rows.at(-1)?.sport ?? '', game: '', market: '', selection: '', odds: '' }));
  return rows.length > MAX_PICKS ? null : rows;
}

/** What is still missing in the picks; '' when they are ready. */
export function picksMissing(picks: MissionPick[]): string {
  const mine = typedPicks(picks);
  for (const p of mine) {
    const name = p.selection.trim() || `Pick ${picks.indexOf(p) + 1}`;
    if (!p.selection.trim()) return `${name}: type its selection`;
    if (oddsFromText(p.odds) == null) return `${name}: type its odds`;
  }
  return mine.length < 2 ? 'Type two picks or more' : '';
}

const choose = (n: number, k: number) => Array.from({ length: k }, (_, i) => (n - i) / (i + 1)).reduce((a, b) => a * b, 1);

/** Why these picks make no such system; '' when they do. */
export function noSystem(system: System, picks: MissionPick[]): string {
  const n = picks.length;
  let count = 1;
  if (system === 'anchor') {
    const tops = picks.filter((p) => p.tier === 'major-major').length;
    if (picks.some((p) => !p.tier)) return "choose every pick's tier";
    if (!tops || tops === n) return tops ? 'needs a major' : 'needs a major-major';
    if (tops > MAX_ANCHORS) return `${MAX_ANCHORS} major-majors at most`;
    count = tops * (n - tops);
  } else {
    const size = system === 'triples' ? 3 : 2;
    if (n < size) return `needs ${size} picks`;
    if (system !== 'all-in') count = choose(n, size);
  }
  return count > MAX_BETS ? `${Math.round(count)} bets, ${MAX_BETS} at most` : '';
}

/** The combinations of a system, in the order of the picks; none when `noSystem` says why. */
export function combosOf(system: System, picks: MissionPick[]): MissionPick[][] {
  if (noSystem(system, picks)) return [];
  if (system === 'all-in') return [picks];
  if (system === 'anchor') return picks.filter((p) => p.tier === 'major-major').flatMap((a) => picks.filter((p) => p.tier === 'major').map((b) => [a, b]));
  const pairs = (from: MissionPick[]) => from.flatMap((a, i) => from.slice(i + 1).map((b) => [a, b]));
  return system === 'pairs' ? pairs(picks) : picks.flatMap((a, i) => pairs(picks.slice(i + 1)).map((two) => [a, ...two]));
}

/** An amount split by these weights, to the cent and adding up to it exactly: what rounding leaves over goes on the largest, a cent each. */
export function splitAmount(amount: number, weights: number[]): number[] {
  const total = Math.round(amount * 100);
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!(total > 0) || !(sum > 0)) return weights.map(() => 0);
  const cents = weights.map((w) => Math.round((total * w) / sum));
  const order = cents.map((_, i) => i).sort((a, b) => cents[b]! - cents[a]!);
  const left = total - cents.reduce((a, b) => a + b, 0);
  for (let i = 0; i < Math.abs(left); i++) cents[order[i % order.length]!]! += Math.sign(left);
  return cents.map((c) => c / 100);
}

export interface SystemBet {
  key: string;
  picks: MissionPick[];
  /** Null: the price typed does not read. */
  odds: number | null;
  /** The legs multiplied, no price typed over it. */
  estimated: boolean;
  estimate: number;
  stake: number;
  pays: number;
  gameDate: string;
  /** Why the mission would not count it; [] = it does. */
  misses: string[];
  /** The bet as it is saved, its source and tick aside; null: it cannot be. */
  input: BetInput | null;
}

export interface BuiltSystem {
  system: System;
  /** Why the picks do not make it; '' = they do. */
  none: string;
  bets: SystemBet[];
}

export interface BuildOf {
  mission: Mission;
  draft: BuildDraft;
  /** The amount to split. */
  amount: number;
  today: string;
  /** The Game date of a bet on these picks. */
  dayOf(picks: MissionPick[]): string;
}

const legOf = (p: MissionPick): LegForm => ({ sport: p.sport, game: p.game, market: p.market, selection: p.selection, odds: p.odds, result: 'pending', actual: '', league: p.league });

/** A system made and priced. The picks must be complete (`picksMissing`). */
export function buildSystem(system: System, { mission, draft, amount, today, dayOf }: BuildOf): BuiltSystem {
  const picks = typedPicks(draft.picks);
  const money = amountMoney(mission);
  const rows = combosOf(system, picks).map((combo) => {
    const key = comboKey(combo);
    const estimate = legsOdds(combo.map(legOf)) ?? 0;
    const price = draft.prices[key];
    return { key, combo, estimate, estimated: price === undefined, odds: price === undefined ? estimate : oddsFromText(price) };
  });
  // the same payout is stake × what a win pays back per unit: the odds, or on bonus money the odds less the stake
  const stakes = splitAmount(amount, rows.map((r) => (draft.sameStake ? 1 : 1 / payRate(r.odds ?? r.estimate, money))));
  const bets = rows.map(({ key, combo, estimate, estimated, odds }, i): SystemBet => {
    const stake = stakes[i]!;
    const gameDate = dayOf(combo);
    const base = { key, picks: combo, odds, estimated, estimate, stake, gameDate };
    if (odds == null) return { ...base, pays: 0, misses: ['odds cannot be read'], input: null };
    if (!(stake > 0)) return { ...base, pays: 0, misses: ['no stake'], input: null };
    const form = newForm({ book: mission.book, sport: '', situation: draft.situation, type: 'combination', money }, today);
    const v = formToBet({ ...form, gameDate: formatDate(gameDate), stake: '1', odds: '2', legs: combo.map(legOf) }, today);
    if (!v.ok) return { ...base, pays: 0, misses: [v.error], input: null };
    const input: BetInput = { ...v.value, stake, odds };
    return { ...base, pays: winReturn({ stake, odds, money }), misses: missReasons(mission, input as Bet), input };
  });
  return { system, none: noSystem(system, picks), bets };
}

const payRate = (odds: number, money: Bet['money']) => (money === 'bonus' ? odds - 1 : odds);

/** Why a system cannot be taken or logged, in a few words: "3 of 8 under odds 3.00", "stakes under R$ 10,00"; '' when every bet counts. */
export function whyNot(b: BuiltSystem): string {
  if (b.none) return b.none;
  const by = new Map<string, number>();
  for (const x of b.bets) for (const why of x.misses) by.set(why, (by.get(why) ?? 0) + 1);
  return [...by].map(([why, n]) => (n < b.bets.length ? `${n} of ${b.bets.length} ${why}` : b.bets.length > 1 ? why.replace(/^with a (stake|selection) /, '$1s ') : why)).join(' · ');
}

export interface SystemFigures {
  /** The smallest and the largest stake, and what a winning bet pays. */
  stakes: [number, number];
  pays: [number, number];
  /** What comes back when every pick wins. */
  all: number;
  /** What comes back when one pick loses and every other wins: the pick that costs the most. */
  oneLost: number;
  worst: MissionPick;
}

/** BT-307: what a system does with the amount, from its bets as they are priced; null when it makes none. */
export function systemFigures(b: BuiltSystem): SystemFigures | null {
  if (!b.bets.length) return null;
  const back = (bets: SystemBet[]) => Math.round(bets.reduce((s, x) => s + x.pays * 100, 0)) / 100;
  const range = (ns: number[]): [number, number] => [Math.min(...ns), Math.max(...ns)];
  const without = [...new Set(b.bets.flatMap((x) => x.picks))].map((pick) => ({ pick, left: back(b.bets.filter((x) => !x.picks.includes(pick))) }));
  const worst = without.reduce((a, x) => (x.left < a.left ? x : a));
  return { stakes: range(b.bets.map((x) => x.stake)), pays: range(b.bets.map((x) => x.pays)), all: back(b.bets), oneLost: worst.left, worst: worst.pick };
}

/** The bets logged for a mission, by system: what its card says. A bet deleted since is simply not there. */
export function systemBets<B extends Bet>(mission: Pick<Mission, 'id'>, bets: B[]): { system: System; bets: B[] }[] {
  // the app's bets are newest first: here in the order the system made them
  const mine = bets.filter((b) => b.source?.kind === 'mission' && b.source.mission === mission.id).reverse();
  return SYSTEMS.map((system) => ({ system, bets: mine.filter((b) => b.source?.kind === 'mission' && b.source.system === system) })).filter((x) => x.bets.length);
}

/** "Anchor · 8 bets". */
export const systemText = (system: System, bets: Bet[] | number): string => {
  const n = typeof bets === 'number' ? bets : betCount(bets);
  return `${SYSTEM_LABEL[system]} · ${n} ${n === 1 ? 'bet' : 'bets'}`;
};
