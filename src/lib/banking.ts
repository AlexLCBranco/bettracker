// BT-173: what banking did, to judge the 1.80 line. One banked win = one shot (a rollover, never a ladder): its first leg,
// and what became of it. A win banked from a dutch is the whole dutch (BT-39): its odds, and its lost splits in the money.
// Only shots that are over are in the figures; nothing is guessed about a win that was never rolled.

import { legValue } from './analytics';
import { dutchSummary, groupRows } from './dutch';
import { chainLegs, chainsOf, chainSummary, collapseRollovers, firstFactor, isLadder, legReturned, legStake, SHOT_TARGET, TIERS } from './rollover';
import type { Bet } from './types';

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The odds a win can be banked at, cut finer near the line; one past the line only when something was banked there. */
const CUTS = [0, TIERS[0].min, TIERS[1].min, TIERS[2].min, 1.6, 1.7, SHOT_TARGET] as const;
export const BANK_RANGES = CUTS.map((min, i) => {
  const next = CUTS[i + 1];
  const tier = TIERS.find((t) => t.min === min && (t.name === 'Mini' || t.name === 'Semi'))?.name;
  const label = i === 0 ? `Under ${next!.toFixed(2)}` : next == null ? `${min.toFixed(2)}+` : `${min.toFixed(2)}–${(next - 0.01).toFixed(2)}`;
  return { min, label: tier ? `${label} (${tier})` : label, always: i > 0 && next != null };
});

/** The lines compared: the one in use and one on each side. */
export const LINES = [1.7, SHOT_TARGET, 2] as const;

export interface BankRow {
  key: string;
  label: string;
  banked: number;
  won: number;
  lost: number;
  /** won / (won + lost); null with neither. */
  conversion: number | null;
  /** The net as it happened, and had each win been kept as a plain win. */
  net: number;
  kept: number;
  /** net − kept: above 0, banking paid. */
  diff: number;
}

export interface LineRow {
  line: number;
  now: boolean;
  /** The same bets' net with the line here; null when it cannot be known (`notRolled`). */
  net: number | null;
  /** Wins between the line in use and this one that were never rolled, and the record of every bet at those odds. */
  notRolled?: { wins: number; losses: number; winRate: number; from: number; to: number };
}

export interface BankBlock {
  key: string;
  label: string;
  rows: BankRow[];
  total: BankRow;
  lines: LineRow[];
  /** Banked and waiting for a next bet; and with the next bet still being played. In no other figure. */
  waiting: number;
  playing: number;
}

interface Banked {
  sport: { key: string; label: string };
  state: 'waiting' | 'playing' | 'won' | 'lost' | 'even';
  odds: number;
  net: number;
  kept: number;
}

/** Every banked win of the bets, with what became of it. */
function bankedWins(bets: Bet[]): Banked[] {
  const out: Banked[] = [];
  for (const chain of chainsOf(bets).values()) {
    if (isLadder(chain)) continue;
    const s = chainSummary(chain, bets);
    const legs = chainLegs(chain);
    const first = legs[0]!;
    const state = s.outcome === 'open' ? 'waiting' : s.outcome === 'pending' ? 'playing' : s.outcome;
    // one bet on its own, its bank taken back: never rolled
    if (state !== 'waiting' && legs.length < 2) continue;
    // a dutch one split was banked from: its other splits' stakes are part of the bet
    const others = first.length === 1 ? s.baseStake - s.stake : 0;
    // a dutch placed as one leg put in all its stakes, the chain's own figure only its first bet's
    const own = first.length === 1 ? s.stake : legStake(first);
    const kept = legReturned(first) - own - others;
    // not a win (a chain whose first bet was taken out of it)
    if (Math.round(kept * 100) <= 0) continue;
    out.push({
      sport: legValue(collapseRollovers(chain)[0]!, 'sport'),
      state,
      odds: round2(first.length === 1 ? firstFactor(first[0]!, bets) : legReturned(first) / own),
      net: s.profit - (own - s.stake) - others,
      kept,
    });
  }
  return out;
}

