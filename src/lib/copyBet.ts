// BT-187: "Copy from a bet…" where a bet goes into a ladder: a logged or a planned bet's pick, as a copy to change. The
// bet copied from is never written; a planned one leaves the plan when the copy is saved, like "Place" does (BT-142).
// BT-198: a settled bet brings its result too, and a dutch is one source, copied in the Betting Tool (src/lib/dutchCopy.ts).
// The stake, the money, the Ladder tick and the goal are the ladder's: they are not in `COPIED`, so no copy touches them.

import { formatDate } from './dates';
import { betLabel, dutchSummary } from './dutch';
import { dutchName } from './dutchName';
import type { DutchNotes } from './dutchNotes';
import { duplicateForm, formFromBet, type BetForm, type LegForm } from './form';
import { asLegs, type NewLeg } from './ladderLegs';
import { oddsFromText } from './money';
import { normalize } from './normalize';
import { pickForm } from './planForm';
import { tidyText, type NameCasing } from './tidy';
import type { Bet, PlannedBet, Result } from './types';

/** What a copy fills. `confidence` comes from a planned pick only (BT-183), as with "Place". */
const COPIED = ['odds', 'type', 'legs', 'sport', 'game', 'market', 'selection', 'betText', 'part', 'timeLeft', 'had', 'book', 'situation', 'gameDate', 'tvGame', 'special', 'noBrainer', 'confidence', 'result', 'cashout', 'actual', 'overtime', 'label', 'labelWhy', 'labelReasons', 'placedDate'] as const;
export type Copied = Partial<Pick<BetForm, (typeof COPIED)[number]>>;

export type DutchSource = { kind: 'dutch'; dutch: string; bets: Bet[]; name: string };
export type PickSource = { kind: 'pending' | 'settled'; bet: Bet } | { kind: 'planned'; pick: PlannedBet };
export type CopySource = PickSource | DutchSource;

/** The logged bets a copy was made from; none for a planned one. */
export const betsOfSource = (from: CopySource): Bet[] => (from.kind === 'planned' ? [] : from.kind === 'dutch' ? from.bets : [from.bet]);

export interface CopyRow {
  key: string;
  text: string;
  odds: number | null;
  game: string;
  /** "YYYY-MM-DD"; empty = none. */
  date: string;
  /** Nothing in it is pending. */
  settled: boolean;
  from: CopySource;
}

const games = (bets: Bet[]) => [...new Set(bets.flatMap((b) => b.legs).map((l) => l.game.trim()).filter(Boolean))].join(' · ');

/**
 * The bets to copy from, newest game day first (none last), a day's settled ones after the others. A dutch is one row.
 * `ladder`: the one it goes into, whose own bets are left out.
 */
export function copyRows(bets: Bet[], planned: PlannedBet[], names?: NameCasing, ladder?: string | null, notes: DutchNotes = {}): CopyRow[] {
  const dutches = new Map<string, Bet[]>();
  for (const b of bets) if (b.dutchId) dutches.set(b.dutchId, [...(dutches.get(b.dutchId) ?? []), b]);
  // the parts of a split shot are one pick, and so are a dutch's splits
  const seen = new Set<string>();
  const again = (key: string) => seen.has(key) || !seen.add(key);
  const logged = bets.flatMap((b): { at: string; row: CopyRow }[] => {
    const splits = (b.dutchId && dutches.get(b.dutchId)) || [b];
    if (ladder && splits.some((x) => x.rolloverId === ladder)) return [];
    const settled = splits.every((x) => x.result !== 'pending');
    if (splits.length > 1) {
      if (again(`dutch:${b.splitFrom?.dutch ?? b.dutchId}`)) return [];
      const own = [...splits].sort((x, y) => x.createdAt.localeCompare(y.createdAt) || x.id.localeCompare(y.id));
      const name = dutchName(notes[b.dutchId!], own, names);
      return [{ at: own.at(-1)!.createdAt, row: { key: `dutch:${b.dutchId}`, text: name, odds: dutchSummary(own).combinedOdds, game: tidyText(games(own), names), date: own.map((x) => x.gameDate).sort()[0]!, settled, from: { kind: 'dutch', dutch: b.dutchId!, bets: own, name } } }];
    }
    if (b.splitFrom && again(`bet:${b.splitFrom.bet}`)) return [];
    return [{ at: b.createdAt, row: { key: `bet:${b.id}`, text: tidyText(b.betText || betLabel(b), names) || '(no text)', odds: b.odds, game: tidyText(games([b]), names), date: b.gameDate, settled, from: { kind: settled ? 'settled' : 'pending', bet: b } } }];
  });
  return [
    ...logged,
    ...planned.map((pick) => ({ at: pick.createdAt, row: { key: `plan:${pick.id}`, text: tidyText(pick.selection, names), odds: pick.odds, game: tidyText(pick.game ?? '', names), date: pick.date, settled: false, from: { kind: 'planned' as const, pick } } })),
  ]
    .sort((a, b) => b.row.date.localeCompare(a.row.date) || Number(a.row.settled) - Number(b.row.settled) || b.at.localeCompare(a.at))
    .map((x) => x.row);
}

