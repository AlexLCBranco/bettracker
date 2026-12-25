// BT-223: did he watch the game: one mark per game and day, never per bet. A game he did not answer has none, and is never
// counted as not watched. Kept in the database (table `watched_games`, sent with /api/units); no total reads it.

import { teamIndex, teamOf } from './boxScore';
import { isValidISODate } from './dates';
import { normalize } from './normalize';
import { displayGame } from './table';
import { gameTeams, isFootball, splitGames, tidyGame, type NameCasing } from './tidy';
import type { Bet, Leg } from './types';

/** { a game's key: watched, or not }. */
export type Watched = Record<string, boolean>;
/** null takes the mark off. */
export type WatchedChanges = Record<string, boolean | null>;

export const WATCH_STATES = ['watched', 'not', 'none'] as const;
export type WatchState = (typeof WATCH_STATES)[number];
export const WATCH_LABEL: Record<WatchState, string> = { watched: 'Watched', not: 'Not watched', none: 'Not answered' };

// the 30 teams never change with the schedule, so a key does not depend on it having loaded
const TEAMS = teamIndex();

/** A game of a day: "2026-12-25|NYK vs SAS", however its teams are written and in whatever order; '' with no game. */
export function watchKey(game: string, sport: string, date: string): string {
  const text = normalize(tidyGame(game));
  if (!text) return '';
  const sides = gameTeams(game);
  const name = (s: string) => (isFootball(sport) ? null : teamOf(TEAMS, s)) ?? normalize(s);
  return `${date}|${sides.length === 2 ? sides.map(name).sort().join(' vs ') : text}`.slice(0, 200);
}

export interface WatchGame {
  key: string;
  name: string;
}

/** The games some legs are on, each once. */
export function legsGames(legs: Pick<Leg, 'game' | 'sport'>[], date: string, names?: NameCasing): WatchGame[] {
  const out = new Map<string, WatchGame>();
  for (const l of legs)
    for (const game of splitGames(l.game)) {
      const key = watchKey(game, l.sport, date);
      if (key && !out.has(key)) out.set(key, { key, name: displayGame(game, l.sport, names) });
    }
  return [...out.values()];
}

/** The games some bets are on, each once. */
export function watchGames(bets: Pick<Bet, 'legs' | 'gameDate' | 'placedDate'>[], names?: NameCasing): WatchGame[] {
  const all = bets.flatMap((b) => legsGames(b.legs, b.gameDate || b.placedDate, names));
  return all.filter((g, i) => all.findIndex((x) => x.key === g.key) === i);
}

/**
 * What a bet counts as (`bets`: all of a dutch's or a chain's): watched when every one of its games is, not watched when
 * every one is answered and one was not watched. A bet that names no game is not answered.
 */
export function watchState(bets: Pick<Bet, 'legs' | 'gameDate' | 'placedDate'>[], watched: Watched): WatchState {
  const marks = watchGames(bets).map((g) => watched[g.key]);
  if (!marks.length || marks.some((m) => m === undefined)) return 'none';
  return marks.every(Boolean) ? 'watched' : 'not';
}

export function withWatched(all: Watched, changes: WatchedChanges): Watched {
  const out = { ...all };
  for (const [k, v] of Object.entries(changes)) {
    if (v === null) delete out[k];
    else out[k] = v;
  }
  return out;
}

const isKey = (k: string) => k.length <= 200 && isValidISODate(k.slice(0, 10)) && k[10] === '|' && !!k.slice(11).trim();

/** Changes as sent; null when they are not that. */
export function readWatchedChanges(raw: unknown): WatchedChanges | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const all = Object.entries(raw as Record<string, unknown>);
  return all.length && all.every(([k, v]) => isKey(k) && (v === null || typeof v === 'boolean')) ? (Object.fromEntries(all) as WatchedChanges) : null;
}

/** The marks of an export file, the ones that read. */
export const readWatched = (raw: unknown): Watched =>
  raw && typeof raw === 'object' && !Array.isArray(raw) ? Object.fromEntries(Object.entries(raw).filter((e): e is [string, boolean] => isKey(e[0]) && typeof e[1] === 'boolean')) : {};
