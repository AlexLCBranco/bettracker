// BT-187: "Copy from a bet…" where a bet goes into a ladder: a logged or a planned bet's pick, as a copy to change. The
// bet copied from is never written; a planned one leaves the plan when the copy is saved, like "Place" does (BT-142).
// BT-198: a settled bet brings its result too, and a dutch is one source, copied in the Betting Tool (src/lib/dutchCopy.ts).
// The stake, the money, the Ladder tick and the goal are the ladder's: they are not in `COPIED`, so no copy touches them.

import { formatDate, parseDateInput } from './dates';
import { betLabel, dutchSummary } from './dutch';
import { dutchName } from './dutchName';
import type { DutchNotes } from './dutchNotes';
import { duplicateForm, emptyLeg, formFromBet, withAutoText, withLegs, withPartOnLegs, withTwoRows, type BetForm, type LegForm } from './form';
import { asLegs, type NewLeg } from './ladderLegs';
import { oddsFromText } from './money';
import { asRows, rungOdds } from './nextRung';
import { normalize } from './normalize';
import { pickForm } from './planForm';
import { tidyText, type NameCasing } from './tidy';
import type { Bet, PlannedBet, Result } from './types';

/** What a copy fills. `confidence` comes from a planned pick only (BT-183), as with "Place". */
const COPIED = ['odds', 'type', 'legs', 'sport', 'game', 'market', 'selection', 'betText', 'part', 'timeLeft', 'had', 'minIn', 'league', 'spot', 'book', 'situation', 'gameDate', 'tvGame', 'special', 'noBrainer', 'confidence', 'result', 'cashout', 'actual', 'overtime', 'label', 'labelWhy', 'labelReasons', 'labelInjury', 'placedDate'] as const;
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
    const { odds, type, legs, sport, game, market, selection, betText, part, timeLeft, had, minIn, league, spot, book, situation, gameDate, tvGame, special, noBrainer, result, actual, overtime, label, labelWhy, labelReasons, labelInjury, placedDate } = formFromBet(from.bet);
    return { odds, type, legs, ...(type === 'solo' ? { sport, game, market, selection } : {}), betText, part, timeLeft, had, minIn, league, spot, book, situation, gameDate, tvGame, special, noBrainer, result, actual, overtime, label, labelWhy, labelReasons, labelInjury, placedDate };
  }
  const { odds, type, legs, sport, game, market, selection, betText, part, timeLeft, had, league, spot, book, situation, tvGame, special, noBrainer } = duplicateForm(from.bet);
  return { odds, type, legs, ...(type === 'solo' ? { sport, game, market, selection } : {}), betText, part, timeLeft, had, league, spot, book, situation, gameDate: formatDate(from.bet.gameDate), tvGame, special, noBrainer };
}

/** A field left out is one at its default. */
const DEFAULTS: Partial<Record<(typeof COPIED)[number], unknown>> = { part: 'full', timeLeft: '', had: '', minIn: '', league: '', spot: '', tvGame: false, special: null, confidence: null, overtime: null, labelWhy: '', labelReasons: [], labelInjury: null };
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

/** BT-265: a bet or planned pick copied into a form; its `id` is on what it filled (`copied` on the leg rows, or on the form for the solo boxes). */
export type CopiedFrom = { id: string } & ({ bet: Bet; pick?: undefined } | { pick: PlannedBet; bet?: undefined });
export const copiedFrom = (from: PickSource): CopiedFrom => (from.kind === 'planned' ? { id: `plan:${from.pick.id}`, pick: from.pick } : { id: `bet:${from.bet.id}`, bet: from.bet });
/** The copies still in the form: one whose every leg was taken off again is not (its original must not be deleted, nor its pick leave the plan). */
export const stillIn = (f: BetForm, copied: CopiedFrom[]) => copied.filter((c) => f.copied === c.id || (f.type === 'combination' && f.legs.some((l) => l.copied === c.id)));

/** How a settled bet's leg went; a cash-out or half result is no leg's. */
const wentOf = (b: Bet, r: Result): Result => (r === 'won' || r === 'lost' || r === 'void' ? r : b.result === 'won' ? 'won' : 'pending');

/** A row a copy may go in: anything typed in one of these four keeps it out. */
const free = (l: Partial<LegForm>) => ![l.game, l.market, l.selection, l.odds].some((x) => x?.trim());

/** Rows with the copied ones in them: the empty ones first, then new ones at the end. */
export function fillRows<T>(rows: T[], add: T[], isFree: (row: T) => boolean): T[] {
  const left = [...add];
  return [...rows.map((r) => (left.length && isFree(r) ? left.shift()! : r)), ...left];
}

/** A source as leg rows of the form. A combination logged with no legs gives none. */
function rowsOf(from: PickSource, blank: BetForm): LegForm[] {
  const { id } = copiedFrom(from);
  const f = withPartOnLegs({ ...blank, ...copyOf(from) });
  // a quick-added bet has its pick in the text only
  const rows = asRows(f.type === 'solo' ? { ...f, selection: f.selection || f.betText } : f).legs;
  return rows.map((l) => ({ ...l, copied: id, ...(from.kind === 'settled' ? { result: wentOf(from.bet, f.type === 'solo' ? from.bet.result : l.result) } : {}) }));
}

