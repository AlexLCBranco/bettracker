// BT-337: football speaks in scorelines, home team first: the score when a bet on part of a match was placed ("Score coming
// in", `scoreIn` on the leg) and the final one, typed in "What happened". Read together they say what a pick on a team's
// goals (src/lib/teamGoals.ts) needed in its part and got. Nothing is fetched, and no total reads any of it.
//
// BT-362: a pick on a team has the score coming in on every sport (`takesScore`, src/lib/teamPick.ts), the away team first there,
// as an NBA game is written: in `Scoreline`, `home` is always the number typed first.

import { wrongScore } from './badInfo';
import { meets } from './line';
import { PART_LABEL, readPart, type GamePart } from './part';
import { goalsPick, sameTeam } from './teamGoals';
import { onTeam, takesScore } from './teamPick';
import { gameTeams, isFootball, splitGames } from './tidy';
import type { Leg } from './types';

export interface Scoreline {
  home: number;
  away: number;
}

const SCORE = /(?<![\d.,])(\d{1,3})\s*[-–x:]\s*(\d{1,3})(?![\d.,]*\d)/i;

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

export const scoreInError = (sport: string) => `Score coming in: type it like ${isFootball(sport) ? '"1-0", the home team first' : '"48-52", the away team first'}`;

type ScoredLeg = Pick<Leg, 'selection' | 'actual'> & Partial<Pick<Leg, 'sport' | 'game' | 'market' | 'part' | 'scoreIn' | 'result' | 'facts'>>;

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

/** The final score typed in "What happened". Outside football the number there can be the quarter's own: only one the score coming in can have grown to. */
function finalScore(leg: ScoredLeg): Scoreline | null {
  const end = readScoreline(leg.actual);
  if (isFootball(leg.sport ?? '') || !end) return end;
  const before = readScoreline(leg.scoreIn);
  return before && end.home >= before.home && end.away >= before.away ? end : null;
}

/** The match's two scores are both known: they are said as one, "was 0-1 → 1-2". */
export const bothScores = (leg: ScoredLeg): boolean => takesScore(leg) && readPart(leg.part) !== 'full' && !!readScoreline(leg.scoreIn) && !!finalScore(leg);

/** BT-362: " (thought 48-52)": the score he had typed, where the box score's was another (src/lib/hadCheck.ts). */
const thought = (leg: ScoredLeg) => (wrongScore(leg) ? ` (thought ${leg.facts!.score!.typed})` : '');

/** The grey words after a football pick (BT-362: any on a team, once its score coming in is there) on part of a match: "was 0-1 → 1-2 · needed 1 in the 2H · scored 1". '' before any score is typed, and on the full game. */
export function scoreText(leg: ScoredLeg): string {
  const part = readPart(leg.part);
  const football = isFootball(leg.sport ?? '');
  if (part === 'full' || (!football && (!leg.scoreIn || !onTeam(leg)))) return '';
  const [before, end] = [readScoreline(leg.scoreIn), finalScore(leg)];
  if (!before && !end) return '';
  const goals = goalsIn(leg);
  const over = !!end || (!!leg.result && leg.result !== 'pending');
  const settled = leg.result === 'won' || leg.result === 'lost';
  // a score that does not go with the result is not the one it was settled on
  const got = goals && goals.got != null && !(settled && meets({ side: goals.under ? 'under' : 'over', needed: goals.needed }, goals.got) !== (leg.result === 'won')) ? goals.got : null;
  return [
    before && `was ${said(before)}${thought(leg)}${end ? ` → ${said(end)}` : ''}`,
    goals && `${goals.under ? 'max' : over ? 'needed' : 'needs'} ${goals.needed} ${where(part)}`,
    got != null && `scored ${got}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** What was typed beside the final score ("2-1, red card"); '' when that was all. */
export const besideScore = (actual: string): string => (actual.replace(SCORE, '').trim() ? actual.trim() : '');

export const scoreHint = (part: GamePart | undefined) => (readPart(part) === '1h' ? 'The score at half-time, home first' : 'The final score, home first');
