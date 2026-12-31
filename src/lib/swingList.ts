// BT-221: the swing list: what the most money ever hung on, every bet on one player's (or team's) stat in one game together. Pure;
// src/components/SwingList.tsx draws it, and the label on the rows of the Bets table.
//
// A pick, and its money in one bet, are what "Biggest swings" says they are (src/lib/bigSwings.ts); here a bet still open
// has a size too: what it makes with the pick in, its other legs won, against what it loses with it out. BT-341: every line on
// that stat is the same swing ("Maxey 2 4q pts", "Maxey 4 4q pts"), overs and unders apart, since they go opposite ways: its size
// is all of them in against all of them out. Always over every bet there is, one kind of money at a time.

import { knownLegResults } from './actuals';
import { byGame, flipped, isWon, readLeg, sidesOf, type Found } from './bigSwings';
import { whoId } from './marketRecord';
import { ownProfit } from './money';
import type { SameNames } from './sameNames';
import { type NameCasing } from './tidy';
import { MONEY, type Bet, type Money, type Result } from './types';
import { asUnitBets } from './units';

/** How many are on the list. */
export const TOP = 10;

export interface ListedBet {
  bet: Bet;
  size: number;
}

export interface ListedSwing {
  key: string;
  /** On the list, 1 up; an open one: where it would stand among the settled ones. */
  rank: number;
  /** Any of its bets is still to be settled. */
  open: boolean;
  /** How it came out; null while no settled bet says it, or when some of its lines won and some lost. */
  won: boolean | null;
  /** Some of its lines won and some lost. */
  mixed: boolean;
  player: string;
  label: string;
  game: string;
  sport: string;
  date: string;
  /** What its bets can still make at best and at worst: once all are settled, both are what they made. */
  best: number;
  worst: number;
  /** What its bets make with every line in, and with every one out; `size` is all that is between them. */
  hit: number;
  miss: number;
  size: number;
  /** Biggest first. */
  bets: ListedBet[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** What a bet makes with these legs in and with them out; null when they do not decide it. */
function bothWays(b: Bet, legs: Result[], at: number[]): { hit: number; miss: number } | null {
  const as = (result: Result) => ownProfit({ ...b, result });
  if (b.result === 'pending') {
    // lost on another leg already: it is lost either way
    if (legs.some((r, i) => !at.includes(i) && (r === 'lost' || r === 'half-lost'))) return null;
    return { hit: as('won'), miss: as('lost') };
  }
  if (at.length > 1) {
    // two lines of the stat in one bet: all of them in, or all out
    const clean = legs.every((r, i) => (at.includes(i) ? r !== 'pending' : r === 'won' || r === 'void'));
    return clean && (b.result === 'won' || b.result === 'lost') ? { hit: as('won'), miss: as('lost') } : null;
  }
  const other = flipped(b, legs, at);
  if (!other) return null;
  return isWon(legs[at[0]!]!) ? { hit: ownProfit(b), miss: as(other) } : { hit: as(other), miss: ownProfit(b) };
}

interface Part extends Found {
  hit: number;
  miss: number;
}

/**
 * The list, biggest first: the first ten settled swings, and the open ones that would be among them. `bets`: every bet of
 * ONE kind of money, on one scale (`asUnitBets`); `all`: every bet, to read whole dutches with.
 */
export function swingList(bets: Bet[], all: Bet[], teams: Map<string, string>, names: NameCasing = new Map(), same: SameNames = {}): ListedSwing[] {
  const dutches = new Map<string, Bet[]>();
  for (const b of all) if (b.dutchId) dutches.set(b.dutchId, [...(dutches.get(b.dutchId) ?? []), b]);
  const sides = sidesOf(all);
  // a player's or team's bets of a day
  const days = new Map<string, Part[]>();
  for (const b of bets) {
    if (b.result === 'void' || b.result === 'cash-out') continue;
    const results = b.type === 'solo' ? [b.result] : knownLegResults(b, b.dutchId ? dutches.get(b.dutchId) : []);
    const at = new Map<string, { said: Found['said']; legs: number[] }>();
    b.legs.forEach((l, i) => {
      if (results[i] === 'void') return;
      const said = readLeg(b, l, results[i]!, teams, sides, names);
      if (!said) return;
      const joined = same[whoId(l.sport, said.who.key)];
      if (joined) said.who = { ...said.who, key: joined.slice(joined.indexOf('|') + 1) };
      const k = `${said.who.key}|${stackOf(said)}`;
      at.set(k, { said, legs: [...(at.get(k)?.legs ?? []), i] });
    });
    for (const { said, legs } of at.values()) {
      const both = bothWays(b, results, legs);
      if (!both || both.hit === both.miss) continue;
      const k = `${said.who.key}|${b.gameDate || b.placedDate}`;
      days.set(k, [...(days.get(k) ?? []), { said, won: legs.every((i) => isWon(results[i]!)), bet: b, swing: both.hit - both.miss, ...both }]);
    }
  }
  const swings = [...days].flatMap(([day, found]) =>
    byGame(found, teams).flatMap((game, g) => {
      const picks = new Map<string, Part[]>();
      for (const f of game) picks.set(stackOf(f.said), [...(picks.get(stackOf(f.said)) ?? []), f]);
      return [...picks].map(([pick, of]) => swingOf(`${day}|${g}|${pick}`, of, game));
    }),
  );
  swings.sort((a, b) => b.size - a.size || b.date.localeCompare(a.date) || a.key.localeCompare(b.key));
  const settled = swings.filter((s) => !s.open);
  return swings
    .map((s) => ({ ...s, rank: 1 + (s.open ? settled.filter((x) => x.size > s.size).length : settled.indexOf(s)) }))
    .filter((s) => s.rank <= TOP);
}

/** The stat, and over or under; what names no stat is by its own words. */
const stackOf = (said: Found['said']) => (said.stat ? `${said.stat}|${said.line.side}` : said.pick);

/** "4 4q pts / 2 4q pts", the biggest first. */
function labelOf(of: Part[]): string {
  const sizes = new Map<string, number>();
  for (const f of of) sizes.set(f.said.label, (sizes.get(f.said.label) ?? 0) + f.swing);
  const all = [...sizes].sort(([, a], [, b]) => b - a).map(([l]) => l);
  return all.length > 3 ? `${all.slice(0, 3).join(' / ')} +${all.length - 3}` : all.join(' / ');
}

function swingOf(key: string, of: Part[], game: Part[]): ListedSwing {
  const { said, bet } = of[0]!;
  const sum = (pick: (f: Part) => number) => round2(of.reduce((s, f) => s + pick(f), 0));
  const over = of.filter((f) => f.bet.result !== 'pending');
  const mixed = over.some((f) => f.won) && over.some((f) => !f.won);
  const made = (f: Part) => (f.bet.result === 'pending' ? null : f.won ? f.hit : f.miss);
  return {
    key,
    rank: 0,
    open: of.some((f) => f.bet.result === 'pending'),
    won: over.length && !mixed ? over[0]!.won : null,
    mixed,
    player: said.who.name,
    label: labelOf(of),
    game: game.map((f) => f.said.game).find(Boolean) ?? '',
    sport: said.sport,
    date: bet.gameDate || bet.placedDate,
    best: sum((f) => made(f) ?? f.hit),
    worst: sum((f) => made(f) ?? f.miss),
    hit: sum((f) => f.hit),
    miss: sum((f) => f.miss),
    size: sum((f) => f.swing),
    bets: of.map((f) => ({ bet: f.bet, size: round2(f.swing) })).sort((a, b) => b.size - a.size),
  };
}

export interface MoneySwings {
  money: Money;
  /** What 1u is in the amounts; null: they are money. */
  per: number | null;
  swings: ListedSwing[];
}

/** One list per kind of money, in units when all its bets have a unit size. */
export const swingLists = (all: Bet[], teams: Map<string, string>, names?: NameCasing, same?: SameNames): MoneySwings[] =>
  MONEY.flatMap((money) => {
    const mine = all.filter((b) => b.money === money);
    const units = asUnitBets(mine);
    const swings = swingList(units?.bets ?? mine, all, teams, names, same);
    return swings.length ? [{ money, per: units?.per ?? null, swings }] : [];
  });

/** Each bet's swings on the list, best place first. */
export function swingsByBet(lists: MoneySwings[]): Map<string, ListedSwing[]> {
  const out = new Map<string, ListedSwing[]>();
  for (const s of lists.flatMap((l) => l.swings)) for (const { bet } of s.bets) out.set(bet.id, [...(out.get(bet.id) ?? []), s].sort((a, b) => a.rank - b.rank));
  return out;
}

export const rankText = (s: Pick<ListedSwing, 'rank' | 'open'>) => `${s.open ? 'would rank ' : ''}#${s.rank} on the swing list`;