function row(key: string, label: string, all: Banked[]): BankRow {
  const sum = (f: (b: Banked) => number) => round2(all.reduce((t, b) => t + f(b), 0));
  const won = all.filter((b) => b.state === 'won').length;
  const lost = all.filter((b) => b.state === 'lost').length;
  const [net, kept] = [sum((b) => b.net), sum((b) => b.kept)];
  return { key, label, banked: all.length, won, lost, conversion: won + lost ? won / (won + lost) : null, net, kept, diff: round2(net - kept) };
}

interface Unrolled {
  sport: string;
  odds: number;
  won: boolean;
}

/** The bets won or lost on their own that could have been banked (no bonus, ladder or rollover); a dutch is one, at its combined odds. */
function neverRolled(bets: Bet[]): Unrolled[] {
  const out: Unrolled[] = [];
  for (const r of groupRows(bets)) {
    if (r.kind === 'rollover') continue;
    const of = r.kind === 'bet' ? [r.bet] : r.bets;
    if (of.some((b) => b.rolloverId || b.ladder || b.money === 'bonus')) continue;
    const d = r.kind === 'dutch' ? dutchSummary(of) : null;
    const outcome = d ? d.outcome : of[0]!.result;
    if (outcome !== 'won' && outcome !== 'lost') continue;
    out.push({ sport: legValue({ ...of[0]!, legs: of.flatMap((b) => b.legs) }, 'sport').key, odds: round2(d ? d.combinedOdds : of[0]!.odds), won: outcome === 'won' });
  }
  return out;
}

function lineRow(line: number, over: Banked[], unrolled: Unrolled[]): LineRow {
  const now = line === SHOT_TARGET;
  const between = line > SHOT_TARGET ? unrolled.filter((b) => b.odds >= SHOT_TARGET && b.odds < line) : [];
  const wins = between.filter((b) => b.won).length;
  // a win that was never rolled has no next bet: what it would have become is not known, so neither is this net
  if (wins) return { line, now, net: null, notRolled: { wins, losses: between.length - wins, winRate: wins / between.length, from: SHOT_TARGET, to: round2(line - 0.01) } };
  return { line, now, net: round2(over.reduce((t, b) => t + (b.odds >= line ? b.kept : b.net), 0)) };
}

function block(key: string, label: string, banked: Banked[], unrolled: Unrolled[]): BankBlock {
  const over = banked.filter((b) => b.state !== 'waiting' && b.state !== 'playing');
  const rows = BANK_RANGES.flatMap((r, i) => {
    const to = BANK_RANGES[i + 1]?.min ?? Infinity;
    const x = row(r.label, r.label, over.filter((b) => b.odds >= r.min && b.odds < to));
    return x.banked || r.always ? [x] : [];
  });
  return {
    key,
    label,
    rows,
    total: row('total', 'Total', over),
    lines: LINES.map((l) => lineRow(l, over, unrolled)),
    waiting: banked.filter((b) => b.state === 'waiting').length,
    playing: banked.filter((b) => b.state === 'playing').length,
  };
}

/** All the banked wins, then one block per sport (most banked first); with one sport only, just the first. */
export function bankingReport(bets: Bet[]): BankBlock[] {
  const banked = bankedWins(bets);
  if (!banked.length) return [];
  const unrolled = neverRolled(bets);
  const sports = new Map<string, { label: string; banked: Banked[] }>();
  for (const b of banked) {
    const s = sports.get(b.sport.key);
    if (s) s.banked.push(b);
    else sports.set(b.sport.key, { label: b.sport.label, banked: [b] });
  }
  const bySport = [...sports].sort((a, b) => b[1].banked.length - a[1].banked.length);
  return [
    block('all', bySport.length > 1 ? 'All sports' : bySport[0]![1].label, banked, bySport.length > 1 ? unrolled : unrolled.filter((u) => u.sport === bySport[0]![0])),
    ...(bySport.length > 1 ? bySport.map(([key, s]) => block(key, s.label, s.banked, unrolled.filter((u) => u.sport === key))) : []),
  ];
}
