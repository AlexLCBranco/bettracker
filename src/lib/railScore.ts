// BT-345: the final scores in the panel's list of games, on a day that is over: the NBA's from the schedule already loaded,
// football's from footykit's snapshot. Only a game played to its end has one: nothing live, nothing guessed. Pure.

import { firstMatchUrl, hoopsJunkieUrl, type NbaSchedule } from './boxScore';
import type { RailGame } from './dayRail';
import { isTeam, type FindMatch } from './footballMatch';
import { linksFor, type GameLink } from './gameLinks';
import { gameMatchKey } from './gamesInvolved';
import type { FootballSnapshot, SnapshotMatch } from './mySlate';
import { normalize } from './normalize';
import { gameTeams } from './tidy';
import type { Bet } from './types';

export interface RailScore {
  /** In the order of the game's two lines. */
  points: [number, number];
  /** The line of the one that won; null for a draw. */
  winner: 0 | 1 | null;
  url: string;
  title: string;
}

export interface ScoreSources {
  /** The day's bets, for a link pasted on a game (BT-42). */
  bets: Pick<Bet, 'legs' | 'gameDate'>[];
  schedule: NbaSchedule;
  snapshot: FootballSnapshot | null;
  find?: FindMatch;
  links: GameLink[];
}

/** The match of a game of the list in footykit's data: a starred one's own, else the one both its teams name. */
export function matchOfGame(g: Pick<RailGame, 'name' | 'sport' | 'match'>, date: string, snapshot: FootballSnapshot | null, find?: FindMatch): SnapshotMatch | null {
  if (g.sport !== 'Football' || !snapshot) return null;
  const id = g.match ?? find?.(g.name, date)?.id;
  return (id && snapshot.matches.find((m) => m.id === id)) || null;
}

/** Whether the first team of a game's name is the match's home team; null when neither side says. */
export function homeFirst(name: string, m: Pick<SnapshotMatch, 'h' | 'a'>, snapshot: FootballSnapshot): boolean | null {
  const [first, second] = gameTeams(name).map(normalize);
  if (!first || !second) return null;
  const names = (id: string) => [snapshot.teams[id]?.name, snapshot.teams[id]?.short, snapshot.teams[id]?.abbr].flatMap((n) => (n ? [normalize(n)] : []));
  const [home, away] = [names(m.h), names(m.a)];
  for (const start of [false, true]) {
    const yes = isTeam(first, home, start) || isTeam(second, away, start);
    const no = isTeam(first, away, start) || isTeam(second, home, start);
    if (yes !== no) return yes;
  }
  return null;
}

/** A link pasted for the game on that site, by any of the bets on it. */
export function pastedOn(site: string, g: Pick<RailGame, 'key'>, { bets, links }: Pick<ScoreSources, 'bets' | 'links'>): string | undefined {
  for (const b of bets) for (const l of b.legs) if (gameMatchKey(l.game) === g.key) for (const x of linksFor(links, l.game, b.gameDate)) if (x.site === site) return x.url;
  return undefined;
}

const winnerOf = (a: number, b: number): RailScore['winner'] => (a === b ? null : a > b ? 0 : 1);

function scoreOf(g: RailGame, date: string, from: ScoreSources): RailScore | null {
  const names = gameTeams(g.name);
  const words = ([a, b]: [number, number], site: string, more = '') => `Final: ${names[0]} ${a}, ${names[1]} ${b}${more} · open it on ${site}`;
  if (g.nba) {
    const game = from.schedule.games.find((x) => x[0] === g.nba!.id);
    const [away, home] = (game?.[6] ?? '').split('-').map(Number);
    if (!game || !away || !home) return null;
    const points = g.nba.sides.map((s) => (s.tricode === game[2] ? away : home)) as [number, number];
    return { points, winner: winnerOf(...points), url: pastedOn('hoopsjunkie', g, from) ?? hoopsJunkieUrl({ id: game[0], date: game[1], away: game[2], home: game[3] }), title: words(points, 'Hoops Junkie', game[7] ? ` (${game[7]})` : '') };
  }
  const m = matchOfGame(g, date, from.snapshot, from.find);
  if (!m || m.st !== 'post' || m.hs == null || m.as == null) return null;
  const first = homeFirst(g.name, m, from.snapshot!);
  if (first == null) return null;
  const turn = (h: number, a: number): [number, number] => (first ? [h, a] : [a, h]);
  const points = turn(m.hs, m.as);
  const kicks = m.hp != null && m.ap != null ? turn(m.hp, m.ap) : null;
  return {
    points,
    winner: winnerOf(...points) ?? (kicks && winnerOf(...kicks)),
    url: pastedOn('sofascore', g, from) ?? firstMatchUrl('sofascore.com', names[0]!, names[1]!, date),
    title: words(points, 'Sofascore', kicks ? ` (${kicks[0]}–${kicks[1]} on penalties)` : ''),
  };
}

/** The final score of each game that has one, by the list's own key. For a day that is over only. */
export function finalScores(games: RailGame[], date: string, from: ScoreSources): Map<string, RailScore> {
  return new Map(games.flatMap((g) => {
    const s = scoreOf(g, date, from);
    return s ? [[g.key, s] as const] : [];
  }));
}
