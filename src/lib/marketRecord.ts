// BT-178: under a bet's notes in the rail: how he has done so far on each market the bet is on, and on the player or team
// it names. Pure; src/components/MarketRecord.tsx draws it, from the bets already on the page.
//
// A bet is on a market when every leg of it is, and counts as in Analytics (a dutch once, a rollover or ladder once). The
// open bet is left out with its whole dutch, chain or split shot. Kinds of money are never added together.

import { legValue } from './analytics';
import { teamOf } from './boxScore';
import { chainDutchIds, countBets, groupOutcome, rowBets, type BetRow } from './dutch';
import { playerOf } from './dutchName';
import { profit, profitMoney } from './money';
import { normalize } from './normalize';
import { collapseRollovers } from './rollover';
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
  /** "MORE ASS · NBA". */
  label: string;
  /** Settled bets, a dutch or a rollover counted once. */
  bets: number;
  wins: number;
  losses: number;
  winRate: number | null;
  net: RecordNet[];
  /** Newest first. */
  last: PastBet[];
  /** With no settled bet: this one is the first on the market. False: there are others, not settled, in a combination or in a money not shown. */
  first: boolean;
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
const withSport = (name: string, l: Pick<Leg, 'sport'>) => [name, l.sport.trim()].filter(Boolean).join(' · ');

function record(kind: MarketRecord['kind'], key: string, label: string, on: Bet[], first: boolean, raw: Bet[], names: NameCasing): MarketRecord {
  const inChain = chainDutchIds(raw);
  const groups = new Map<string, Bet[]>();
  for (const b of on) {
    const k = b.dutchId && !inChain.has(b.dutchId) ? `dutch:${b.dutchId}` : b.rolloverId ? `rollover:${b.rolloverId}` : `bet:${b.id}`;
    groups.set(k, [...(groups.get(k) ?? []), b]);
  }
  const settled = [...groups].filter(([, bets]) => bets.every((b) => b.result !== 'pending'));
  const bets = settled.flatMap(([, g]) => g);
  const c = countBets(bets);
  const when = (b: Bet) => `${b.gameDate || b.placedDate}|${b.createdAt}`;
  const newest = (g: Bet[]) => g.map(when).sort().at(-1)!;
  const sum = (g: Bet[]) => round2(g.reduce((s, b) => s + profit(b), 0));
  return {
    key,
    kind,
    label,
    bets: settled.length,
    wins: c.wins,
    losses: c.losses,
    winRate: c.wins + c.losses ? c.wins / (c.wins + c.losses) : null,
    net: MONEY.flatMap((money) => {
      const mine = bets.filter((b) => b.money === money);
      const units = asUnitBets(mine);
      return mine.length ? [{ money, paid: profitMoney(money), profit: sum(mine), units: units && sum(units.bets) / units.per }] : [];
    }),
    last: settled
      .sort(([, a], [, b]) => newest(b).localeCompare(newest(a)))
      .slice(0, LAST)
      .map(([k, g]) => ({
        key: k,
        tone: k.startsWith('dutch:') ? groupTone(groupOutcome(g)) : betTone(g[0]!),
        name: [...new Set(g.flatMap((b) => b.legs.map((l) => tidyText(l.selection, names))).filter(Boolean))].join(k.startsWith('dutch:') ? ' / ' : ' + ') || g[0]!.betText,
        date: newest(g).slice(0, 10),
      })),
    first,
  };
}

/**
 * The lines under an open row: one per market in it, then one per player or team in it that has a settled bet already.
 * `shown`: the bets the money switch shows; `all`: every bet, to say "first" only when it is.
 */
export function marketRecords(row: BetRow, shown: Bet[], all: Bet[], index: Map<string, string>, names: NameCasing = new Map()): MarketRecord[] {
  const open = rowBets(row);
  const ids = <T>(of: (b: Bet) => T | null | undefined) => new Set(open.map(of).filter((x) => x != null));
  const [own, dutches, chains, splits] = [ids((b) => b.id), ids((b) => b.dutchId), ids((b) => b.rolloverId), ids((b) => b.splitFrom?.id)];
  const isOther = (b: Bet) => !own.has(b.id) && !dutches.has(b.dutchId!) && !chains.has(b.rolloverId!) && !splits.has(b.splitFrom?.id as string);
  const raw = shown.filter(isOther);
  const past = collapseRollovers(raw);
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
    const who = subjectOf(l, index);
    const key = `subject|${who?.key}|${sportOf(l)}`;
    if (!who || out.has(key)) continue;
    const on = past.filter((b) => b.legs.length > 0 && b.legs.every((x) => sportOf(x) === sportOf(l) && subjectOf(x, index)?.key === who.key));
    const r = record('subject', key, withSport(tidyText(who.name, names), l), on, false, raw, names);
    if (r.bets) out.set(key, r);
  }
  return [...out.values()];
}
