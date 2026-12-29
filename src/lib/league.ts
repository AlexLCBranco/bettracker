// BT-301: the league of a pick: typed, or filled in from footykit's My Slate (src/lib/mySlate.ts) when both teams of the
// game are found there. Never guessed. Read by a mission's League condition only.

import type { BetForm } from './form';
import type { SlateMatch } from './mySlate';
import { normalize } from './normalize';
import { gameTeams, isFootball, splitGames } from './tidy';

const MAX = 60;

/** The league as a leg carries it: only when there is one. */
export const leagueMark = (league: unknown): { league?: string } => {
  const text = typeof league === 'string' ? league.trim().replace(/\s+/g, ' ').slice(0, MAX) : '';
  return text ? { league: text } : {};
};

/** The competition of a football game among these matches (some days around it); '' when it is not sure. */
export function leagueOfGame(game: string, sport: string, matches: SlateMatch[]): string {
  const sides = gameTeams(game).map(normalize);
  if (!isFootball(sport) || sides.length !== 2 || splitGames(game).length !== 1) return '';
  const found = new Set(matches.filter((m) => sides.every((s) => m.teams.includes(s))).map((m) => m.league ?? ''));
  return found.size === 1 ? [...found][0]! : '';
}

export type LeagueOf = (game: string, sport: string) => string;

/** A bet's form with its empty League boxes filled in; one typed, or emptied by hand (''), stays. */
export function withLeagues(f: BetForm, leagueOf: LeagueOf): BetForm {
  const fill = <T extends { game: string; sport: string; league?: string }>(x: T): T => {
    const league = x.league === undefined ? leagueOf(x.game, x.sport) : '';
    return league ? { ...x, league } : x;
  };
  if (f.type === 'solo') return fill(f);
  const legs = f.legs.map(fill);
  return legs.every((l, i) => l === f.legs[i]) ? f : { ...f, legs };
}
