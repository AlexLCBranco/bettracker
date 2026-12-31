// BT-173: what banking did, to judge the 1.80 line. One banked win = one shot (a rollover, never a ladder): its first leg,
// and what became of it. A win banked from a dutch is the whole dutch (BT-39): its odds, and its lost splits in the money.
// Only shots that are over are in the figures; nothing is guessed about a win that was never rolled.

import { legValue } from './analytics';
import { dutchSummary, groupOutcome, groupRows, type GroupOutcome } from './dutch';
import { ownProfit, paidByBonus } from './money';
import { formatPercent } from './stats';
import { bankedMade, chainLegs, chainsOf, chainSummary, chainTotalOdds, collapseRollovers, firstFactor, isLadder, legReturned, legStake, SHOT_TARGET, TIERS } from './rollover';
import type { Bet, Money, Result } from './types';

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
  /** net − kept: above 0, rolling paid. */
  diff: number;
  /** BT-206: the average odds the wins were rolled onto, and the win rate those needed (the average of 1 / odds), over the won and the lost; null with neither. */
  nextOdds: number | null;
  needed: number | null;
  /** BT-206: had each win been kept and the same next bets made with 1 unit each; null when the unit size of one of them is not known. */
  flat: number | null;
  /** flat − net: above 0, that way made more. */
  flatDiff: number | null;
  /** The rollovers counted, lost ones first, the ones rolling cost most on top. */
  shots: BankShot[];
}

/** One bet a win was rolled onto (a dutch is one, at its combined odds). */
export interface NextBet {
  bets: Bet[];
  odds: number;
  result: Result | GroupOutcome;
}

/** BT-206: one rollover that is over. */
export interface BankShot {
  rolloverId: string;
  /** The first bet: one bet, or every split of the dutch it was. */
  first: Bet[];
  next: NextBet[];
  state: 'won' | 'lost' | 'even';
  odds: number;
  /** Its next bets' odds multiplied; null when every one of them was void. */
  nextOdds: number | null;
  net: number;
  kept: number;
  diff: number;
  flat: number | null;
  flatDiff: number | null;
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
  /** BT-206: what the waiting ones have made so far, per kind of money: the Net header's "Banked, still riding" (`bankedMade`). */
  waitingMade: { money: Money; made: number }[];
}

/** 1 unit of a kind of money; null when it is not known. */
export type UnitOf = (m: Money) => number | null;

interface Banked extends Omit<BankShot, 'state' | 'diff' | 'flatDiff'> {
  sport: { key: string; label: string };
  state: 'waiting' | 'playing' | BankShot['state'];
  chain: Bet[];
}

/** What a leg made for each unit staked on it: a dutch one side won clean pays its combined odds, anything else what it really returned. */
function perStake(leg: Bet[], odds: number): number {
  const clean = leg.length > 1 && leg.filter((b) => b.result === 'won').length === 1 && leg.every((b) => b.result === 'won' || b.result === 'lost');
  if (clean) return odds - 1;
  const stake = leg.reduce((t, b) => t + b.stake, 0);
  return stake > 0 ? leg.reduce((t, b) => t + ownProfit(b), 0) / stake : 0;
}

