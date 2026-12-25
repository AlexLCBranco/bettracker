// BT-221: the swing list: the picks the most money ever hung on, every bet on one pick in one game together. Pure;
// src/components/SwingList.tsx draws it, and the label on the rows of the Bets table.
//
// A pick, and its money in one bet, are what "Biggest swings" says they are (src/lib/bigSwings.ts); here a bet still open
// has a size too: what it makes with the pick in, its other legs won, against what it loses with it out. Another line is
// another pick. Always over every bet there is, one kind of money at a time.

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
  /** How the pick came out; null while no settled bet says it. */
  won: boolean | null;
  player: string;
  label: string;
  game: string;
  sport: string;
  date: string;
  /** What its bets make with the pick in, and with it out; `size` is all that is between them. */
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
      const k = `${said.who.key}|${said.pick}`;
      at.set(k, { said, legs: [...(at.get(k)?.legs ?? []), i] });
    });
    for (const { said, legs } of at.values()) {
      const both = bothWays(b, results, legs);
      if (!both || both.hit === both.miss) continue;
      const k = `${said.who.key}|${b.gameDate || b.placedDate}`;
      days.set(k, [...(days.get(k) ?? []), { said, won: isWon(results[legs[0]!]!), bet: b, swing: both.hit - both.miss, ...both }]);
    }
  }
  const swings = [...days].flatMap(([day, found]) =>
    byGame(found, teams).flatMap((game, g) => {
      const picks = new Map<string, Part[]>();
      for (const f of game) picks.set(f.said.pick, [...(picks.get(f.said.pick) ?? []), f]);
      return [...picks].map(([pick, of]) => swingOf(`${day}|${g}|${pick}`, of, game));
    }),
  );
  swings.sort((a, b) => b.size - a.size || b.date.localeCompare(a.date) || a.key.localeCompare(b.key));
  const settled = swings.filter((s) => !s.open);
  return swings
    .map((s) => ({ ...s, rank: 1 + (s.open ? settled.filter((x) => x.size > s.size).length : settled.indexOf(s)) }))
    .filter((s) => s.rank <= TOP);
}

function swingOf(key: string, of: Part[], game: Part[]): ListedSwing {
  const { said, bet } = of[0]!;
  const sum = (pick: (f: Part) => number) => round2(of.reduce((s, f) => s + pick(f), 0));
  const over = of.find((f) => f.bet.result !== 'pending');
  return {
    key,
    rank: 0,
    open: of.some((f) => f.bet.result === 'pending'),
    won: over ? over.won : null,
    player: said.who.name,
    label: said.label,
    game: game.map((f) => f.said.game).find(Boolean) ?? '',
    sport: said.sport,
    date: bet.gameDate || bet.placedDate,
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
