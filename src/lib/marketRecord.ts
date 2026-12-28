// BT-178: under a bet's notes in the rail: how he has done so far on each market the bet is on, and on the player or team
// it names. Pure; src/components/MarketRecord.tsx draws it, from the bets already on the page.
//
// A bet is on a market when every leg of it is, and counts as in Analytics (a dutch once, a rollover once; BT-251: a ladder's
// money is in the net, the ladder in no count). The
// open bet is left out with its whole dutch, chain or split shot. Kinds of money are never added together.

import { legValue } from './analytics';
import { teamOf } from './boxScore';
import { chainDutchIds, countBets, groupOutcome, rowBets, wonRungs, type BetRow } from './dutch';
import { playerOf } from './dutchName';
import { profit, profitMoney } from './money';
import { normalize } from './normalize';
import { collapseRollovers } from './rollover';
import type { SameNames } from './sameNames';
import { gameTeams, isFootball, splitGames, tidyText, type NameCasing } from './tidy';
import { betTone, groupTone, type Tone } from './tone';
import { MONEY, type Bet, type Leg, type Money } from './types';
import { asUnitBets } from './units';

const round2 = (n: number) => Math.round(n * 100) / 100;

/** How many of the newest bets are drawn as squares. */
export const LAST = 5;

export interface PastBet {
  /** Its row in the Bets table ("bet:…", "dutch:…", "rollover:…"). */
  key: string;
  tone: Tone;
  name: string;
  /** A dutch's: its splits' combined. */
  odds: number;
  date: string;
}

export interface RecordNet {
  money: Money;
  /** The money the profit is in: a bonus bet's is real. */
  paid: Money;
  profit: number;
  /** In units, when every bet of this money has a unit size. */
  units: number | null;
}

export interface MarketRecord {
  key: string;
  kind: 'market' | 'subject';
  /** BT-209: a player's or team's own page (src/lib/who.ts). */
  who?: string;
  /** "MORE ASS · NBA". */
  label: string;
  /** Settled bets, a dutch or a rollover counted once; no ladder. */
  bets: number;
  wins: number;
  losses: number;
  winRate: number | null;
  net: RecordNet[];
  /** Newest first. */
  last: PastBet[];
  /** With no settled bet: this one is the first on the market. False: there are others, not settled, in a combination or in a money not shown. */
  first: boolean;
  /** BT-275: the bets on it, and every bet they were picked from: what a click on the line lists (`recordBehind`, src/lib/who.ts). */
  on: Bet[];
  raw: Bet[];
}

/** Words that open a pick or follow a name in it, and are no part of a name. */
const NOT_NAMES = new Set(['more', 'less', 'total', 'totals', 'game', 'match', 'both', 'any', 'either', 'draw', 'tie', 'btts', 'team', 'first', 'last', 'race', 'the', 'live', 'win', 'wins', 'w']);

/**
 * The player or team a leg is about: a side of its own game, an NBA team however it is written, or the name before the
 * line ("Jenkins 6 ass"). Null when it names none ("over 220.5").
 */
export function subjectOf(leg: Pick<Leg, 'selection' | 'game' | 'sport'>, index: Map<string, string>): { key: string; name: string } | null {
  const text = leg.selection.trim().replace(/\s+/g, ' ');
  if (!text) return null;
  const team = isFootball(leg.sport) ? () => null : (s: string) => teamOf(index, s);
  const low = normalize(text);
  for (const side of splitGames(leg.game).flatMap(gameTeams)) {
    const s = normalize(side);
    if (low === s || low.startsWith(`${s} `)) return { key: team(side) ?? s, name: side };
  }
  const words = text.split(' ');
  for (let n = Math.min(3, words.length); n > 0; n--) {
    const name = words.slice(0, n).join(' ');
    // two letters are too often a plain word ("no", "sa")
    const tri = name.length > 2 ? team(name) : null;
    if (tri) return { key: tri, name };
  }
  const said = playerOf(text)?.player.split(' ') ?? [];
  const end = said.findIndex((w) => NOT_NAMES.has(normalize(w)));
  const name = (end < 0 ? said : said.slice(0, end)).join(' ');
  return name ? { key: normalize(name), name } : null;
}

const sportOf = (l: Pick<Leg, 'sport'>) => normalize(l.sport);
export const whoId = (sport: string, key: string) => `${normalize(sport)}|${key}`;

/** BT-209: the player or team a leg is about, with the names joined by hand as one: its id, and its name as typed. */
export function whoOf(leg: Pick<Leg, 'selection' | 'game' | 'sport'>, index: Map<string, string>, same: SameNames): { id: string; typed: string; name: string } | null {
  const who = subjectOf(leg, index);
  if (!who) return null;
  const typed = whoId(leg.sport, who.key);
  return { id: same[typed] ?? typed, typed, name: who.name };
}
const withSport = (name: string, l: Pick<Leg, 'sport'>) => [name, l.sport.trim()].filter(Boolean).join(' · ');

/** Bets as money sees them (`collapseRollovers`), by the row each is in: a dutch's, a chain's, or its own. `raw`: all the bets counted. */
export function rowsOf(on: Bet[], raw: Bet[]): [string, Bet[]][] {
  const inChain = chainDutchIds(raw);
  const groups = new Map<string, Bet[]>();
  for (const b of on) {
    const k = b.dutchId && !inChain.has(b.dutchId) ? `dutch:${b.dutchId}` : b.rolloverId ? `rollover:${b.rolloverId}` : `bet:${b.id}`;
    groups.set(k, [...(groups.get(k) ?? []), b]);
  }
  return [...groups];
}

