// BT-191: the football of the "Tonight" list: the matches starred for footykit's "My Slate" (FK-97). footykit and
// bettracker are both served under gauntlet-home, so its stars (`fk:picks:v1`, a list of match ids) are in this browser's
// storage, and what each match is comes from footykit's own snapshot. Only read here, never written. Pure.

import { gameMatchKey } from './gamesInvolved';
import { leagueMark } from './league';
import { normalize } from './normalize';
import { appDay, localDay } from './ramble';
import { gameTeams, showGame } from './tidy';

export const PICKS_KEY = 'fk:picks:v1';
/** On the same site as bettracker (gauntlet's rewrites), outside its /bets. */
export const FOOTBALL_SNAPSHOT = '/football/data/snapshot.json';

interface FootballTeam {
  name: string;
  short: string;
  abbr: string;
}

/** `t`: the kick-off (UTC); `tbd`: its hour is not decided; `h`, `a`: the home and away team's ids; `c`: its competition. */
export interface SnapshotMatch {
  id: string;
  t: string;
  tbd?: 1;
  h: string;
  a: string;
  c?: string;
  /** The stage in a cup ("Quarterfinals"), and which game of a two-game tie. */
  r?: string;
  leg?: number;
  /** "post" = played to the end; the goals are final only then. */
  st?: string;
  hs?: number;
  as?: number;
  /** The kicks of a shootout. */
  hp?: number;
  ap?: number;
}

/** The part of footykit's snapshot (its src/data/snapshot.ts) read here. */
export interface FootballSnapshot {
  teams: Record<string, FootballTeam>;
  matches: SnapshotMatch[];
  comps?: Record<string, { name: string; code?: string; kind?: string }>;
  /** The clubs footykit follows: only their schedules are whole. */
  clubs?: { id: string }[];
  /** A competition's tables, one per group. */
  tables?: Record<string, { name?: string; rows: { team: string; rank: number; p: number }[] }[]>;
}

export interface SlateMatch {
  /** footykit's match id. */
  id: string;
  key: string;
  /** "Flamengo x Palmeiras". */
  name: string;
  /** UTC ISO; '' while the hour is not decided. */
  start: string;
  /** Every way the two teams are written, to know a bet's game by. */
  teams: string[];
  /** BT-301: the competition's name; missing = footykit does not say. */
  league?: string;
}

/** The starred match ids; none when there are none or they do not read. */
export function readPicks(text: string | null): string[] {
  try {
    const v: unknown = JSON.parse(text ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Whether what footykit's address answered is a snapshot. */
export const isSnapshot = (x: unknown): x is FootballSnapshot => {
  const s = x as Partial<FootballSnapshot> | null;
  return !!s && Array.isArray(s.matches) && !!s.teams && typeof s.teams === 'object';
};

/** The starred matches of one of the app's days (My Slate's own day rule: it ends at 05:00); 'all': every match, for a League box only (BT-328). */
export function slateMatches(snapshot: FootballSnapshot | null, picks: string[] | 'all', date: string): SlateMatch[] {
  if (!snapshot || !picks.length) return [];
  const starred = picks === 'all' ? null : new Set(picks);
  return snapshot.matches.flatMap((m) => {
    const t = Date.parse(m.t);
    if ((starred && !starred.has(m.id)) || Number.isNaN(t) || (m.tbd ? localDay(t) : appDay(t)) !== date) return [];
    const [home, away] = [snapshot.teams[m.h], snapshot.teams[m.a]];
    if (!home || !away) return [];
    const name = showGame(`${(home.short || home.name).trim()} vs ${(away.short || away.name).trim()}`, 'football');
    return [{ id: m.id, key: gameMatchKey(name), name, start: m.tbd ? '' : new Date(t).toISOString(), teams: [home, away].flatMap((x) => [x.name, x.short, x.abbr]).filter(Boolean).map(normalize), ...leagueMark(snapshot.comps?.[m.c ?? '']?.name) }];
  });
}

/** The starred match a bet's football game is: one of its teams is enough, a team plays once a day. */
export const matchOf = (game: string, matches: SlateMatch[]): SlateMatch | undefined => {
  const sides = gameTeams(game).map(normalize);
  return matches.find((m) => m.key === gameMatchKey(game)) ?? matches.find((m) => sides.some((s) => m.teams.includes(s)));
};