const resultOf = (legs: LegForm[]): Result => {
  const all = legs.filter((l) => !free(l)).map((l) => l.result);
  if (all.includes('lost')) return 'lost';
  if (!all.length || all.includes('pending')) return 'pending';
  return all.every((r) => r === 'void') ? 'void' : 'won';
};

/**
 * BT-265: a copy into the form. A Solo is filled whole, as is a combination with no leg typed (its first empty rows);
 * `typed` then says something he typed is replaced. With a leg in it already the copy is `added`: it goes in the next
 * empty rows, no other leg changes, the total is worked out again, and what is said of the whole bet stays.
 */
export function copyInto(f: BetForm, from: PickSource, base: BetForm, blank: BetForm, sport: string, stake: number | null): { form: BetForm; typed: boolean; added: boolean } {
  const { id } = copiedFrom(from);
  const copy = copyOf(from);
  const rate = cashRate(from);
  if (rate != null) copy.cashout = cashText(rate, stake);
  const legs = rowsOf(from, blank);
  if (f.type === 'solo') {
    const { form, typed } = withCopy(f, copy, base, blank);
    return { form: withAutoText(withTwoRows(form.type === 'solo' || !legs.length ? { ...form, copied: id } : withPartOnLegs({ ...form, copied: undefined, legs }), sport)), typed, added: false };
  }
  // a combination copied with no legs of its own is a leg once another joins it
  const rows = f.copied && f.legs.every(free) ? fillRows(f.legs, [{ ...emptyLeg(sport), selection: f.betText, odds: f.odds, copied: f.copied }], free) : f.legs;
  if (rows.every(free)) {
    const said = { ...copy };
    // a solo's pick is all on its row
    if (copy.type === 'solo') for (const k of ['sport', 'game', 'market', 'selection', 'part', 'timeLeft', 'had', 'minIn', 'league', 'spot', 'actual', 'overtime'] as const) delete said[k];
    // rows with none of the four typed are no loss
    const { form, typed } = withCopy({ ...f, legs: base.legs }, { ...said, type: 'combination', legs: fillRows(rows, legs, free) }, base, blank);
    return { form: withAutoText(withTwoRows({ ...withPartOnLegs(form), copied: legs.length ? undefined : id }, sport)), typed, added: false };
  }
  const mine = (k: (typeof COPIED)[number]) => !same(k, f[k], base[k]);
  const all = fillRows(rows, legs.length ? legs : [{ ...emptyLeg(sport), selection: copy.betText ?? '', odds: copy.odds ?? '', copied: id }], free);
  const total = rungOdds(all);
  const days = [f.gameDate, copy.gameDate ?? ''].map((d) => (d.trim() ? parseDateInput(d) : null) ?? '');
  return {
    form: {
      ...withLegs(f, all, true),
      copied: undefined,
      odds: total == null ? '' : String(total),
      // the text an earlier copy came with names that one only
      betText: mine('betText') ? f.betText : '',
      ...(mine('result') ? {} : { result: resultOf(all), cashout: '' }),
      // a bet is over when its last game is
      ...(days[1]! > days[0]! ? { gameDate: formatDate(days[1]!) } : {}),
      ...(copy.tvGame ? { tvGame: true } : {}),
      ...(copy.special ? { special: [...new Set([...(f.special ?? []), ...copy.special])] } : {}),
    },
    typed: false,
    added: true,
  };
}

/** What the form is read against after a copy was added: what he typed before it still differs. */
export const baseAfter = (f: BetForm, base: BetForm, form: BetForm): BetForm => ({ ...form, ...Object.fromEntries(COPIED.filter((k) => !same(k, f[k], base[k])).map((k) => [k, base[k]])) });

/** The same source as legs for the rung being played: a combination gives each of its own; one with no odds has null. A settled bet's legs keep how they went (won, lost or void: a cash-out or half result is no leg's). */
export function copyLegs(from: PickSource): (Omit<NewLeg, 'odds'> & { odds: number | null })[] {
  if (from.kind === 'planned') return [{ selection: from.pick.selection, odds: from.pick.odds, game: from.pick.game, spot: from.pick.spot, ...(from.pick.why ? { why: from.pick.why } : {}) }];
  return asLegs(from.bet).map((l) => ({
    selection: l.selection,
    odds: l.odds,
    sport: l.sport,
    game: l.game,
    market: l.market,
    part: l.part,
    timeLeft: l.timeLeft,
    had: l.had,
    scoreIn: l.scoreIn,
    league: l.league,
    spot: l.spot,
    noBrainer: l.noBrainer,
    ...(from.kind === 'settled' ? { result: wentOf(from.bet, l.result), minIn: l.minIn, actual: l.actual, overtime: l.overtime ?? null } : {}),
  }));
}