/**
 * BT-251: bets as money sees them, and after them the won bets that became a ladder's first rung (`rungOf`): those are for the
 * record only, as a ladder is for the money only (`recordRows`, `moneyBets`).
 */
export const pastBets = (raw: Bet[]): Bet[] => [...collapseRollovers(raw), ...wonRungs(raw)];
export const recordRows = (on: Bet[], raw: Bet[]) => rowsOf(on.filter((b) => !b.ladder), raw);
export const moneyBets = (on: Bet[]) => on.filter((b) => !b.rungOf);

export const isOver = ([, bets]: [string, Bet[]]) => bets.every((b) => b.result !== 'pending');
const when = (b: Bet) => `${b.gameDate || b.placedDate}|${b.createdAt}`;
export const newestOf = (g: Bet[]) => g.map(when).sort().at(-1)!;

/** One net per kind of money. */
export const netsOf = (bets: Bet[]): RecordNet[] =>
  MONEY.flatMap((money) => {
    const mine = bets.filter((b) => b.money === money);
    const units = asUnitBets(mine);
    const sum = (g: Bet[]) => round2(g.reduce((s, b) => s + profit(b), 0));
    return mine.length ? [{ money, paid: profitMoney(money), profit: sum(mine), units: units && sum(units.bets) / units.per }] : [];
  });

/** A row as one line. */
export const pastBet = ([key, g]: [string, Bet[]], names: NameCasing): PastBet => ({
  key,
  tone: key.startsWith('dutch:') ? groupTone(groupOutcome(g)) : betTone(g[0]!),
  name: [...new Set(g.flatMap((b) => b.legs.map((l) => tidyText(l.selection, names))).filter(Boolean))].join(key.startsWith('dutch:') ? ' / ' : ' + ') || g[0]!.betText,
  odds: g.length === 1 ? g[0]!.odds : 1 / g.reduce((s, b) => s + 1 / b.odds, 0),
  date: newestOf(g).slice(0, 10),
});

function record(kind: MarketRecord['kind'], key: string, label: string, on: Bet[], first: boolean, raw: Bet[], names: NameCasing): MarketRecord {
  const settled = recordRows(on, raw).filter(isOver);
  const c = countBets(settled.flatMap(([, g]) => g));
  return {
    key,
    kind,
    label,
    bets: settled.length,
    wins: c.wins,
    losses: c.losses,
    winRate: c.wins + c.losses ? c.wins / (c.wins + c.losses) : null,
    net: netsOf(rowsOf(moneyBets(on), raw).filter(isOver).flatMap(([, g]) => g)),
    last: settled
      .sort(([, a], [, b]) => newestOf(b).localeCompare(newestOf(a)))
      .slice(0, LAST)
      .map((r) => pastBet(r, names)),
    first,
    on,
    raw,
  };
}

/**
 * The lines under an open row: one per market in it, then one per player or team in it that has a settled bet already.
 * `shown`: the bets the money switch shows; `all`: every bet, to say "first" only when it is.
 */
export function marketRecords(row: BetRow, shown: Bet[], all: Bet[], index: Map<string, string>, names: NameCasing = new Map(), same: SameNames = {}): MarketRecord[] {
  const open = rowBets(row);
  const ids = <T>(of: (b: Bet) => T | null | undefined) => new Set(open.map(of).filter((x) => x != null));
  const [own, dutches, chains, splits] = [ids((b) => b.id), ids((b) => b.dutchId), ids((b) => b.rolloverId), ids((b) => b.splitFrom?.id)];
  const isOther = (b: Bet) => !own.has(b.id) && !dutches.has(b.dutchId!) && !chains.has(b.rolloverId!) && !splits.has(b.splitFrom?.id as string);
  const raw = shown.filter(isOther);
  const past = pastBets(raw);
  const others = all.filter(isOther).flatMap((b) => b.legs);
  const out = new Map<string, MarketRecord>();
  const legs = open.flatMap((b) => b.legs);
  for (const l of legs) {
    const market = normalize(l.market);
    const key = `market|${market}|${sportOf(l)}`;
    if (!market || out.has(key)) continue;
    const sport = legValue({ legs: [l] } as Bet, 'sport').key;
    const on = past.filter((b) => legValue(b, 'market').key === market && legValue(b, 'sport').key === sport);
    out.set(key, record('market', key, withSport(tidyText(l.market.trim(), names), l), on, !others.some((x) => normalize(x.market) === market && sportOf(x) === sportOf(l)), raw, names));
  }
  for (const l of legs) {
    const who = whoOf(l, index, same);
    const key = `subject|${who?.id}`;
    if (!who || out.has(key)) continue;
    const on = past.filter((b) => b.legs.length > 0 && b.legs.every((x) => whoOf(x, index, same)?.id === who.id));
    const r = record('subject', key, withSport(tidyText(who.name, names), l), on, false, raw, names);
    if (r.bets || r.net.length) out.set(key, { ...r, who: who.id });
  }
  return [...out.values()];
}
