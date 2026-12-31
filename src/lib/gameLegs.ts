// BT-244: what the whiteboard needs to say which part of a bet is on one game: every leg of a day's card apart, with its
// own game and result, and the picks planned for that day. In the day's answer only (dayCards.ts); nothing here is drawn
// in bettracker, and a planned pick is in no card and no figure.

import { knownLegResults } from './actuals';
import { withBase } from './base';
import { findNbaGame, NO_SCHEDULE, teamIndex, type NbaSchedule } from './boxScore';
import { gameOf, nameOf } from './cards';
import { ownLeg } from './extras';
import { rowBets, type BetRow } from './dutch';
import { formatOdds } from './money';
import { notPlaced } from './plannedBets';
import { placePath } from './plannedDay';
import { findGame, learnTeams, type PastLeg } from './ppBoard';
import { chainLegs } from './rollover';
import { ownIndexes, singlesOf } from './rungParts';
import type { RosterPlayer } from './playerBio';
import type { SameNames } from './sameNames';
import { splitGames, tidyText, type NameCasing } from './tidy';
import type { Bet, Leg, PlannedBet, Result } from './types';

/** A game as text and by the NBA's ids. */
export interface OnGame {
  /** "A @ B", as the card writes it (two games typed in one box: "A @ B / C @ D"); '' when none is known. */
  game: string;
  /** The NBA's id of each; none for another sport, a game not in the schedule, or while the schedule is not loaded. */
  gameIds: string[];
}

export interface GameLeg extends OnGame {
  /** The bet it is in. */
  bet: string;
  text: string;
  /** Its bet's game day, "YYYY-MM-DD": a rollover's or ladder's legs are on several. */
  day: string;
  /** Its own, whatever the bet as a whole did; `pending` too when the bet is over and nothing says how this leg went. */
  result: Result;
  /** '' when it has none of its own. */
  odds: string;
}

/** A pick still on the plan for the day (the Planned tab's); one placed, skipped or removed is not. */
export interface PlannedOnDay extends OnGame {
  id: string;
  planned: true;
  text: string;
  odds: string;
  /** `not-placed`: its day is over. */
  state: 'waiting' | 'not-placed';
  /** Opens bettracker's bet window for it; absent once its day is over. */
  place?: string;
}

export interface GameFinder {
  schedule: NbaSchedule;
  teams: Map<string, string>;
}
export const gameFinder = (schedule: NbaSchedule = NO_SCHEDULE): GameFinder => ({ schedule, teams: teamIndex(schedule.teams) });
const idsOf = (game: string, day: string, nba: GameFinder) => [...new Set(splitGames(game).flatMap((g) => findNbaGame(nba.schedule, nba.teams, g, day)?.id ?? []))];

/** The bets of a dutch (also one that is a rung) or one bet: each leg once, a leg all the splits share after their own ones. */
export const betLegs = (group: Bet[], nba: GameFinder, names?: NameCasing): GameLeg[] => legsWith(group, nba, names).map((x) => x.leg);

/** The same, each with the bet's leg it says (`of`; none on a bet saved without legs). */
export function legsWith(group: Bet[], nba: GameFinder, names?: NameCasing): { leg: GameLeg; of?: Leg }[] {
  const one = (b: Bet, leg: Pick<Leg, 'game' | 'sport'>, text: string, result: Result, odds: number | null, of?: Leg): { leg: GameLeg; of?: Leg } => {
    const day = b.gameDate || b.placedDate;
    return { leg: { bet: b.id, text, game: gameOf([{ legs: [leg as Leg] }], names), gameIds: idsOf(leg.game, day, nba), day, result, odds: formatOdds(odds) }, of };
  };
  const singles = singlesOf(group);
  return [
    ...group.flatMap((b) => {
      if (b.type === 'solo' || !b.legs.length) return [one(b, b.legs[0] ?? { game: '', sport: '' }, nameOf(b, names), b.result, b.odds, b.type === 'solo' && b.legs[0] ? ownLeg(b, 0) : undefined)];
      const known = knownLegResults(b, group);
      return ownIndexes(b, singles).map((i) => one(b, b.legs[i]!, tidyText(b.legs[i]!.selection.trim() || `Leg ${i + 1}`, names), known[i]!, b.legs[i]!.odds, b.legs[i]!));
    }),
    ...singles.map((l) => one(group[0]!, l, tidyText(l.selection, names), l.result, l.odds, l as Leg)),
  ];
}

/** Every leg of a row, in its order: a combination's, a dutch's splits', a rollover's or ladder's rung by rung. */
export const rowLegs = (r: BetRow, nba: GameFinder, names?: NameCasing): GameLeg[] => (r.kind === 'rollover' ? chainLegs(r.bets) : [rowBets(r)]).flatMap((g) => betLegs(g, nba, names));

/** What his bets say of who plays where, to find the game of a pick that names none; read only when there is such a pick. */
export interface PastGames {
  past: PastLeg[];
  sameNames: SameNames;
  /** BT-361: every NBA player with his team; left out: not needed (`asksRoster`), or not read. */
  roster?: RosterPlayer[];
}

export interface DayPlan extends PastGames {
  planned: PlannedBet[];
  /** The app's day (todayISO). */
  today: string;
}

type DayPick = { selection: string; date: string; game?: string };

/** BT-361: a pick names no game and his bets do not say which it is on: the rosters may. */
export function asksRoster(picks: DayPick[], { past, sameNames }: PastGames, nba: GameFinder): boolean {
  const open = picks.filter((p) => !p.game && p.date);
  if (!open.length) return false;
  const known = learnTeams(past, nba, sameNames);
  return open.some((p) => !findGame(p.selection, p.date, nba, known, sameNames));
}

/** The game of each planned pick: the one it carries, else found only when sure (findGame); none without a day. */
export function pickGames(picks: DayPick[], { past, sameNames, roster }: PastGames = { past: [], sameNames: {} }, nba: GameFinder, names?: NameCasing): OnGame[] {
  const known = { ...learnTeams(picks.some((p) => !p.game) ? past : [], nba, sameNames), roster };
  return picks.map((p) => {
    const game = p.game || (p.date ? findGame(p.selection, p.date, nba, known, sameNames) : '');
    return { game: gameOf([{ legs: [{ game, sport: '' } as Leg] }], names), gameIds: idsOf(game, p.date, nba) };
  });
}

/** The picks planned for `date`, in the order written. */
export function plannedOn(date: string, plan: DayPlan, nba: GameFinder, names?: NameCasing): PlannedOnDay[] {
  const mine = plan.planned.filter((p) => p.date === date).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  const games = pickGames(mine, plan, nba, names);
  return mine.map((p, i): PlannedOnDay => {
    const over = notPlaced(p, plan.today);
    return { id: p.id, planned: true, text: tidyText(p.selection, names), ...games[i]!, odds: formatOdds(p.odds), state: over ? 'not-placed' : 'waiting', ...(over ? {} : { place: withBase(placePath(p.id)) }) };
  });
}
