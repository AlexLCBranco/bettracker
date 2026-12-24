// The line a selection sets, and the number typed for what happened. On their own so that everything about a leg's
// numbers (src/lib/actuals.ts, src/lib/lineHits.ts, src/lib/had.ts) can read them.

export type LineSide = 'over' | 'under';

export interface Line {
  side: LineSide;
  /** Over: the least final number that wins. Under: the most that wins. */
  needed: number;
}

const NUM = /-?\d+(?:[.,]\d+)?/;
const num = (s: string) => Number(s.replace(',', '.'));

/** Stat words a bare line ends with ("25 pts", "8 assists"). */
const STAT = /^(?:pts?|points?|reb|rebs|rebounds?|ast|asts|ass|assists?|stl|stls|steals?|blk|blks|blocks?|tov|turnovers?|pra|3pm|threes|sog|goals?)$/i;

/**
 * Owner, 2026-12-11: a line with no "+", "over" or "under" is a "+" line: "Morant 25 pts" = 25+. The line is the
 * first number standing on its own (not "+8,5" or "-5", not a period like "4Q" / "2H") with a stat word after it.
 * Never a live "more" bet ("Curry 5 more pts" counts from when it was placed, not the whole game). Null otherwise.
 */
export function bareLine(selection: string): number | null {
  const words = selection.trim().split(/\s+/);
  if (words.some((w) => /^more$/i.test(w))) return null;
  const i = words.findIndex((w) => /^\d+(?:[.,]\d+)?$/.test(w));
  if (i < 0 || !words.slice(i + 1).some((w) => STAT.test(w))) return null;
  return num(words[i]!);
}

/**
 * The line a selection sets, as the whole number it needs: "30+" / "Wemby 30 pts" → over, 30; "over 24.5" → over, 25;
 * "over 24" → over, 25 (24 is a push); "under 24.5" → under, 24; "under 24" → under, 23. Null when it is no line.
 */
export function lineOf(selection: string): Line | null {
  const plus = selection.match(/(\d+(?:[.,]\d+)?)\s*\+/);
  if (plus) return { side: 'over', needed: Math.ceil(num(plus[1]!)) };
  const over = selection.match(/\b(?:over|o)\s*(\d+(?:[.,]\d+)?)/i);
  if (over) return { side: 'over', needed: Math.floor(num(over[1]!)) + 1 };
  const under = selection.match(/\b(?:under|u)\s*(\d+(?:[.,]\d+)?)/i);
  if (under) return { side: 'under', needed: Math.ceil(num(under[1]!)) - 1 };
  // a bare line ("Morant 25 pts") is a "+" line: the same rule inferLegResult uses
  const bare = bareLine(selection);
  return bare == null ? null : { side: 'over', needed: Math.ceil(bare) };
}

/** BT-207: the same, on a bet on part of a game: "8 more pts" is a line too, counted from when it was placed. */
export function partLine(selection: string): Line | null {
  const line = lineOf(selection);
  if (line) return line;
  const more = /(?:^|\s)(\d+(?:[.,]\d+)?)\s+more\b/i.exec(selection) ?? /\bmore\s+(\d+(?:[.,]\d+)?)(?=\s|$)/i.exec(selection);
  return more ? { side: 'over', needed: Math.ceil(num(more[1]!)) } : null;
}

export const meets = (line: Line, got: number) => (line.side === 'over' ? got >= line.needed : got <= line.needed);

/** The final number typed for a leg; null when none (or a score like "111-112"). */
export function finalNumber(actual: string): number | null {
  if (/\d\s*[-x:]\s*\d/i.test(actual)) return null;
  const m = actual.match(NUM);
  return m ? num(m[0]) : null;
}
