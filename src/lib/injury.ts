// The injury label: a bet labelled "injury" (or "injured", "inj", "lesão", "hurt") gets its own chip, a bandage with
// a word of comfort and a running tally of what injuries have cost. Everywhere else it is an ordinary label.
// Injuries are counted by src/lib/labelTally.ts: once per row, whatever carries the label.

import { normalize } from './autocomplete';
import { labelTally, settledProfit } from './labelTally';
import type { DutchNotes } from './dutchNotes';
import type { Bet } from './types';

export const INJURY_LABEL = 'injury';

const WORDS = new Set(['injury', 'injured', 'inj', 'injuries', 'lesao', 'lesionado', 'hurt']);

/** True for the injury label in its spellings, case and accents ignored ("Injured", "lesão"). */
export const isInjuryLabel = (label: string) => WORDS.has(normalize(label).replace(/[^a-z]/g, ''));

/** Words of comfort, one per bet (picked by its id, so it stays put). */
export const INJURY_LINES = [
  'Not your read. His hamstring’s.',
  'The model never saw the stretcher coming.',
  'Left the game in the 1st. Took your bet with him.',
  'Questionable became out. Sorry, champ.',
  'Pulled up limping. So did your bankroll.',
  'Good bet, bad ankle.',
  'No refunds from the medical staff.',
  'Day-to-day for him, one bad day for you.',
  'You picked right. Fate picked the knee.',
  'Ice it. The bet, the player, both.',
] as const;

export function injuryLine(seed: string): string {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return INJURY_LINES[h % INJURY_LINES.length]!;
}

export interface InjuryTally {
  /** Injury rows oldest first (a dutch or rollover counts once), as `r:<rolloverId>` / `d:<dutchId>` / `b:<betId>`. */
  rows: string[];
  /** Every bet's row key. */
  rowOf: Map<string, string>;
  /** Real money net profit of the settled injury bets (bonus wins pay real money; H$ left out). */
  cost: number;
}

export function injuryTally(bets: Bet[], notes: DutchNotes = {}): InjuryTally {
  const { rows, rowOf } = labelTally(bets, notes, (label) => (isInjuryLabel(label) ? [] : null));
  return { rows: rows.map((r) => r.key), rowOf, cost: settledProfit(rows.flatMap((r) => r.bets).filter((b) => b.money !== 'hypothetical')) };
}

const ord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;

/**
 * The chip's tooltip: a word of comfort, which injury this was, and what injuries have cost
 * ("Good bet, bad ankle.\nThe 3rd bet an injury has taken out (of 4) · injuries have cost you R$ 120,00").
 */
export function injuryTitle(bets: Bet[], tally: InjuryTally, fmt: (n: number) => string): string {
  const b = bets[0]!;
  const n = tally.rows.indexOf(tally.rowOf.get(b.id) ?? '') + 1;
  const which = n > 0 ? `The ${ord(n)} bet an injury has taken out (of ${tally.rows.length})` : 'Injury';
  const cost = tally.cost < 0 ? ` · injuries have cost you ${fmt(-tally.cost)}` : tally.cost > 0 ? ` · somehow you are up ${fmt(tally.cost)} on injuries` : '';
  return `${injuryLine(b.dutchId ?? b.id)}\n${which}${cost}`;
}
