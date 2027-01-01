// BT-362: a pick on a team (its moneyline, a spread, a total) and not on a player: what was coming in is the score then, for
// any sport. Football has the score for every pick (BT-337). What does not clearly say a team stays a player's.

import { teamIndex, teamOf } from './boxScore';
import { isMoneyline } from './labelStarters';
import { normalize } from './normalize';
import { gameTeams, isFootball, splitGames } from './tidy';
import type { Leg } from './types';

const WINS = new Set(['ml', 'moneyline', 'money line', 'w', 'win', 'wins', 'to win']);
/** The words after a team's name say that it wins: "ML", "to win", or nothing at all on a moneyline market. */
export function saysWin(rest: string, market: string): boolean {
  const words = normalize(rest).replace(/\s+/g, ' ');
  return WINS.has(words) || (!words && isMoneyline(market));
}

// the 30 teams never change with the schedule
const TEAMS = teamIndex();
/** Sports whose sides are players. */
const ONE_ON_ONE = /tennis|t[eê]nis|mma|ufc|box|darts|snooker|golf/i;
/** Words that say nothing of whose pick it is. */
const PLAIN = /^(?:live|pregame|alt|alternate|[1-4]q|[12]h|ot|et|the|in|game|match|@|@?more|left|min|\/|&)$/;
/** All a team's pick on the score can say after its name: the win, a spread, a total in points. */
const SCORE_WORD = /^(?:ml|moneyline|money|line|w|win|wins|to|by|cover|spread|handicap|hcp|ah|team|total|totals|tt|over|under|o|u|or|pts?|points?|[ou+\-−–]?\d+(?:[.,]\d+)?\+?|[+\-−–])$/;

const wordsOf = (text: string) => normalize(text).split(/\s+/).filter((w) => w && !PLAIN.test(w));
const onScore = (words: string[]) => words.every((w) => SCORE_WORD.test(w));

export type PickOn = Partial<Pick<Leg, 'sport' | 'game' | 'market' | 'selection'>>;

/** The team a selection starts with, as typed, and its place in the game's text (-1: not in it). */
export function teamIn({ sport = '', game = '', selection = '' }: PickOn): { name: string; rest: string; at: number } | null {
  const text = selection.trim().replace(/\s+/g, ' ');
  const games = splitGames(game);
  const sides = games.flatMap(gameTeams);
  const tri = (s: string) => (isFootball(sport) || s.length < 3 ? null : teamOf(TEAMS, s));
  const low = normalize(text);
  const own = sides.findIndex((s) => low === normalize(s) || low.startsWith(`${normalize(s)} `));
  if (own >= 0) return { name: sides[own]!, rest: text.slice(sides[own]!.length).trim(), at: games.length === 1 ? own : -1 };
  const words = text.split(' ');
  for (let n = Math.min(3, words.length); n > 0; n--) {
    const team = tri(words.slice(0, n).join(' '));
    if (team) return { name: words.slice(0, n).join(' '), rest: words.slice(n).join(' '), at: games.length === 1 ? sides.findIndex((s) => tri(s) === team) : -1 };
  }
  return null;
}

/** The pick is on a team or the game's score, not on a player. */
export function onTeam(leg: PickOn): boolean {
  const { sport = '', market = '', selection = '' } = leg;
  if (ONE_ON_ONE.test(sport)) return false;
  const on = wordsOf(market);
  const team = teamIn(leg);
  if (team) {
    const said = wordsOf(team.rest);
    // "Spurs 12 reb" is no score; "Spurs 30" on a rebounds market neither
    return onScore(said) && (onScore(on) || said.some((w) => /^(?:ml|moneyline|win|wins|w|pts?|points?)$/.test(w)));
  }
  // only a team has a moneyline or a spread
  if (isMoneyline(on.join(' ')) || (on.length > 0 && on.every((w) => /^(?:team|game|point|points|spread|handicap|hcp|ah|line)$/.test(w)) && on.some((w) => /^(?:spread|handicap|hcp|ah)$/.test(w)))) return true;
  const said = wordsOf(selection);
  if (/^(?:ml|moneyline)$/.test(said.at(-1) ?? '') && said.length > 1) return true;
  // the game's total: no name anywhere, and the market does not say it is a player's points
  const total = (ws: string[]) => ws.some((w) => /^(?:over|under|total|totals|o|u|[ou]\d.*|over\/under|o\/u|tt)$/.test(w));
  const plainTotal = on.every((w) => SCORE_WORD.test(w) || w === 'over/under' || w === 'o/u') && (on.length === 0 || total(on));
  return plainTotal && onScore(said) && (total(said) || total(on));
}

/** What was coming in is a score: any football pick, and one on a team in every other sport. */
export const takesScore = (leg: PickOn): boolean => isFootball(leg.sport ?? '') || onTeam(leg);