/** The rows shown: the first `n` still to play and the first `n` settled, so years of settled bets never push a pick with no day out. */
export function topRows(rows: CopyRow[], n: number): CopyRow[] {
  const left = { open: n, settled: n };
  return rows.filter((r) => left[r.settled ? 'settled' : 'open']-- > 0);
}

export const copyState = (r: CopyRow) => (r.from.kind === 'planned' ? 'Planned' : r.settled ? 'Settled' : 'Pending');

/** The rows with every word of the search in them. */
export function searchRows(rows: CopyRow[], text: string): CopyRow[] {
  const words = normalize(text).split(/\s+/).filter(Boolean);
  return rows.filter((r) => {
    const all = normalize([r.text, r.game, r.date && formatDate(r.date), copyState(r), r.from.kind === 'dutch' ? 'dutch' : '', ...betsOfSource(r.from).map((b) => b.book)].join(' '));
    return words.every((w) => all.includes(w));
  });
}

/** What a cashed-out bet gave back per unit staked: the copy's cash-out follows its own stake. Null = not cashed out. */
export const cashRate = (from: PickSource): number | null => (from.kind === 'settled' && from.bet.result === 'cash-out' && from.bet.cashout != null && from.bet.stake > 0 ? from.bet.cashout / from.bet.stake : null);
export const cashText = (rate: number, stake: number | null): string => (stake ? String(Math.round(rate * stake * 100) / 100) : '');

/** What a source says of a bet; a field it does not say is missing. A pending bet's legs are all pending again: it is a new bet. A settled one comes with its results and label, and the day it was placed. */
export function copyOf(from: PickSource): Copied {
  if (from.kind === 'planned') return { ...pickForm([from.pick]), legs: [] };
  if (from.kind === 'settled') {
    const { odds, type, legs, sport, game, market, selection, betText, part, timeLeft, had, book, situation, gameDate, tvGame, special, noBrainer, result, actual, overtime, label, labelWhy, labelReasons, placedDate } = formFromBet(from.bet);
    return { odds, type, legs, ...(type === 'solo' ? { sport, game, market, selection } : {}), betText, part, timeLeft, had, book, situation, gameDate, tvGame, special, noBrainer, result, actual, overtime, label, labelWhy, labelReasons, placedDate };
  }
  const { odds, type, legs, sport, game, market, selection, betText, part, timeLeft, had, book, situation, tvGame, special, noBrainer } = duplicateForm(from.bet);
  return { odds, type, legs, ...(type === 'solo' ? { sport, game, market, selection } : {}), betText, part, timeLeft, had, book, situation, gameDate: formatDate(from.bet.gameDate), tvGame, special, noBrainer };
}

/** A field left out is one at its default. */
const DEFAULTS: Partial<Record<(typeof COPIED)[number], unknown>> = { part: 'full', timeLeft: '', had: '', tvGame: false, special: null, confidence: null, overtime: null, labelWhy: '', labelReasons: [] };
/** As compared: an odds box writes "4.40" as "4.4" when it is left, which is not typing. */
const read = (k: (typeof COPIED)[number], v: unknown): unknown => {
  if (k === 'odds') return oddsFromText(v as string) ?? v;
  if (k === 'legs') return (v as LegForm[]).map((l) => ({ ...l, odds: oddsFromText(l.odds) ?? l.odds }));
  return v ?? DEFAULTS[k];
};
const same = (k: (typeof COPIED)[number], a: unknown, b: unknown) => JSON.stringify(read(k, a)) === JSON.stringify(read(k, b));

/** Something a copy fills was typed by hand since. */
export const typedOver = (f: BetForm, base: BetForm) => COPIED.some((k) => !same(k, f[k], base[k]));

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

/** The same source as legs for the rung being played: a combination gives each of its own; one with no odds has null. A settled bet's legs keep how they went (won, lost or void: a cash-out or half result is no leg's). */
export function copyLegs(from: PickSource): (Omit<NewLeg, 'odds'> & { odds: number | null })[] {
  if (from.kind === 'planned') return [{ selection: from.pick.selection, odds: from.pick.odds, game: from.pick.game }];
  const how = (r: Result): Result => (r === 'won' || r === 'lost' || r === 'void' ? r : from.bet.result === 'won' ? 'won' : 'pending');
  return asLegs(from.bet).map((l) => ({
    selection: l.selection,
    odds: l.odds,
    sport: l.sport,
    game: l.game,
    market: l.market,
    part: l.part,
    timeLeft: l.timeLeft,
    had: l.had,
    noBrainer: l.noBrainer,
    ...(from.kind === 'settled' ? { result: how(l.result), actual: l.actual, overtime: l.overtime ?? null } : {}),
  }));
}
