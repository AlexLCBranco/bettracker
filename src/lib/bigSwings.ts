// BT-208: Analytics' "Biggest swings": the nights where the most money hung on one player's number, or (BT-218) on one
// team's result: that it wins, its spread, its own total. Both teams of a game are two nights, as two players are. Pure;
// src/components/BigSwings.tsx draws it.
//
// A pick's money in a bet is what that bet made minus what it would have made had the pick gone the other way, with
// everything else as it happened. The bets are flipped one by one with the app's own money rule (`ownProfit`), so a dutch
// whose lost split is flipped is a double win, and a combination moves only when all its other legs won. A cash-out
// paid the same either way: no swing. A rollover or a ladder counts at the bet or rung the pick was on, never netted
// with its other bets. Picks needing the same game total are one pick (src/lib/had.ts knows a 4Q bet's).
//
// What a night's picks lost and what they won are never netted: his 30 points missing and his 10 assists landing are two
// numbers, and a sum would hide both. A night's size is the bigger of the two.

import { knownLegResults } from './actuals';
import { markGameKey, nbaTeamName, teamOf } from './boxScore';
import { betLabel } from './dutch';
import { countsOf, gameLine, pickText } from './had';
import { saysWin } from './margin';
import { subjectOf, whoId } from './marketRecord';
import { ownProfit } from './money';
import { normalize } from './normalize';
import { partTag, type GamePart } from './part';
import { partLine, type Line } from './line';
import { asRung, chainLegs, chainPending, chainsOf, chainSummary, isLadder, ridesOn } from './rollover';
import type { SameNames } from './sameNames';
import { gameTeams, splitGames, tidyText, type NameCasing } from './tidy';
import type { Bet, Leg, Result } from './types';

export type SwingKind = 'dutch' | 'ladder' | 'rollover' | 'combination' | 'solo';
const KINDS: SwingKind[] = ['dutch', 'ladder', 'rollover', 'combination', 'solo'];

/** One bet (a dutch, a ladder's rung, a rollover's bet) the pick was in. */
export interface SwingBet {
  key: string;
  kind: SwingKind;
  /** The bets in it that turned with the pick. */
  bets: Bet[];
  /** What this bet said of the pick ("Acuff 4 4q pts"), and what he had coming in. */
  text: string;
  had: number | null;
  money: number;
  /** A ladder's or rollover's: the rung or bet it was on, 1 up. */
  rung: number | null;
  /** Its ladder or rollover is still going. */
  riding: boolean;
  /** It is over, and more bets came after this one: what the money at the rung really came to. Null otherwise. */
  cameTo: number | null;
}

export interface SwingGroup {
  kind: SwingKind;
  money: number;
  bets: SwingBet[];
}

export interface SwingPick {
  key: string;
  /** "30 pts"; a bet on part of a game with no count coming in: its own words, "4 4q pts". */
  label: string;
  won: boolean;
  money: number;
  needed: number;
  under: boolean;
  /** The final number, when it was typed on any bet with this number in it. */
  got: number | null;
  /** How far past its line it ended: 0 is exactly on it, −2 is missed by 2. */
  margin: number | null;
  groups: SwingGroup[];
}

