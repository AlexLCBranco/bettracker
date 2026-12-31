// BT-336, BT-337: "Brighton G", "Brighton 2h G", "Brighton 2G", "Brighton over 1.5 goals": a football pick on the goals of one
// team (or player), read as who it is about and how many it needs. The one place for how these are written.

import type { Line } from './line';
import { normalize } from './normalize';
import { isFootball } from './tidy';
import type { Leg } from './types';

export interface GoalsPick {
  /** The team or player, as typed. */
  who: string;
  line: Line;
  /** "over 1", "under 2": that many gives the stake back. */
  push: boolean;
}

const PART = '(?:[12]h|et)';
const NUMBER = '(?:(over|under|o|u)\\s*)?(\\d+(?:[.,]\\d+)?)?\\s*\\+?';
/** The words that say goals: "G", "2h G", "2G", "over 1.5 goals", "2 goals in the 2h". */
const GOALS = new RegExp(`(?:^|\\s)(?:${PART}\\s+)?(?:to\\s+score\\s+)?${NUMBER}\\s*(?:more\\s+)?(?:g|gols?|goals?)(?:\\s+(?:in\\s+(?:the\\s+)?)?${PART})?$`, 'i');
const LINE = new RegExp(`(?:^|\\s)(?:${PART}\\s+)?(?:(over|under|o|u)\\s*)?(\\d+(?:[.,]\\d+)?)\\s*\\+?$`, 'i');
/** Words no name has: "Both teams to score", "Over 2.5 total". */
const NO_NAME = /\d|\b(?:both|teams?|score|btts|yes|no|total|over|under|match|game|any|either|first|last|next)\b/i;

function lineOf(side: string | undefined, n: string | undefined): Pick<GoalsPick, 'line' | 'push'> {
  const num = n ? Number(n.replace(',', '.')) : 1;
  const whole = Number.isInteger(num);
  if (/^u/i.test(side ?? '')) return { line: { side: 'under', needed: Math.ceil(num) - 1 }, push: whole };
  if (/^o/i.test(side ?? '')) return { line: { side: 'over', needed: Math.floor(num) + 1 }, push: whole };
  return { line: { side: 'over', needed: Math.ceil(num) }, push: false };
}

/** Null when the leg is no football pick on one side's goals. */
export function goalsPick(leg: Pick<Leg, 'selection' | 'market' | 'sport'>): GoalsPick | null {
  if (!isFootball(leg.sport)) return null;
  const text = leg.selection.trim().replace(/\s+/g, ' ');
  const market = GOALS.exec(leg.market.trim().replace(/\s+/g, ' '));
  let m = GOALS.exec(text);
  let who = m ? text.slice(0, m.index).trim() : text;
  // the market says goals, and the selection only who, or who and how many
  if (!m) {
    if (!market || market.index > 0) return null;
    m = LINE.exec(text);
    if (m) who = text.slice(0, m.index).trim();
    else m = market;
  }
  if (!who || who.split(' ').length > 4 || NO_NAME.test(who)) return null;
  return { who, ...lineOf(m[1], m[2]) };
}

const words = (s: string) => normalize(s).split(/\s+/);
const starts = (a: string[], b: string[]) => b.every((w, i) => a[i] === w);
/** The same team, one of the two maybe written with its first words only ("Brighton", "Brighton Hove"). */
export const sameTeam = (a: string, b: string) => {
  const [x, y] = [words(a), words(b)];
  return starts(x, y) || starts(y, x);
};
