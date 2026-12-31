// BT-353: what the forms fill in by themselves from what is typed: the part of the game a pick says ("Maxey 3 2h ass"), and
// the result of a pick already settled on another bet. Drawn over the form as typed, never written into it, so it follows
// the text until the box is set by hand (`partHeld`, `resultHeld`, `actualHeld`). Nothing here is for a saved bet's own picks.

import { draftPart, draftToBets, resolvedPicks, type DraftLeg, type DutchDraft, type DutchDraftRow } from './dutch';
import { parseDateInput } from './dates';
import { resultOf as resultOfLegs } from './dutchCopy';
import { sidesOf } from './bigSwings';
import { readScoreIn } from './footballScore';
import { typedLegs, type BetForm, type LegForm } from './form';
import { countsOf, pickText, readHad } from './had';
import { oddsFromText, parseNumber } from './money';
import { normalize } from './normalize';
import { guessPart, readPart } from './part';
import { carried } from './sameActual';
import type { SameNames } from './sameNames';
import { readPick, samePick, TRAVELS, type PickBet, type PickLeg } from './samePick';
import { isFootball } from './tidy';
import { RESULT_LABEL, type Bet, type Leg, type Result } from './types';
import { reducedOdds } from './voidLegs';

// ---- The part of the game ----

type Said = Pick<LegForm, 'selection' | 'market' | 'part' | 'timeLeft' | 'partHeld'> & { betText?: string };
const textOf = (l: Said) => `${pickText(l.selection, l.betText ?? '')} ${l.market}`.trim();
const withPart = <T extends Said>(l: T, opened: ReadonlySet<string> | null): T => {
  if (l.partHeld || readPart(l.part) !== 'full' || opened?.has(textOf(l))) return l;
  const said = guessPart(textOf(l));
  return said ? { ...l, ...said } : l;
};

/** The picks a saved bet was opened with: those say nothing by themselves ("Fix old bets" has them). */
export const openedPicks = (f: BetForm): Set<string> => new Set((f.type === 'solo' ? [f] : f.legs).map(textOf));

/** The form with each pick on the part its words say, while it is on Full game and its chips were not clicked. */
export function withParts(f: BetForm, opened: ReadonlySet<string> | null = null): BetForm {
  if (f.type === 'solo') return withPart(f, opened);
  const legs = f.legs.map((l) => withPart(l, opened));
  return legs.every((l, i) => l === f.legs[i]) ? f : { ...f, legs };
}

/** What a leg of the draft says by itself; null when the dutch, or the leg, has a part already. `autoMarket`: the market was written from the selections, so it says nothing of its own. */
function legSays(d: DutchDraft, l: DraftLeg, market: string | null, autoMarket: boolean) {
  return d.partHeld || readPart(d.part) !== 'full' || l.part ? null : guessPart(`${l.selection} ${autoMarket ? '' : (market ?? '')}`);
}

/** The same for a dutch: a part every split says is the dutch's, else each has its own. Of an edited dutch only the splits added. */
export function withDraftParts(d: DutchDraft, autoMarket: boolean): DutchDraft {
  const markets = resolvedPicks(d, 'market');
  const saved = d.rows.some((r) => r.betId);
  const own = d.rows.map((r, i) => r.legs.map((l, k) => (r.betId ? null : legSays(d, l, markets.rows[i]![k]!.value, autoMarket))));
  const shared = d.shared.map((l, k) => (saved ? null : legSays(d, l, markets.shared[k]!.value, autoMarket)));
  const all = own.flat();
  if (![...all, ...shared].some(Boolean)) return d;
  const put = (l: DraftLeg, said: ReturnType<typeof guessPart>) => (said ? { ...l, ...said } : l);
  const first = all[0];
  const one = first && !saved && d.rows.length > 1 && all.every((s) => s?.part === first.part && s.timeLeft === first.timeLeft) ? first : null;
  return { ...d, ...one, rows: one ? d.rows : d.rows.map((r, i) => ({ ...r, legs: r.legs.map((l, k) => put(l, own[i]![k]!)) })), shared: d.shared.map((l, k) => put(l, shared[k]!)) };
}

