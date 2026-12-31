// BT-279: the football match a leg is on, found in footykit's own data (its snapshot, the whole season's matches), for the
// BOARD mark: the whiteboard knows a match by footykit's id (gauntlet GT-145). Never a guess: not sure = no match. Pure.

import type { FootballSnapshot } from './mySlate';
import { normalize } from './normalize';
import { appDay, localDay } from './ramble';
import { gameTeams, showGame } from './tidy';

export interface FootballMatch {
  /** footykit's match id. */
  id: string;
  /** "Coventry x Chelsea", the home team first. */
  name: string;
}

/** The match a game text is about on a bet's game date; null when it is not found, or not sure. */
export type FindMatch = (game: string, gameDate: string) => FootballMatch | null;

const shift = (iso: string, days: number) => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  // plain calendar arithmetic on a UTC date: no time zone involved
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};

/** Whether a side as typed is this team: one of its names, or (`start`) the first words of one ("Inter" of "Inter Milan"). */
export const isTeam = (typed: string, names: string[], start: boolean) => names.some((n) => n === typed || (start && n.startsWith(`${typed} `)));

/**
 * Both teams must be the match's, in any order, on the bet's game date; then the day before and the day after are tried,
 * as for an NBA game. One of the two may be written by its first words only. Two matches that fit on one day: none.
 */
export function matchFinder(snapshot: FootballSnapshot | null): FindMatch {
  const days = new Map<string, (FootballMatch & { home: string[]; away: string[] })[]>();
  for (const m of snapshot?.matches ?? []) {
    const t = Date.parse(m.t);
    const [home, away] = [snapshot!.teams[m.h], snapshot!.teams[m.a]];
    if (Number.isNaN(t) || !home || !away) continue;
    const day = m.tbd ? localDay(t) : appDay(t);
    const names = (x: typeof home) => [x.name, x.short, x.abbr].filter(Boolean).map(normalize);
    const name = showGame(`${(home.short || home.name).trim()} vs ${(away.short || away.name).trim()}`, 'football');
    days.set(day, [...(days.get(day) ?? []), { id: m.id, name, home: names(home), away: names(away) }]);
  }
  return (game, gameDate) => {
    const [a, b] = gameTeams(game).map(normalize);
    if (!a || !b || !/^\d{4}-\d{2}-\d{2}$/.test(gameDate)) return null;
    for (const day of [gameDate, shift(gameDate, -1), shift(gameDate, 1)]) {
      const all = days.get(day) ?? [];
      const fits = (x: string, y: string, [sx, sy]: [boolean, boolean]) => all.filter((m) => (isTeam(x, m.home, sx) && isTeam(y, m.away, sy)) || (isTeam(y, m.home, sy) && isTeam(x, m.away, sx)));
      const exact = fits(a, b, [false, false]);
      const found = exact.length ? exact : [...new Set([...fits(a, b, [true, false]), ...fits(a, b, [false, true])])];
      if (found.length) return found.length === 1 ? { id: found[0]!.id, name: found[0]!.name } : null;
    }
    return null;
  };
}
