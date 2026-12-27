// BT-105: rambles. SelfChat's Bets chat ties messages to a game or a bet; bettracker only says which games and bets a
// day has (GET /api/ramble, read with RAMBLE_KEY by SelfChat's server, src/lib/rambleKey.ts) and links each bet, dutch
// and game to its ramble in SelfChat (selfchat SC-39). bettracker never reads or stores the messages. Pure.

import { nbaTeamName, teamIndex, teamOf, type NbaSchedule } from './boxScore';
import { rowCard } from './cards';
import { DAY_START_HOUR } from './dates';
import { groupOutcome } from './dutch';
import type { DutchNotes } from './dutchNotes';
import { gameMatchKey } from './gamesInvolved';
import { formatOdds } from './money';
import type { LadderStatus } from './ladderStatus';
import { displayGame } from './table';
import { gameTeams, isFootball, type NameCasing } from './tidy';
import type { Bet } from './types';

/** SelfChat's address (selfchat SC-22c / SC-39): the one place it is written. */
export const SELFCHAT_URL = 'https://selfchat.alexlcb.workers.dev/';

/** Opens SelfChat's Bets chat on one bet's messages (a dutch's id for a dutch: it is one entry). */
export const rambleBetUrl = (id: string) => `${SELFCHAT_URL}?${new URLSearchParams({ ramble: `bet:${id}` })}`;

/** Opens SelfChat's Bets chat on one game's messages: the day, and the game's key as the list gives it. */
export const rambleGameUrl = (date: string, game: string) => `${SELFCHAT_URL}?${new URLSearchParams({ ramble: `game:${date}:${game}` })}`;

/** BT-263: opens SelfChat's Ladders chat on one ladder's messages, playing or over (selfchat SC-60). */
export const rambleLadderUrl = (id: string) => `${SELFCHAT_URL}?${new URLSearchParams({ ramble: `ladder:${id}` })}`;

/** One bet of a game, as the list gives it: no stake, money, book or notes. */
export interface RambleBet {
  /** The bet's id; a dutch's id for a dutch. What SelfChat's `bet:<id>` carries. */
  id: string;
  kind: 'bet' | 'dutch';
  /** The bet's text as its card says it (betCards): a dutch's name (BT-84). */
  text: string;
  /** As the card shows it ("1.90"); a dutch's combined odds. */
  odds: string;
  /** False while pending (a dutch: while any of its bets is). Settled bets stay on the list. */
  settled: boolean;
}

export interface RambleGame {
  /** The game's key (gamesInvolved.ts): what SelfChat's `game:<date>:<key>` carries. */
  key: string;
  sport: string;
  /** As the app shows it (BT-78): "Celtics @ Warriors", football "Flamengo x Palmeiras". */
  name: string;
  /** BT-113: false for a game from the NBA schedule that nobody bet on. */
  hasBet: boolean;
  bets: RambleBet[];
}

/** BT-263: a ladder alive, or one that ended on the day asked for (`rambleLadders`, src/lib/ladderCard.ts). No money. */
export interface RambleLadder {
  /** What SelfChat's `ladder:<id>` carries. */
  id: string;
  /** As the Ladders page writes it: "Ladder ×3 · Jokic 10+ ast → Celtics ML"; with no bet yet, what it was started from. */
  name: string;
  status: LadderStatus['state'];
  /** The rung being played, the next one to place, or the last one of a ladder that is over. */
  rung: number;
  /** Its board on the whiteboard. */
  board: string;
}

export interface RambleDay {
  /** The app's day (BT-43: a bet logged at 02:00 is already on the day before), "YYYY-MM-DD". */
  date: string;
  /**
   * BT-113: the games with a bet first (in the order first met), then the day's other NBA games by start time. Other
   * sports list only the games with a bet.
   */
  games: RambleGame[];
  /** BT-113: "missing" when the NBA schedule could not be read: the list then has only the games with a bet. */
  nbaSchedule: 'ok' | 'missing';
}

export interface RambleInput {
  /** The day's bets (more is fine: only the day's are listed). */
  bets: Bet[];
  dutchNotes?: DutchNotes;
  names?: NameCasing;
  /** BT-113: the NBA schedule (src/lib/server/nbaSchedule.ts); empty or left out = could not be read. */
  schedule?: NbaSchedule;
}

/** BT-113: where the owner is: the app's days are his local days (the server runs in UTC). */
export const APP_TIME_ZONE = 'America/Sao_Paulo';

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

/** The owner's calendar day of an instant (ms). */
export const localDay = (t: number) => dayFormat.format(new Date(t));

/** The app's day of an instant (ms): the day before until 05:00 (BT-43). */
export const appDay = (t: number) => localDay(t - DAY_START_HOUR * 3_600_000);

