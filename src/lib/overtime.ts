// BT-104: the overtime mark. A bet (or one leg of a combination, or one split of a dutch) whose game went to overtime
// can say whether overtime is what won it, what lost it, or the bet was already decided before it. Not the same as
// "Part of game → OT" (src/lib/part.ts), which is a bet ON the overtime period.

import type { Bet, Result } from './types';

export const OVERTIME_MARKS = ['won', 'lost', 'decided'] as const;
export type OvertimeMark = (typeof OVERTIME_MARKS)[number];

export const isOvertimeMark = (v: unknown): v is OvertimeMark => OVERTIME_MARKS.includes(v as OvertimeMark);

export const OVERTIME_LABEL: Record<OvertimeMark, string> = {
  won: 'OT won it',
  lost: 'OT lost it',
  decided: 'OT, already decided',
};

export const OVERTIME_HINT: Record<OvertimeMark, string> = {
  won: 'Went to overtime, and overtime is what won it',
  lost: 'Went to overtime, and overtime is what lost it',
  decided: 'Went to overtime, but the bet was already decided before it',
};

/** The marks that fit a result: all three while pending; "won it" only on a win, "lost it" only on a loss. */
export function overtimeChoices(result: Result): OvertimeMark[] {
  switch (result) {
    case 'pending':
      return ['won', 'lost', 'decided'];
    case 'won':
    case 'half-won':
      return ['won', 'decided'];
    case 'lost':
    case 'half-lost':
      return ['lost', 'decided'];
    default:
      return ['decided'];
  }
}

/** Reads a stored / sent mark; one that does not fit the result is dropped. */
export function readOvertime(v: unknown, result: Result): OvertimeMark | null {
  return isOvertimeMark(v) && overtimeChoices(result).includes(v) ? v : null;
}

/** A bet's mark: its own, or what its legs' marks add up to (a leg's "won it" on a won combination, etc). */
export function overtimeOf(b: Pick<Bet, 'overtime' | 'legs' | 'result'>): OvertimeMark | null {
  if (b.overtime) return b.overtime;
  const marks = b.legs.map((l) => l.overtime).filter((m): m is OvertimeMark => !!m);
  if (!marks.length) return null;
  const fits = overtimeChoices(b.result);
  if (marks.includes('lost') && fits.includes('lost')) return 'lost';
  if (marks.includes('won') && fits.includes('won')) return 'won';
  return 'decided';
}

/** A leg's mark as stored on the leg: left out when there is none. */
export const legMark = (m: OvertimeMark | null | undefined) => (m ? { overtime: m } : {});

/** BT-267: the overtime of a bet with legs, in words: the mark all share, or each one once in leg order. */
export function overtimeOfLegs(legs: { overtime?: OvertimeMark | null }[]): string {
  const said = [...new Set(legs.map((l) => (l.overtime ? OVERTIME_LABEL[l.overtime] : 'No OT')))];
  return said.length > 1 ? `Mixed: ${said.join(' · ')}` : (said[0] ?? '');
}