/** A part picked on one leg: the same as the dutch's it follows it again, unless its own words would then say another. `market`: its market when that was typed. */
export function pickedPart(typed: DutchDraft, shown: DutchDraft, l: DraftLeg, market: string, part: NonNullable<DraftLeg['part']>, shared: boolean): Partial<DraftLeg> {
  const follows = part !== 'more' && part === draftPart(shown, { ...l, part: undefined }, shared).part;
  const says = !typed.partHeld && readPart(typed.part) === 'full' && guessPart(`${l.selection} ${market}`);
  return follows && !says ? { part: undefined, timeLeft: undefined } : { part, timeLeft: '' };
}

// ---- The result of the same pick ----

export interface Known {
  result: Result;
  /** What happened, as this pick takes it; '' = not known, or his bets say different numbers. */
  actual: string;
}

export const knownText = (r: Result) => `${RESULT_LABEL[r]}: from your other bet on this pick`;

/** How a leg went: one nobody marked on a combination that won did win. */
const wentOf = (b: Bet, l: Leg): Result => (b.type === 'solo' ? b.result : l.result === 'pending' && b.result === 'won' ? 'won' : l.result);
const dayOf = (b: Pick<Bet, 'gameDate' | 'placedDate'>) => b.gameDate || b.placedDate;

/**
 * What the settled bets say of each pick of bets not saved yet, leg by leg: null when none is on the very same pick, or two
 * disagree. As in BT-336 a cash-out, a half and a win by an early lead say nothing.
 */
export function knownResults(inputs: PickBet[], bets: Bet[], teams: Map<string, string>, same: SameNames = {}): (Known | null)[][] {
  const days = new Set(inputs.map(dayOf));
  const settled = bets.flatMap((b) => (days.has(dayOf(b)) ? b.legs.flatMap((l) => (TRAVELS.has(wentOf(b, l)) && !l.facts?.lead ? [{ b, l }] : [])) : []));
  if (!settled.length) return inputs.map((i) => i.legs.map(() => null));
  const sides = sidesOf([...bets, ...inputs]);
  const from = settled.flatMap(({ b, l }) => {
    const pick = readPick(b, l, teams, sides, same);
    const leg: Leg = b.type === 'solo' ? { ...l, selection: pickText(l.selection, b.betText), part: b.part, timeLeft: b.timeLeft, had: b.had } : l;
    return pick ? [{ pick, result: wentOf(b, l), leg }] : [];
  });
  return inputs.map((input) =>
    input.legs.map((l) => {
      const mine = readPick(input, l, teams, sides, same);
      const found = mine ? from.filter((f) => samePick(f.pick, mine)) : [];
      if (new Set(found.map((f) => f.result)).size !== 1) return null;
      const said = found.flatMap((f) => (f.leg.actual.trim() ? [{ text: carried(f.leg), number: String(countsOf(f.leg)?.part ?? normalize(f.leg.actual)) }] : []));
      return { result: found[0]!.result, actual: new Set(said.map((s) => s.number)).size === 1 ? (said.find((s) => s.text)?.text ?? '') : '' };
    }),
  );
}

/** The form's picks as a bet not saved yet; null while it has no day. */
export function formPicks(f: BetForm): PickBet | null {
  const day = (f.gameDate.trim() ? parseDateInput(f.gameDate) : null) ?? (f.placedDate.trim() ? parseDateInput(f.placedDate) : null);
  if (!day) return null;
  const solo = f.type === 'solo';
  const leg = (l: BetForm | LegForm): PickLeg => {
    const scoreIn = isFootball(l.sport) ? readScoreIn(l.had) : null;
    return { sport: l.sport, game: l.game, market: l.market, selection: l.selection, odds: null, result: 'pending', actual: '', part: l.part, timeLeft: l.timeLeft, had: scoreIn ? null : readHad(parseNumber(l.had ?? '')), ...(scoreIn ? { scoreIn } : {}) };
  };
  const legs = (solo ? [f] : f.legs).map(leg);
  return { type: f.type, betText: solo ? f.betText : '', gameDate: day, placedDate: '', part: f.part, timeLeft: f.timeLeft, had: solo ? legs[0]!.had : null, legs };
}