/** Every banked win of the bets, with what became of it. */
function bankedWins(bets: Bet[], unitOf: UnitOf): Banked[] {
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
    // not a win (a chain whose first bet was taken out of it); one still waiting is money banked, as in the Net header
    if (Math.round(kept * 100) <= 0 && state !== 'waiting') continue;
    const next = legs.slice(1).map((leg): NextBet => ({ bets: leg, odds: chainTotalOdds(leg), result: leg.length > 1 ? groupOutcome(leg) : leg[0]!.result }));
    const unit = unitOf(first[0]!.money);
    out.push({
      rolloverId: first[0]!.rolloverId!,
      chain,
      first: first.length === 1 && first[0]!.dutchId ? bets.filter((b) => b.dutchId === first[0]!.dutchId) : first,
      next,
      nextOdds: next.every((n) => n.bets.every((b) => b.result === 'void')) ? null : next.reduce((p, n) => p * n.odds, 1),
      flat: unit ? kept + next.reduce((t, n) => t + unit * perStake(n.bets, n.odds), 0) : null,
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
  const flat = all.some((b) => b.flat == null) ? null : sum((b) => b.flat!);
  // over the same rollovers as the conversion, so the two can be held against each other
  const onto = all.flatMap((b) => (b.state !== 'even' && b.nextOdds != null ? [b.nextOdds] : []));
  const mean = (list: number[]) => (list.length ? list.reduce((t, n) => t + n, 0) / list.length : null);
  const shots = all.map(({ sport: _s, chain: _c, ...b }): BankShot => {
    void [_s, _c];
    const [n, k, f] = [round2(b.net), round2(b.kept), b.flat == null ? null : round2(b.flat)];
    return { ...b, state: b.state as BankShot['state'], net: n, kept: k, diff: round2(n - k), flat: f, flatDiff: f == null ? null : round2(f - n) };
  });
  const rank = { lost: 0, even: 1, won: 2 };
  return {
    key,
    label,
    banked: all.length,
    won,
    lost,
    conversion: won + lost ? won / (won + lost) : null,
    net,
    kept,
    diff: round2(net - kept),
    nextOdds: mean(onto),
    needed: mean(onto.map((o) => 1 / o)),
    flat,
    flatDiff: flat == null ? null : round2(flat - net),
    shots: shots.sort((a, b) => rank[a.state] - rank[b.state] || a.diff - b.diff),
  };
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
    if (of.some((b) => b.rolloverId || b.ladder || paidByBonus(b))) continue;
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
  const waiting = banked.filter((b) => b.state === 'waiting');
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
    waiting: waiting.length,
    waitingMade: (['real', 'bonus', 'hypothetical'] as const).flatMap((money) => {
      const on = waiting.filter((b) => b.chain[0]!.money === money).flatMap((b) => b.chain);
      return on.length ? [{ money, made: round2(bankedMade(on).made) }] : [];
    }),
    playing: banked.filter((b) => b.state === 'playing').length,
  };
}

/** All the banked wins, then one block per sport (most banked first); with one sport only, just the first. */
export function bankingReport(bets: Bet[], unitOf: UnitOf = () => null): BankBlock[] {
  const banked = bankedWins(bets, unitOf);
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

// ---- BT-206: the same figures in words. `fmt` writes an amount as the page does. ----

type Say = (n: number, signed?: boolean) => string;

/** "wins at 1.33–1.50", "wins under 1.10". */
const winsAt = (label: string) => `wins ${label.replace(/ \(.*\)$/, '').replace(/^(?!Under)/, 'at ').replace(/^Under/, 'under')}`;

/** Did rolling pay, and where it came from when one range made most of it; null with no rollover that is over. */
export function bankVerdict(b: Pick<BankBlock, 'rows' | 'total'>, fmt: Say): string | null {
  const { banked, diff } = b.total;
  if (!banked) return null;
  if (!diff) return 'Rolling made the same as stopping would have.';
  const paid = diff > 0;
  const said = `Rolling ${paid ? 'paid' : 'cost'} you ${fmt(Math.abs(diff))} compared with stopping.`;
  const played = b.rows.filter((r) => r.banked);
  const top = played.reduce((a, r) => (Math.abs(r.diff) > Math.abs(a.diff) ? r : a));
  const share = top.diff / diff;
  if (played.length === 1) return `${said} All of it came from ${winsAt(top.label)}.`;
  // it made more than the whole: the other ranges went the other way
  if (share > 1.2) return `${said} The ${winsAt(top.label)} alone ${paid ? 'paid' : 'cost'} ${fmt(Math.abs(top.diff))}; the others ${paid ? 'cost some of it' : 'paid some of it back'}.`;
  if (share >= 0.8) return `${said} Almost all of it came from ${winsAt(top.label)}.`;
  if (share >= 0.5) return `${said} Most of it came from ${winsAt(top.label)}.`;
  return said;
}

/** One line moved, in words; `record`: how the bets at the odds in between did, when what rolling them would have made cannot be known. */
export function lineText(l: LineRow, now: number, fmt: Say): { text: string; record?: string } {
  const at = `Line at ${l.line.toFixed(2)}`;
  const x = l.notRolled;
  if (x)
    return {
      text: `${at}: can't tell. You never rolled your ${x.wins} ${x.wins === 1 ? 'win' : 'wins'} at ${x.from.toFixed(2)}–${x.to.toFixed(2)}.`,
      record: `Bets at those odds won ${formatPercent(x.winRate)} (${x.wins}W/${x.losses}L).`,
    };
  if (l.now) return { text: `${at} (now): ${fmt(l.net!, true)}` };
  const more = round2(l.net! - now);
  return { text: `${at}: you'd have ${fmt(l.net!, true)} (${more ? `${fmt(Math.abs(more))} ${more > 0 ? 'more' : 'less'}` : 'the same'})` };
}
