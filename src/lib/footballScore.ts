// BT-337: football speaks in scorelines, home team first: the score when a bet on part of a match was placed ("Score coming
// in", `scoreIn` on the leg) and the final one, typed in "What happened". Read together they say what a pick on a team's
// goals (src/lib/teamGoals.ts) needed in its part and got. Nothing is fetched, and no total reads any of it.

import { meets } from './line';
import { PART_LABEL, readPart, type GamePart } from './part';
import { goalsPick, sameTeam } from './teamGoals';
import { gameTeams, isFootball, splitGames } from './tidy';
import type { Leg } from './types';

export interface Scoreline {
  home: number;
  away: number;
}

const SCORE = /(?<![\d.,])(\d{1,2})\s*[-–x:]\s*(\d{1,2})(?![\d.,]*\d)/i;

/** "1-0", "1 - 0", "1x0", "2-1 (pens)"; null when there is no score in it. */
export function readScoreline(text: string | null | undefined): Scoreline | null {
  const m = SCORE.exec(text ?? '');
  return m ? { home: Number(m[1]), away: Number(m[2]) } : null;
}
const said = (s: Scoreline) => `${s.home}-${s.away}`;

/** A score as it is stored: "1x0" → "1-0"; null for anything that is not just one. */
export function readScoreIn(v: unknown): string | null {
  const text = typeof v === 'string' ? v.trim() : '';
  const s = readScoreline(text);
  return s && !text.replace(SCORE, '').trim() ? said(s) : null;
}

export const SCORE_IN_ERROR = 'Score coming in: type it like "1-0", the home team first';

type ScoredLeg = Pick<Leg, 'selection' | 'actual'> & Partial<Pick<Leg, 'sport' | 'game' | 'market' | 'part' | 'scoreIn' | 'result'>>;

export interface GoalsIn {
  /** "needs 1", an under's "max 1". */
  needed: number;
  under: boolean;
  /** The team's goals in the part; null while they cannot be told. */
  got: number | null;
}

/**
 * What a pick on one team's goals needs in its part, and got there. A first half's score is the one at half-time; every
 * later part is the final score less the one coming in. Null for another market, or a side that is not one of the match's two.
 */
export function goalsIn(leg: ScoredLeg): GoalsIn | null {
  const pick = goalsPick({ selection: leg.selection, market: leg.market ?? '', sport: leg.sport ?? '' });
  const games = splitGames(leg.game ?? '');
  const sides = games.length === 1 ? gameTeams(games[0]!) : [];
  const at = pick ? sides.flatMap((s, i) => (sameTeam(pick.who, s) ? [i] : [])) : [];
  if (!pick || at.length !== 1) return null;
  const own = (s: Scoreline | null) => (s ? (at[0] ? s.away : s.home) : null);
  const [before, end] = [own(readScoreline(leg.scoreIn)), own(readScoreline(leg.actual))];
  const part = readPart(leg.part);
  const got = end == null ? null : part === 'full' || part === '1h' || end === 0 ? end : before == null ? null : end - before;
  return { needed: pick.line.needed, under: pick.line.side === 'under', got: got != null && got < 0 ? null : got };
}

const where = (part: GamePart) => (part === 'more' ? 'after the bet' : part === 'et' ? 'in ET' : `in the ${PART_LABEL[part]}`);

/** The match's two scores are both known: they are said as one, "was 0-1 → 1-2". */
export const bothScores = (leg: ScoredLeg): boolean => isFootball(leg.sport ?? '') && readPart(leg.part) !== 'full' && !!readScoreline(leg.scoreIn) && !!readScoreline(leg.actual);

/** The grey words after a football pick on part of a match: "was 0-1 → 1-2 · needed 1 in the 2H · scored 1". '' before any score is typed, and on the full game. */
export function scoreText(leg: ScoredLeg): string {
  const part = readPart(leg.part);
  if (!isFootball(leg.sport ?? '') || part === 'full') return '';
  const [before, end] = [readScoreline(leg.scoreIn), readScoreline(leg.actual)];
  if (!before && !end) return '';
  const goals = goalsIn(leg);
  const over = !!end || (!!leg.result && leg.result !== 'pending');
  const settled = leg.result === 'won' || leg.result === 'lost';
  // a score that does not go with the result is not the one it was settled on
  const got = goals && goals.got != null && !(settled && meets({ side: goals.under ? 'under' : 'over', needed: goals.needed }, goals.got) !== (leg.result === 'won')) ? goals.got : null;
  return [
    before && `was ${said(before)}${end ? ` → ${said(end)}` : ''}`,
    goals && `${goals.under ? 'max' : over ? 'needed' : 'needs'} ${goals.needed} ${where(part)}`,
    got != null && `scored ${got}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** What was typed beside the final score ("2-1, red card"); '' when that was all. */
export const besideScore = (actual: string): string => (actual.replace(SCORE, '').trim() ? actual.trim() : '');

export const scoreHint = (part: GamePart | undefined) => (readPart(part) === '1h' ? 'The score at half-time, home first' : 'The final score, home first');
