// BT-329: which bets are NBA bets, for the breakdowns that are about the NBA only ("TV game", "Back-to-back").

import { teamIndex, teamOf } from './boxScore';
import { gameTeams, splitGames } from './tidy';
import type { Bet, Leg } from './types';

/** A typed sport is the NBA. */
export const isNbaSport = (sport: string) => /\bnba\b|basket/i.test(sport);

// the 30 teams never change with the schedule
const TEAMS = teamIndex();

/** By its sport; with none typed, by a game between two NBA teams. Another league typed on it is not the NBA. */
export function isNbaLeg(l: Pick<Leg, 'sport' | 'game' | 'league'>): boolean {
  if (l.league?.trim() && !/\bnba\b/i.test(l.league)) return false;
  if (l.sport.trim()) return isNbaSport(l.sport);
  const games = splitGames(l.game).map(gameTeams);
  return games.length > 0 && games.every((g) => g.length === 2 && g.every((side) => !!teamOf(TEAMS, side)));
}

/** A bet, or a dutch or chain by all its bets: every leg is. */
export const isNba = (bets: Pick<Bet, 'legs'>[]): boolean => {
  const legs = bets.flatMap((b) => b.legs);
  return legs.length > 0 && legs.every(isNbaLeg);
};
