// BT-187: "Copy from a bet…" where a bet goes into a ladder: a pending or a planned bet's pick, as a copy to change. The
// bet copied from is never written; a planned one leaves the plan when the copy is saved, like "Place" does (BT-142).
// The stake, the money, the Ladder tick and the goal are the ladder's: they are not in `COPIED`, so no copy touches them.

import { formatDate } from './dates';
import { betLabel } from './dutch';
import { duplicateForm, type BetForm, type LegForm } from './form';
import { asLegs, type NewLeg } from './ladderLegs';
import { oddsFromText } from './money';
import { normalize } from './normalize';
import { pickForm } from './planForm';
import { tidyText, type NameCasing } from './tidy';
import type { Bet, PlannedBet } from './types';

/** What a copy fills. `confidence` comes from a planned pick only (BT-183), as with "Place". */
const COPIED = ['odds', 'type', 'legs', 'sport', 'game', 'market', 'selection', 'betText', 'part', 'timeLeft', 'had', 'book', 'situation', 'gameDate', 'tvGame', 'special', 'noBrainer', 'confidence'] as const;
export type Copied = Partial<Pick<BetForm, (typeof COPIED)[number]>>;

export type CopySource = { kind: 'pending'; bet: Bet } | { kind: 'planned'; pick: PlannedBet };

export interface CopyRow {
  key: string;
  text: string;
  odds: number | null;
  game: string;
  /** "YYYY-MM-DD"; empty = none. */
  date: string;
  from: CopySource;
}

const games = (b: Bet) => [...new Set(b.legs.map((l) => l.game.trim()).filter(Boolean))].join(' · ');

/** The bets to copy from, newest game day first (none last). `ladder`: the one it goes into, whose own bets are left out. */
export function copyRows(bets: Bet[], planned: PlannedBet[], names?: NameCasing, ladder?: string | null): CopyRow[] {
  const halves = new Set<string>();
  const pending = bets.filter((b) => {
    if (b.result !== 'pending' || (ladder && b.rolloverId === ladder)) return false;
    // the parts of a split shot are one pick
    const was = b.splitFrom?.bet;
    if (!was) return true;
    return !halves.has(was) && !!halves.add(was);
  });
  return [
    ...pending.map((bet) => ({ at: bet.createdAt, row: { key: `bet:${bet.id}`, text: tidyText(bet.betText || betLabel(bet), names) || '(no text)', odds: bet.odds, game: tidyText(games(bet), names), date: bet.gameDate, from: { kind: 'pending' as const, bet } } })),
    ...planned.map((pick) => ({ at: pick.createdAt, row: { key: `plan:${pick.id}`, text: tidyText(pick.selection, names), odds: pick.odds, game: tidyText(pick.game ?? '', names), date: pick.date, from: { kind: 'planned' as const, pick } } })),
  ]
    .sort((a, b) => b.row.date.localeCompare(a.row.date) || b.at.localeCompare(a.at))
    .map((x) => x.row);
}

/** The rows with every word of the search in them. */
export function searchRows(rows: CopyRow[], text: string): CopyRow[] {
  const words = normalize(text).split(/\s+/).filter(Boolean);
  return rows.filter((r) => {
    const all = normalize([r.text, r.game, r.date && formatDate(r.date), r.from.kind, r.from.kind === 'pending' ? r.from.bet.book : ''].join(' '));
    return words.every((w) => all.includes(w));
  });
}

/** What a source says of a bet; a field it does not say is missing. Every leg is pending again: it is a new bet. */
export function copyOf(from: CopySource): Copied {
  if (from.kind === 'planned') return { ...pickForm([from.pick]), legs: [] };
  const { odds, type, legs, sport, game, market, selection, betText, part, timeLeft, had, book, situation, tvGame, special, noBrainer } = duplicateForm(from.bet);
  return { odds, type, legs, ...(type === 'solo' ? { sport, game, market, selection } : {}), betText, part, timeLeft, had, book, situation, gameDate: formatDate(from.bet.gameDate), tvGame, special, noBrainer };
}

/** A field left out is one at its default. */
const DEFAULTS: Partial<Record<(typeof COPIED)[number], unknown>> = { part: 'full', timeLeft: '', had: '', tvGame: false, special: null, confidence: null };
/** As compared: an odds box writes "4.40" as "4.4" when it is left, which is not typing. */
const read = (k: (typeof COPIED)[number], v: unknown): unknown => {
  if (k === 'odds') return oddsFromText(v as string) ?? v;
  if (k === 'legs') return (v as LegForm[]).map((l) => ({ ...l, odds: oddsFromText(l.odds) ?? l.odds }));
  return v ?? DEFAULTS[k];
};
const same = (k: (typeof COPIED)[number], a: unknown, b: unknown) => JSON.stringify(read(k, a)) === JSON.stringify(read(k, b));

/**
 * The form with a copy in it. `base`: the form as it opened, or as the last copy left it, so what differs was typed;
 * `blank`: an empty form. What an earlier copy filled and this one does not say is empty again; what he typed there
 * stays. `typed`: something he typed is replaced, which is asked first.
 */
export function withCopy(f: BetForm, copy: Copied, base: BetForm, blank: BetForm): { form: BetForm; typed: boolean } {
  const form: Record<string, unknown> = { ...f };
  let typed = false;
  for (const k of COPIED) {
    const touched = !same(k, f[k], base[k]);
    if (k in copy) {
      if (touched && !same(k, f[k], copy[k])) typed = true;
      form[k] = copy[k];
    } else if (!touched) form[k] = blank[k];
  }
  return { form: form as unknown as BetForm, typed };
}

/** The same source as legs for the rung being played: a combination gives each of its own; one with no odds has null. */
export function copyLegs(from: CopySource): (Omit<NewLeg, 'odds'> & { odds: number | null })[] {
  if (from.kind === 'planned') return [{ selection: from.pick.selection, odds: from.pick.odds, game: from.pick.game }];
  return asLegs(from.bet).map((l) => ({ selection: l.selection, odds: l.odds, sport: l.sport, game: l.game, market: l.market, part: l.part, timeLeft: l.timeLeft, had: l.had, noBrainer: l.noBrainer }));
}