type Going = { result?: Result; resultHeld?: boolean; actual?: string; actualHeld?: boolean };
const open = (x: Going) => (x.result ?? 'pending') === 'pending' && !x.resultHeld;
/** The line under a Result box: what filled it in; null when nothing did. `x`: as typed. */
export const filledBy = (x: Going | undefined, known: Known | null | undefined): Result | null => (x && known && open(x) ? known.result : null);
/** What happened is there with any result, one set by hand too. */
function filled<T extends Going>(x: T, known: Known | null | undefined): T {
  if (!known) return x;
  const result = open(x) ? known.result : (x.result ?? 'pending');
  return { ...x, result, ...(result === 'pending' || x.actual?.trim() || x.actualHeld ? {} : { actual: known.actual }) };
}
/** The whole goes by its legs once one of them is known, until its own box is set. */
const follows = (whole: Going, legs: Going[], known: (Known | null)[]) => !whole.resultHeld && legs.some((l, i) => known[i] && (open(l) || l.resultHeld));

/**
 * The form with what is known filled in. A void leg's price comes off the total, unless he typed that (`oddsHeld`); `full`
 * is then the total with every leg in, for `fullOdds`.
 */
export function withKnown(f: BetForm, known: (Known | null)[]): { form: BetForm; full: number | null } {
  if (!known.some(Boolean)) return { form: f, full: null };
  if (f.type === 'solo') return { form: filled(f, known[0]), full: null };
  const legs = f.legs.map((l, i) => filled(l, known[i]));
  const form = { ...f, legs, ...(open(f) && follows(f, f.legs, known) ? { result: resultOfLegs(typedLegs(legs).map((l) => l.result)) } : {}) };
  const total = oddsFromText(f.odds);
  if (f.oddsHeld || total == null || !legs.some((l, i) => l.result === 'void' && f.legs[i]!.result !== 'void')) return { form, full: null };
  const priced = legs.filter((_, i) => f.legs[i]!.result !== 'void' && f.legs[i]!.selection.trim()).map((l) => ({ odds: oddsFromText(l.odds), result: l.result }));
  const odds = reducedOdds(total, priced);
  return odds == null ? { form, full: null } : { form: { ...form, odds: String(odds) }, full: total };
}

export interface DraftKnown {
  rows: (Known | null)[][];
  shared: (Known | null)[];
}

/** What is known of a dutch's legs; a split saved already is left out. */
export function draftKnown(d: DutchDraft, bets: Bet[], teams: Map<string, string>, same: SameNames = {}): DraftKnown {
  // only the picks are read: a stake or a cash-out still to type does not matter
  const v = draftToBets({ ...d, rows: d.rows.map((r) => ({ ...r, stake: 1, odds: r.odds > 1 ? r.odds : 2, result: undefined, cashout: undefined })) }, '', 'new');
  const all = v.ok ? knownResults(v.value, bets, teams, same) : [];
  const at = d.rows.findIndex((r) => !r.betId);
  return {
    rows: d.rows.map((r, i) => r.legs.map((_, k) => (r.betId ? null : (all[i]?.[k] ?? null)))),
    shared: d.shared.map((_, k) => (d.rows.some((r) => r.betId) ? null : (all[at]?.[d.rows[at]!.legs.length + k] ?? null))),
  };
}

/** The draft with that filled in, split by split. */
export function withDraftKnown(d: DutchDraft, known: DraftKnown): DutchDraft {
  if (![...known.rows.flat(), ...known.shared].some(Boolean)) return d;
  const shared = d.shared.map((l, k) => filled(l, known.shared[k]));
  return {
    ...d,
    shared,
    rows: d.rows.map((r, i): DutchDraftRow => {
      if (r.betId) return r;
      const legs = r.legs.map((l, k) => filled(l, known.rows[i]![k]));
      // a cash-out or a half is the whole split's own
      const whole = !['cash-out', 'half-won', 'half-lost'].includes(r.result ?? '') && follows(r, [...r.legs, ...d.shared], [...known.rows[i]!, ...known.shared]);
      return { ...r, legs, ...(whole ? { result: resultOfLegs([...legs, ...shared].map((l) => l.result)) } : {}) };
    }),
  };
}
