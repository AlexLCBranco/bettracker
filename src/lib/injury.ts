// The injury label: a bet labelled "injury" (or "injured", "inj", "lesão", "hurt") gets its own chip, a bandage with
// a word of comfort and a running tally of what injuries have cost. Everywhere else it is an ordinary label.
//
// Counting an injury once: the label can sit on a bet, on a dutch as a whole or on a rollover as a whole (dutchNotes).
// The tally counts ROWS, never labels: a row is what the Bets table shows as one bet (a rollover with everything under
// it, a dutch with its splits, a dutch and the shot one of its splits started together, else the bet). However many
// labels on a row say injury, it is one injury, and each of its bets' money is added once.

import { normalize } from './autocomplete';
import { profit } from './money';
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

/**
 * Each bet's row key: `r:<rolloverId>`, `d:<dutchId>` or `b:<betId>`. A bet in both a dutch and a rollover (a dutch
 * leg of a shot, or a split banked into a shot) joins the two into one row, named by the dutch.
 */
function rowKeys(bets: Bet[]): Map<string, string> {
  const parent = new Map<string, string>();
  const find = (k: string): string => {
    let r = k;
    while (parent.has(r)) r = parent.get(r)!;
    return r;
  };
  for (const b of bets) {
    if (!b.dutchId || !b.rolloverId) continue;
    const d = find(`d:${b.dutchId}`);
    const r = find(`r:${b.rolloverId}`);
    if (d !== r) parent.set(d < r ? r : d, d < r ? d : r);
  }
  return new Map(bets.map((b) => [b.id, find(b.rolloverId ? `r:${b.rolloverId}` : b.dutchId ? `d:${b.dutchId}` : `b:${b.id}`)]));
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
  const rowOf = rowKeys(bets);
  // a label typed on the dutch or the rollover covers every bet of it
  const own = (id: string | null | undefined) => !!id && isInjuryLabel(notes[id]?.label ?? '');
  const hurt = bets.filter((b) => isInjuryLabel(b.label) || own(b.dutchId) || own(b.rolloverId));
  const first = new Map<string, string>();
  let cost = 0;
  for (const b of hurt) {
    const k = rowOf.get(b.id)!;
    const at = `${b.placedDate} ${b.createdAt}`;
    if (!first.has(k) || at < first.get(k)!) first.set(k, at);
    if (b.money !== 'hypothetical' && b.result !== 'pending') cost += profit(b);
  }
  const rows = [...first].sort((a, b) => a[1].localeCompare(b[1])).map(([k]) => k);
  return { rows, rowOf, cost: Math.round(cost * 100) / 100 };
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