export interface SwingNight {
  key: string;
  /** The player, or the team. */
  player: string;
  /** A team's: its id in "Players & teams" (src/lib/who.ts); null for a player. */
  team: string | null;
  /** As typed; '' when no bet says it. */
  game: string;
  sport: string;
  date: string;
  /** What the picks that lost cost (0 or below), and what the ones that won paid. */
  cost: number;
  paid: number;
  picks: SwingPick[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const sum = (ns: number[]) => round2(ns.reduce((s, n) => s + n, 0));

const STATS: [string, RegExp][] = [
  ['pts', /^(?:pts?|points?)$/],
  ['reb', /^(?:rebs?|rebounds?)$/],
  ['ast', /^(?:asts?|ass|assists?)$/],
  ['stl', /^(?:stls?|steals?)$/],
  ['blk', /^(?:blks?|blocks?)$/],
  ['tov', /^(?:tov|turnovers?)$/],
  ['3pm', /^(?:3pm|threes)$/],
  ['sog', /^sog$/],
  ['goal', /^goals?$/],
];

/** The stats a text names, as one key ("pts+reb"), and its own words for them. */
export function statIn(text: string): { key: string; words: string } | null {
  const found = new Map<string, string>();
  for (const w of text.split(/[^\p{L}\p{N}]+/u)) {
    if (/^pra$/i.test(w)) for (const s of ['pts', 'reb', 'ast']) found.set(s, s);
    const stat = STATS.find(([, re]) => re.test(normalize(w)));
    if (stat) found.set(stat[0], w);
  }
  if (!found.size) return null;
  return { key: [...found.keys()].sort().join('+'), words: [...found.values()].join('+') };
}

/** Sports whose game is two players, not two teams. */
export const ONE_ON_ONE = /tennis|t[eê]nis|mma|ufc|box|darts|snooker|golf/i;

/** A pick as one leg says it. */
interface Said {
  pick: string;
  label: string;
  line: Line;
  /** The game total it needs is known: `line` is that; else the part's own. */
  whole: boolean;
  stat: string;
  part: GamePart | undefined;
  who: { key: string; name: string };
  team: boolean;
  text: string;
  game: string;
  sport: string;
  had: number | null;
  got: number | null;
}

const SPREAD = /^([+\-−–])\s*(\d+(?:[.,]\d+)?)\s*(?:pts?|points?|goals?|spread|handicap|hcp|ah)?$/i;
/** After the team's name: its own total. "Nets over 220.5" after "Blazers" is the game's. */
const TEAM_TOTAL = /^(?:(?:team\s+)?(?:total|tt)\s+)?(?:(?:over|under|o|u)\s*)?\d/i;

/** A pick on the team's result, from the words after its name: that it wins, or its spread. */
function resultIn(rest: string, market: string): { pick: string; label: string } | null {
  if (saysWin(rest, market)) return { pick: 'win', label: 'to win' };
  const spread = SPREAD.exec(rest);
  if (!spread) return null;
  const by = `${spread[1] === '+' ? '+' : '−'}${spread[2]!.replace(',', '.')}`;
  return { pick: `spread${by}`, label: by };
}

/** What a leg says of a player's number or a team's result; null for anything else. */
export function readLeg(b: Pick<Bet, 'type' | 'betText' | 'part' | 'timeLeft' | 'had'>, leg: Omit<Leg, 'id'>, result: Result, teams: Map<string, string>, sides: Set<string>, names: NameCasing): Said | null {
  const solo = b.type === 'solo';
  const text = tidyText(solo ? pickText(leg.selection, b.betText) : leg.selection, names).trim();
  const own = partLine(text);
  const who = subjectOf({ selection: text, game: '', sport: leg.sport }, teams);
  if (!who) return null;
  const rest = text.slice(who.name.length).trim();
  const nba = teamOf(teams, who.name);
  // only a team has a moneyline, but for the sports of one against one
  const known = !!nba || sides.has(normalize(who.name));
  const won = known || (leg.sport.trim() && !ONE_ON_ONE.test(leg.sport)) ? resultIn(rest, leg.market) : null;
  const team = known || won?.pick === 'win';
  if (team ? !won && !(own && TEAM_TOTAL.test(rest)) : !own) return null;
  const on = { part: solo ? b.part : leg.part, had: solo ? b.had : leg.had, facts: leg.facts };
  const tag = partTag(on.part, solo ? b.timeLeft : leg.timeLeft);
  const said = {
    // "POR" is no name to read
    who: { ...who, name: nba && nba === who.key && normalize(who.name) === normalize(nba) ? nbaTeamName(nba) : tidyText(who.name, names) },
    team,
    text,
    game: leg.game.trim(),
    sport: leg.sport.trim(),
    part: on.part,
    had: on.had ?? null,
  };
  if (team && won) return { ...said, pick: `${won.pick}|${on.part ?? 'full'}|${normalize((solo ? b.timeLeft : leg.timeLeft) ?? '')}`, label: [won.label, tag].filter(Boolean).join(' · '), line: { side: 'over', needed: 0 }, whole: false, stat: 'result', got: null };
  const total = gameLine(text, on);
  const line = total ?? own!;
  const stat = statIn(text) ?? statIn(leg.market);
  const statKey = stat?.key ?? normalize(leg.market);
  const counts = countsOf({ ...leg, ...on, selection: text, result });
  const words = rest || text;
  return {
    ...said,
    pick: total ? `${statKey}|${line.side}|${line.needed}` : `part|${on.part}|${normalize(text)}|${normalize((solo ? b.timeLeft : leg.timeLeft) ?? '')}`,
    label: total && team ? words : total ? [line.needed, line.side === 'under' ? 'or fewer' : '', stat?.words ?? leg.market.trim()].filter(Boolean).join(' ') : `${words}${tag && !normalize(words).includes(normalize(tag)) ? ` · ${tag}` : ''}`,
    line,
    whole: !!total,
    stat: statKey,
    got: counts && (total ? counts.game : counts.part),
  };
}

const OTHER: Partial<Record<Result, Result>> = { won: 'lost', lost: 'won', 'half-won': 'half-lost', 'half-lost': 'half-won' };
export const isWon = (r: Result) => r === 'won' || r === 'half-won';

/** What a bet would have been with these legs gone the other way; null when that changes nothing, or cannot be told. */
export function flipped(b: Bet, legs: Result[], at: number[]): Result | null {
  if (b.type === 'solo') return OTHER[b.result] ?? null;
  if (b.result !== 'won' && b.result !== 'lost') return null;
  const after = legs.map((r, i) => (at.includes(i) ? (OTHER[r] ?? r) : r));
  if (b.result === 'won') return after.some((r) => r === 'lost') ? 'lost' : null;
  return after.every((r) => r === 'won' || r === 'void') && after.includes('won') ? 'won' : null;
}

/** The rung a bet is on in its chain, and what became of the money after it. */
function onChain(b: Bet, chain: Bet[], all: Bet[], money: number): Pick<SwingBet, 'rung' | 'riding' | 'cameTo'> {
  const legs = chainLegs(chain);
  const at = legs.findIndex((l) => l.some((x) => x.id === b.id));
  if (chainPending(chainSummary(chain, all).outcome)) return { rung: at + 1, riding: true, cameTo: null };
  const later = legs.slice(at + 1).map(asRung);
  const times = later.reduce((p, r) => p * (r.result === 'lost' || !(r.stake > 0) ? 0 : ridesOn(r).amount / r.stake), 1);
  return { rung: at + 1, riding: false, cameTo: later.length ? round2(money * times) : null };
}

export interface Found {
  said: Said;
  won: boolean;
  bet: Bet;
  swing: number;
}

/**
 * The nights, biggest first. `bets`: the ones to count, of ONE kind of money, on one scale (`asUnitBets` for units);
 * `all`: every bet, to read whole dutches and chains with. `teams`: the NBA team names (`teamIndex`).
 */
export function biggestSwings(bets: Bet[], all: Bet[], teams: Map<string, string>, names: NameCasing = new Map(), same: SameNames = {}): SwingNight[] {
  const dutches = new Map<string, Bet[]>();
  for (const b of all) if (b.dutchId) dutches.set(b.dutchId, [...(dutches.get(b.dutchId) ?? []), b]);
  const chains = chainsOf(all);
  const sides = sidesOf(all);

  // every bet a player's number or a team's result turned, by the night it was on
  const nights = new Map<string, Found[]>();
  for (const b of bets) {
    if (b.result === 'pending' || b.result === 'void' || b.result === 'cash-out') continue;
    const results = b.type === 'solo' ? [b.result] : knownLegResults(b, b.dutchId ? dutches.get(b.dutchId) : []);
    const at = new Map<string, { said: Said; legs: number[] }>();
    b.legs.forEach((l, i) => {
      if (!results[i] || !OTHER[results[i]]) return;
      const said = readLeg(b, l, results[i], teams, sides, names);
      if (!said) return;
      // BT-209: two names he joined are one player
      const id = whoId(l.sport, said.who.key);
      if (same[id]) said.who = { ...said.who, key: same[id].slice(same[id].indexOf('|') + 1) };
      const k = `${said.who.key}|${said.pick}|${isWon(results[i])}`;
      at.set(k, { said, legs: [...(at.get(k)?.legs ?? []), i] });
    });
    for (const { said, legs } of at.values()) {
      const other = flipped(b, results, legs);
      const swing = other ? round2(ownProfit(b) - ownProfit({ ...b, result: other })) : 0;
      if (!swing) continue;
      const k = `${said.who.key}|${b.gameDate || b.placedDate}`;
      nights.set(k, [...(nights.get(k) ?? []), { said, won: isWon(results[legs[0]!]!), bet: b, swing }]);
    }
  }
  return [...nights].flatMap(([key, found]) => byGame(found, teams).map((f) => nightOf(key, f, { dutches, chains, all }))).sort((a, b) => nightSize(b) - nightSize(a) || b.date.localeCompare(a.date) || a.key.localeCompare(b.key));
}

/** The teams the bets name in their games. */
export const sidesOf = (all: { legs: Pick<Leg, 'sport' | 'game'>[] }[]) => new Set(all.flatMap((b) => b.legs.flatMap((l) => (ONE_ON_ONE.test(l.sport) ? [] : splitGames(l.game).flatMap(gameTeams).map(normalize)))));

/** One player's bets of a day, by game: bets that name no game are on the one the others name. */
export function byGame<F extends Pick<Found, 'said'>>(found: F[], teams: Map<string, string>): F[][] {
  const keyOf = (game: string) => {
    const two = gameTeams(game).map((t) => teamOf(teams, t) ?? normalize(t));
    return two.length ? two.sort().join('|') : markGameKey(game);
  };
  const games = new Map<string, F[]>();
  for (const f of found) games.set(keyOf(f.said.game), [...(games.get(keyOf(f.said.game)) ?? []), f]);
  const none = games.get('');
  if (!none || games.size !== 2) return [...games.values()];
  return [[...games].filter(([k]) => k).flatMap(([, f]) => f).concat(none)];
}

type Context = { dutches: Map<string, Bet[]>; chains: Map<string, Bet[]>; all: Bet[] };

function nightOf(key: string, found: Found[], { chains, all }: Context): SwingNight {
  const first = <T>(of: (s: Said) => T) => found.map((f) => of(f.said)).find(Boolean);
  // a final typed on one bet is the same number for every pick on that stat
  const finals = new Map<string, number>();
  for (const { said } of found) if (said.whole && said.got != null && !finals.has(said.stat)) finals.set(said.stat, said.got);
  const picks = new Map<string, Found[]>();
  for (const f of found) {
    const k = `${f.said.pick}|${f.won ? 'won' : 'lost'}`;
    picks.set(k, [...(picks.get(k) ?? []), f]);
  }
  const game = first((s) => s.game) ?? '';
  const out = [...picks].map(([k, of]): SwingPick => {
    const { said, won } = of[0]!;
    const got = said.whole ? (finals.get(said.stat) ?? null) : (of.map((f) => f.said.got).find((g) => g != null) ?? null);
    const units = new Map<string, Found[]>();
    for (const f of of) {
      const b = f.bet;
      const chain = b.rolloverId && chains.get(b.rolloverId);
      const leg = chain ? chainLegs(chain).findIndex((l) => l.some((x) => x.id === b.id)) : 0;
      const u = b.rolloverId ? `chain:${b.rolloverId}:${leg}` : b.dutchId ? `dutch:${b.dutchId}` : `bet:${b.id}`;
      units.set(u, [...(units.get(u) ?? []), f]);
    }
    const lines = [...units].map(([u, fs]): SwingBet => {
      const b = fs[0]!.bet;
      const money = sum(fs.map((f) => f.swing));
      const chain = (b.rolloverId && chains.get(b.rolloverId)) || null;
      const kind = chain ? (isLadder(chain) ? 'ladder' : 'rollover') : b.dutchId ? 'dutch' : b.type === 'combination' ? 'combination' : 'solo';
      const counted = fs.find((f) => f.said.had != null) ?? fs[0]!;
      return { key: u, kind, bets: fs.map((f) => f.bet), text: counted.said.text, had: counted.said.had, money, ...(chain ? onChain(b, chain, all, money) : { rung: null, riding: false, cameTo: null }) };
    });
    const groups = KINDS.flatMap((kind) => {
      const mine = lines.filter((l) => l.kind === kind).sort((a, b) => Math.abs(b.money) - Math.abs(a.money));
      return mine.length ? [{ kind, money: sum(mine.map((l) => l.money)), bets: mine }] : [];
    });
    const { line } = said;
    return { key: k, label: said.label, won, money: sum(lines.map((l) => l.money)), needed: line.needed, under: line.side === 'under', got, margin: got == null ? null : round2(line.side === 'under' ? line.needed - got : got - line.needed), groups };
  });
  return withPicks({ key: `${key}|${markGameKey(game)}`, player: found[0]!.said.who.name, team: found[0]!.said.team ? (first((s) => s.sport && whoId(s.sport, s.who.key)) ?? whoId('', found[0]!.said.who.key)) : null, game, sport: first((s) => s.sport) ?? '', date: found[0]!.bet.gameDate || found[0]!.bet.placedDate, cost: 0, paid: 0, picks: out });
}

const withPicks = (n: SwingNight, picks = n.picks): SwingNight => ({
  ...n,
  picks: [...picks].sort((a, b) => Math.abs(b.money) - Math.abs(a.money)),
  cost: sum(picks.filter((p) => !p.won).map((p) => p.money)),
  paid: sum(picks.filter((p) => p.won).map((p) => p.money)),
});

const nightSize = (n: SwingNight) => Math.max(-n.cost, n.paid);

/** What a night's row shows in big: the bigger side; `other`: the smaller one, 0 when there is none. */
export const nightMoney = (n: SwingNight) => (-n.cost >= n.paid ? { main: n.cost, other: n.paid } : { main: n.paid, other: n.cost });

/** Missed by 1 or 2, or won on the exact number. */
export const isNear = (p: Pick<SwingPick, 'won' | 'margin'>) => p.margin != null && (p.won ? p.margin === 0 : p.margin < 0 && p.margin >= -2);

/** "needed 30 · had 28 · missed by 2"; without the final number only "won" or "lost". */
export function marginText(p: Pick<SwingPick, 'won' | 'margin' | 'needed' | 'under' | 'got'>): string {
  if (p.got == null || p.margin == null) return p.won ? 'won' : 'lost';
  const how = p.won ? (p.margin === 0 ? 'won on the exact number' : p.margin > 0 ? `won by ${p.margin}` : 'won') : p.margin < 0 ? `missed by ${-p.margin}` : 'lost';
  return `needed ${p.needed}${p.under ? ' or fewer' : ''} · had ${p.got} · ${how}`;
}

export type SwingSide = 'all' | 'cost' | 'paid';

/** The nights a switch leaves, each with the picks it is about, ranked again by them. */
export function filterSwings(nights: SwingNight[], side: SwingSide, near: boolean): SwingNight[] {
  if (side === 'all' && !near) return nights;
  return nights
    .flatMap((n) => {
      const picks = n.picks.filter((p) => (side === 'all' || p.won === (side === 'paid')) && (!near || isNear(p)));
      return picks.length ? [withPicks(n, picks)] : [];
    })
    .sort((a, b) => nightSize(b) - nightSize(a) || b.date.localeCompare(a.date) || a.key.localeCompare(b.key));
}

/** The nights by sport, the sport with the biggest one first. */
export function swingsBySport(nights: SwingNight[]): { key: string; label: string; nights: SwingNight[] }[] {
  const by = new Map<string, SwingNight[]>();
  for (const n of nights) by.set(normalize(n.sport), [...(by.get(normalize(n.sport)) ?? []), n]);
  return [...by].map(([key, ns]) => ({ key: key || 'none', label: ns[0]!.sport || 'No sport', nights: ns }));
}

/** A bet in the list, by name. */
export const swingBetName = (b: SwingBet, names?: NameCasing) => tidyText(b.bets[0]!.betText || betLabel(b.bets[0]!), names);