/**
 * BT-113: the app's day (BT-43: it ends at 05:00) of an NBA game: its start in the owner's time, the day before until
 * 05:00. With no start (time TBD), the NBA (US Eastern) date, which is the same day for every game played in the US.
 */
export function nbaGameDay(start: string | undefined, etDate: string): string {
  const t = start ? Date.parse(start) : NaN;
  return Number.isNaN(t) ? etDate : appDay(t);
}

/** BT-113: the schedule's games on one app day: [away, home] tricodes, by start time. */
function scheduleGames(schedule: NbaSchedule, date: string): { away: string; home: string; start: string }[] {
  return schedule.games
    .filter(([, et, , , start]) => nbaGameDay(start, et) === date)
    .map(([, et, away, home, start]) => ({ away, home, start: start || `${et}T23:59:59Z` }))
    .sort((a, b) => a.start.localeCompare(b.start));
}

const pairKey = (a: string, b: string) => [a, b].sort().join('|');

/** A bet's day as the Bets table groups it: its game date, else the day it was placed. */
const dayOf = (b: Bet) => b.gameDate || b.placedDate;

/** The day's games that have a bet, in the order first met, each with its bets in the table's order. */
export function rambleDay(date: string, o: RambleInput): RambleDay {
  const names = o.names ?? new Map();
  const dayBets = o.bets.filter((b) => dayOf(b) === date);
  // one entry per bet, one per dutch (a rollover's bets are entries of their own)
  const entries: { entry: RambleBet; bets: Bet[] }[] = [];
  const dutches = new Map<string, Bet[]>();
  for (const b of dayBets) {
    if (!b.dutchId) {
      entries.push({ entry: { id: b.id, kind: 'bet', text: rowCard({ kind: 'bet', bet: b }, { names }).title, odds: formatOdds(b.odds), settled: b.result !== 'pending' }, bets: [b] });
      continue;
    }
    const seen = dutches.get(b.dutchId);
    if (seen) {
      seen.push(b);
      continue;
    }
    const group = [b];
    dutches.set(b.dutchId, group);
    entries.push({ entry: { id: b.dutchId, kind: 'dutch', text: '', odds: '', settled: false }, bets: group });
  }
  for (const { entry, bets } of entries) {
    if (entry.kind !== 'dutch') continue;
    const card = rowCard({ kind: 'dutch', dutchId: entry.id, bets }, { names, dutchNotes: o.dutchNotes });
    entry.text = card.title;
    entry.odds = card.odds;
    entry.settled = groupOutcome(bets) !== 'pending';
  }
  // every game an entry's legs name (a combination under each of its games)
  const games = new Map<string, RambleGame & { raw: string }>();
  for (const { entry, bets } of entries) {
    const mine = new Set<string>();
    for (const l of bets.flatMap((b) => b.legs)) {
      const key = gameMatchKey(l.game);
      if (!key) continue;
      let g = games.get(key);
      if (!g) {
        g = { key, sport: '', name: '', raw: l.game, hasBet: true, bets: [] };
        games.set(key, g);
      }
      if (!g.sport && l.sport.trim()) g.sport = l.sport.trim();
      if (!mine.has(key)) {
        mine.add(key);
        g.bets.push(entry);
      }
    }
  }
  const out: RambleGame[] = [...games.values()].map(({ raw, ...g }) => ({ key: g.key, sport: g.sport, name: displayGame(raw, g.sport, names), hasBet: true, bets: g.bets }));
  // BT-113: the day's other NBA games. A game with a bet is the schedule's game when its two sides are those two teams
  // however they were typed ("Hornets vs Raptors", "CHA @ TOR"): it stays one entry, the bet's.
  const schedule = o.schedule;
  if (!schedule?.games.length) return { date, games: out, nbaSchedule: 'missing' };
  const index = teamIndex(schedule.teams);
  const taken = new Set<string>();
  for (const g of out) {
    if (isFootball(g.sport)) continue;
    const sides = gameTeams(g.key);
    const [a, b] = sides.map((s) => teamOf(index, s));
    if (sides.length === 2 && a && b && a !== b) taken.add(pairKey(a, b));
  }
  const keys = new Set(out.map((g) => g.key));
  for (const { away, home } of scheduleGames(schedule, date)) {
    if (taken.has(pairKey(away, home))) continue;
    taken.add(pairKey(away, home));
    const name = `${nbaTeamName(away, schedule.teams)} @ ${nbaTeamName(home, schedule.teams)}`;
    const key = gameMatchKey(name);
    if (keys.has(key)) continue;
    keys.add(key);
    out.push({ key, sport: 'NBA', name, hasBet: false, bets: [] });
  }
  return { date, games: out, nbaSchedule: 'ok' };
}
