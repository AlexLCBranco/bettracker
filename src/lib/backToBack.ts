// BT-331: for Analytics' "Back-to-back" breakdown (src/lib/analytics.ts): was a pick on a side playing its second night in a
// row, or against one. Which night it is comes from the schedule (src/lib/teamNights.ts, calendarkit's rule). A team's pick is
// on that team; a player's on the team he played for that night, by the game's box score, read only where the two teams
// differ: with neither on its second night, or both, his team changes nothing. What is not sure is "Not known". Pure.

import type { B2bRow, NightOf } from './analytics';
import { statIn } from './bigSwings';
import { findNbaGame, teamOf, type NbaSchedule } from './boxScore';
import { partLine } from './line';
import { isNbaLeg } from './nbaBets';
import { pickOf } from './margin';
import { subjectOf, whoId } from './marketRecord';
import { playersNamed, type BoxScore } from './playerBox';
import { namesOf } from './nicknames';
import { finalOf, GAME_TOTAL, playerGames, sharedOf, type ResultsContext } from './results';
import type { SameNames } from './sameNames';
import { teamNights } from './teamNights';
import { splitGames } from './tidy';
import type { Bet } from './types';

/** Who was in a game, and for which side: 0 away, 1 home, null when the box score does not say (he was out). */
export type GameSides = [name: string, side: 0 | 1 | null][];
/** By NBA game id; a game that could not be read has none. */
export type PlayerSides = Record<string, GameSides>;

export const sidesIn = (box: BoxScore): GameSides => box.players.map((p) => [p.name, p.side ?? null]);

/** Picks on the game itself that have no line. */
const GAME_WORDS = /\b(?:overtime|ot|odd|even)\b/i;

/** The NBA teams a text names, wherever in it. */
function teamsIn(text: string, teams: Map<string, string>): Set<string> {
  const words = text.split(/[\s/@&+,]+/).filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i < words.length; i++)
    for (let n = 3; n > 0; n--) {
      const name = words.slice(i, i + n).join(' ');
      const tri = name.length > 2 ? teamOf(teams, name) : null;
      if (!tri) continue;
      out.add(tri);
      i += n - 1;
      break;
    }
  return out;
}

export interface Nights {
  /** The row of a pick: a bet's leg, by its place. */
  nightOf: NightOf;
  /** The finished games whose box score would say more. */
  needed(bets: Bet[]): string[];
}

/** `need`: the games whose box scores are missing for it. */
type Read = { row: B2bRow; need?: string[] };

/** `all`: every bet, which is how a player's game is found when a pick names none. */
export function nightsOf(all: Bet[], nba: { schedule: NbaSchedule; teams: Map<string, string> }, sameNames: SameNames, sides: PlayerSides): Nights {
  const c: ResultsContext = { ...nba, sameNames, notes: [] };
  const shared = sharedOf(all, c);
  const games = new Map(nba.schedule.games.map((g) => [g[0], g]));
  const second = new Map<string, [away: boolean, home: boolean]>();
  const secondIn = (id: string) => {
    if (!second.has(id)) second.set(id, [2, 3].map((k) => teamNights(nba.schedule, id, games.get(id)![k] as string).b2b.includes(2)) as [boolean, boolean]);
    return second.get(id)!;
  };
  const rowOn = (id: string, side: 0 | 1): B2bRow => {
    const on = secondIn(id);
    return on[0] && on[1] ? 'both' : on[side] ? 'own' : on[side ? 0 : 1] ? 'against' : 'neither';
  };

  const work = (b: Bet, i: number): Read => {
    const unknown = { row: 'unknown' as const };
    if (!isNbaLeg(b.legs[i]!)) return unknown;
    const { text, market, sport } = pickOf(b, i);
    const who = subjectOf({ selection: text, game: '', sport }, nba.teams);
    const line = partLine(text);
    const day = b.gameDate || b.placedDate;
    const typed = splitGames(b.legs[i]!.game).flatMap((g) => findNbaGame(nba.schedule, nba.teams, g, day)?.id ?? []);
    const isTeam = !!who && teamOf(nba.teams, who.name) === who.key;
    const named = !who || isTeam ? teamsIn(text, nba.teams) : new Set<string>();

    if (named.size > 1) return line ? { row: 'none' } : unknown;
    if (!who) return !named.size && (line || GAME_WORDS.test(text)) ? { row: 'none' } : unknown;
    // no player and no team alone has a line this high
    if ((line?.needed ?? 0) >= GAME_TOTAL) return { row: 'none' };

    if (isTeam) {
      const on = (typed.length ? typed.map((id) => games.get(id)!) : splitGames(b.legs[i]!.game).length ? [] : nba.schedule.games.filter((g) => g[1] === day)).filter((g) => g[2] === who.key || g[3] === who.key);
      if (on.length === 1) return { row: rowOn(on[0]![0], on[0]![2] === who.key ? 0 : 1) };
      // a player with a team's name ("Washington 10 reb" for Dallas) is looked for below
      if (!typed.length) return unknown;
    }

    const ids = [...new Set(playerGames(b, i, c, shared))];
    if (!ids.length) return unknown;
    if (statIn(text) || statIn(market)) {
      const rows = new Set(ids.flatMap((id) => [rowOn(id, 0), rowOn(id, 1)]));
      const [only] = rows;
      if (rows.size === 1 && only) return { row: only };
    }
    const need = ids.filter((id) => !sides[id]);
    if (need.length) return { ...unknown, need };
    const names = namesOf(whoId(sport, who.key), sameNames);
    const found = ids.flatMap((id) => playersNamed(sides[id]!.map(([name, side]) => ({ name, side })), names).map((p) => ({ id, side: p.side })));
    return found.length === 1 && found[0]!.side !== null ? { row: rowOn(found[0]!.id, found[0]!.side) } : unknown;
  };

  const done = new Map<string, Read>();
  const read = (b: Bet, i: number): Read => {
    const key = `${b.id}|${i}`;
    if (!done.has(key)) done.set(key, work(b, i));
    return done.get(key)!;
  };

  return {
    nightOf: (b, i) => read(b, i).row,
    needed: (bets) => [...new Set(bets.flatMap((b) => b.legs.flatMap((_, i) => read(b, i).need ?? [])))].filter((id) => finalOf(nba.schedule, id)).sort(),
  };
}
