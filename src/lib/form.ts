// The bet form's state (strings, as typed) and its conversion to and from a bet.

import { autoBankable } from './autoBank';
import { formatDate, parseDateInput, todayISO } from './dates';
import { formatOdds, oddsFromText, parseNumber } from './money';
import type { Bet, BetInput, BetType, Money, Result, Situation, LabelInjury } from './types';
import { validateBet, type Validated } from './validate';
import { NO_UNITS, readStake, type UnitSizes } from './units';
import { normalize } from './normalize';
import { cutPartEnding, readPart, wholePart, type GamePart } from './part';
import { isReallySolo } from './quickadd';
import { everyLeg, nbMark, settleMarks } from './noBrainer';
import { legMark, type OvertimeMark } from './overtime';
import { readHad } from './had';
import { readScoreIn, readScoreline, scoreInError } from './footballScore';
import { takesScore, type PickOn } from './teamPick';
import { leagueMark } from './league';
import { spotMark } from './spot';
import { MIN_ERROR, readMinIn } from './minutes';
import { onlyLive } from './onlyLive';
import { editedFullOdds } from './voidLegs';

export interface LegForm {
  sport: string;
  game: string;
  market: string;
  selection: string;
  odds: string;
  result: Result;
  /** BT-27: what actually happened on the leg. */
  actual: string;
  /** BT-94: the part of the game (missing = Full game) and, on More, the time left. */
  part?: GamePart;
  timeLeft?: string;
  /** BT-207: "Had coming in", as typed; empty = not given. */
  had?: string;
  /** BT-281: "Min coming in", as typed; empty = not given. */
  minIn?: string;
  /** BT-301: the league; missing = not typed (it is filled in when sure), '' = emptied by hand. */
  league?: string;
  /** BT-333: the spot (src/lib/spot.ts), always his own; '' or missing = none. */
  spot?: string;
  /** BT-104: the overtime mark; missing / null = none. */
  overtime?: OvertimeMark | null;
  /** The leg is a no brainer. */
  noBrainer?: boolean;
  /** BT-234: the sport an empty row was made with, so that one is not taken for typed. */
  given?: string;
  /** BT-265: the bet or planned pick this row is a copy of (`CopiedFrom` in src/lib/copyBet.ts); never saved. */
  copied?: string;
  /** BT-353: the box was set by hand, so nothing fills it in (src/lib/formReads.ts); never saved. */
  partHeld?: boolean;
  resultHeld?: boolean;
  actualHeld?: boolean;
}

export interface BetForm {
  stake: string;
  odds: string;
  result: Result;
  cashout: string;
  book: string;
  type: BetType;
  situation: Situation;
  /** dd/mm/yyyy as typed */
  placedDate: string;
  gameDate: string;
  /** Solo bets: the single leg's fields. */
  sport: string;
  game: string;
  market: string;
  selection: string;
  betText: string;
  preAnalysis: string;
  liveAnalysis: string;
  postAnalysis: string;
  /** Combination legs. */
  legs: LegForm[];
  /** Real (R$) or hypothetical (H$) money (BT-14). */
  money: Money;
  /** BT-354: that H$ is hypothetical bonus. */
  hypoBonus?: boolean;
  /** BT-27: the bet's label and (solo) the actual result of its leg. */
  label: string;
  /** BT-110: why the bet got its label (one line, optional). */
  labelWhy?: string;
  labelReasons?: string[];
  labelInjury?: LabelInjury | null;
  actual: string;
  /** BT-44: the no brainer mark. */
  noBrainer: boolean;
  /** BT-157: how sure he is, 1 to 5; missing / null = none. */
  confidence?: number | null;
  /** BT-120: the TV game mark and the Special game occasions (null = not ticked); missing = off. */
  tvGame?: boolean;
  special?: string[] | null;
  /** BT-87: "Bank it if it wins", as a prefill (quick add sending a line on to the form). */
  bankOnWin?: boolean;
  /** BT-212: "×2: log it twice" as it stood in quick add; missing = not clicked. */
  twice?: boolean;
  /** BT-94: the part of the game (missing = Full game) and, on More, the time left. */
  part?: GamePart;
  timeLeft?: string;
  /** BT-207: "Had coming in", as typed; empty = not given. */
  had?: string;
  /** BT-281: "Min coming in", as typed; empty = not given. */
  minIn?: string;
  /** BT-301: the league; missing = not typed (it is filled in when sure), '' = emptied by hand. */
  league?: string;
  /** BT-333: the spot (src/lib/spot.ts), always his own; '' or missing = none. */
  spot?: string;
  /** BT-104: the overtime mark; missing / null = none. */
  overtime?: OvertimeMark | null;
  /** BT-265: as on a leg row, of the solo boxes. */
  copied?: string;
  /** BT-353: as on a leg row; `oddsHeld`: the total. */
  partHeld?: boolean;
  resultHeld?: boolean;
  actualHeld?: boolean;
  oddsHeld?: boolean;
}

const hadBox = (had: number | null | undefined, scoreIn?: string | null) => scoreIn || (had == null ? '' : String(had));
type HadBox = PickOn & { had?: string; betText?: string; part?: GamePart };
/** BT-362: the pick's box takes the score; a quick bet has its words in the bet text only. */
export const scoreBox = (x: HadBox) => takesScore({ ...x, selection: x.selection?.trim() ? x.selection : x.betText });
/** BT-337: on football (BT-362: on any team) the box takes the score; a number saved before that stays one. */
const scoreOf = (x: HadBox) => (scoreBox(x) ? readScoreIn(x.had) : null);
const hadOf = (x: HadBox) => (x.had?.trim() && !scoreOf(x) ? parseNumber(x.had) : null);
const badHad = (x: HadBox) => readPart(x.part) !== 'full' && !!x.had?.trim() && !scoreOf(x) && (readScoreline(x.had) != null || readHad(hadOf(x)) == null);
const minOf = (x: { part?: GamePart; minIn?: string }) => (readPart(x.part) === 'more' && x.minIn?.trim() ? parseNumber(x.minIn) : null);

/** The bet is one pick, so "Had coming in" is on it: a solo, or a "combination" that will be saved as one (no legs, its text not "a + b"). */
export const onePick = (f: Pick<BetForm, 'type' | 'legs' | 'betText'>) => f.type === 'solo' || isReallySolo(f.type, typedLegs(f.legs), f.betText);

export const emptyLeg = (sport = ''): LegForm => ({ sport, game: '', market: '', selection: '', odds: '', result: 'pending', actual: '', given: sport });

/** BT-234: a leg row with nothing typed in it (the sport it came with is not typed): never saved, counted or multiplied. */
export const blankLeg = (l: Partial<LegForm>): boolean =>
  l.given !== undefined && (!l.sport?.trim() || l.sport === l.given) && ![l.game, l.market, l.selection, l.odds, l.actual, l.had, l.minIn, l.timeLeft, l.league, l.spot].some((x) => x?.trim()) && readPart(l.part) === 'full' && (l.result ?? 'pending') === 'pending' && !l.overtime;
export const typedLegs = <T extends Partial<LegForm>>(legs: T[]): T[] => legs.filter((l) => !blankLeg(l));

/** BT-266, BT-328: the bet text the picks make: a combination's legs ("a + b"), a Solo's selection; an "@2h" still typed on one left out, '' while none has a selection. */
export const autoText = (f: Pick<BetForm, 'type' | 'legs' | 'selection'>): string =>
  (f.type === 'solo' ? [f] : typedLegs(f.legs))
    .map((l) => (cutPartEnding(l.selection)?.text ?? l.selection).trim())
    .filter(Boolean)
    .join(' + ');
/** An empty `betText` is the automatic one: a text that only says what the picks do is read as that, so it goes on following them. */
export const withAutoText = (f: BetForm): BetForm => (f.betText && normalize(f.betText) === normalize(autoText(f)) ? { ...f, betText: '' } : f);

/**
 * BT-267: a bet with legs has its part from them. One said of the bet itself (an "@2h" ending; a bet saved, or a line
 * typed, with it on the whole) goes on its legs: on all while every one is on Full game; `typed`: on those that are.
 */
export function withPartOnLegs(f: BetForm, typed = false): BetForm {
  const mine = typedLegs(f.legs);
  if (f.type === 'solo' || !mine.length || readPart(f.part) === 'full') return f;
  const full = (l: LegForm) => readPart(l.part) === 'full';
  const put = typed || mine.every(full);
  const had = mine.length === 1 ? { ...(f.had?.trim() ? { had: f.had } : {}), ...(f.minIn?.trim() ? { minIn: f.minIn } : {}) } : {};
  return { ...f, part: 'full', timeLeft: '', had: '', minIn: '', legs: put ? f.legs.map((l) => (blankLeg(l) || !full(l) ? l : { ...l, part: f.part, timeLeft: f.timeLeft ?? '', ...had })) : f.legs };
}
/** A bet text left with an ending in it ("… @2h"): cut, and its part set. */
export function withTextEnding(f: BetForm): BetForm {
  const cut = withPartEnding(f.betText, f.timeLeft, f.had, f.minIn);
  return cut ? withPartOnLegs({ ...f, betText: cut.text, partHeld: true, part: cut.part, timeLeft: cut.timeLeft, had: cut.had, minIn: cut.minIn }, true) : f;
}

/** BT-328: the same for a Solo's selection, which its text follows: "Shai 12 @4q" is "Shai 12" on the 4th quarter. */
export function withSoloEnding(f: BetForm): BetForm {
  const cut = f.type === 'solo' ? withPartEnding(f.selection, f.timeLeft, f.had, f.minIn) : null;
  return cut ? { ...f, selection: cut.text, partHeld: true, part: cut.part, timeLeft: cut.timeLeft, had: cut.had, minIn: cut.minIn } : f;
}

/** BT-234: a combination opens with two leg rows. Only as it starts: a row taken off by hand stays off. */
export function withTwoRows(f: BetForm, sport: string): BetForm {
  if (f.type !== 'combination' || f.legs.length >= 2) return f;
  const row = { ...emptyLeg(f.legs.at(-1)?.sport || f.sport || sport), ...nbMark(f.noBrainer) };
  return { ...f, legs: [...f.legs, row, { ...row }].slice(0, 2) };
}

/** The type picked in the form. `pick`: the solo boxes are the first leg (BT-183), and go back to being only that. */
export function withType(f: BetForm, type: BetType, sport: string, pick = false): BetForm {
  const same = (l: LegForm) => pick && l.game === f.game && l.market === f.market && l.selection === f.selection;
  const back = f.legs.find(same);
  if (type === 'solo') return { ...f, type, copied: f.copied ?? back?.copied, ...(back && readPart(back.part) !== 'full' ? { part: back.part, timeLeft: back.timeLeft, had: back.had, minIn: back.minIn } : {}), ...(back ? { league: back.league, spot: back.spot, partHeld: back.partHeld } : {}), legs: typedLegs(f.legs).filter((l) => !same(l)) };
  const legs = pick && !f.legs.length ? [{ ...emptyLeg(f.sport), game: f.game, market: f.market, selection: f.selection, odds: f.odds, league: f.league, spot: f.spot, copied: f.copied, partHeld: f.partHeld, ...nbMark(f.noBrainer) }] : f.legs;
  return withTwoRows(withPartOnLegs({ ...f, type, legs, ...(legs === f.legs ? {} : { copied: undefined }) }), sport);
}

/** One leg changed. A sport typed goes on to the empty rows under it. */
export const legChanged = (legs: LegForm[], i: number, patch: Partial<LegForm>): LegForm[] =>
  legs.map((l, j) => (j === i ? { ...l, ...patch } : patch.sport !== undefined && j > i && blankLeg(l) ? { ...l, sport: patch.sport, given: patch.sport } : l));

/**
 * A combination's total odds estimated from its legs: every leg's odds multiplied, to 2 decimals like a book shows.
 * A void leg is out of it, unless all are (src/lib/voidLegs.ts). Null unless there are 2+ legs and every one has odds that read. The form prefills the total with it, marked
 * "estimated", until the user types the book's real price over it (the price the bet is saved with).
 */
export function legsOdds(rows: (Pick<LegForm, 'odds'> & Partial<LegForm>)[]): number | null {
  const legs = typedLegs(rows);
  if (legs.length < 2) return null;
  const live = legs.filter((l) => l.result !== 'void');
  let p = 1;
  for (const l of live.length ? live : legs) {
    const o = l.odds.trim() ? oddsFromText(l.odds) : null;
    if (o == null) return null;
    p *= o;
  }
  return Math.round(p * 100) / 100;
}

/**
 * Whether a total odds value overrides the legs: the book's price, typed while every leg has odds and differing from
 * their product. A total typed before the legs are complete (e.g. the first leg's odds) is not one: it follows the legs.
 */
export function overridesLegs(odds: string, legs: Parameters<typeof legsOdds>[0]): boolean {
  const est = legsOdds(legs);
  const o = odds.trim() ? oddsFromText(odds) : null;
  return est != null && o != null && o !== est;
}

/**
 * The form with new legs. Unless the total is the book's price (`override`), it becomes the legs' estimate; while
 * there is none it stays, except a total that was the previous estimate, which blanks.
 */
export function withLegs(form: BetForm, legs: LegForm[], override: boolean): BetForm {
  // the bet is a no brainer when every leg is
  const f = form.type === 'combination' && legs.length ? { ...form, noBrainer: everyLeg(typedLegs(legs).length ? typedLegs(legs) : legs) } : form;
  if (override || f.type !== 'combination') return { ...f, legs };
  const est = legsOdds(legs);
  if (est != null) return { ...f, legs, odds: String(est) };
  const prev = legsOdds(f.legs);
  return { ...f, legs, odds: prev != null && oddsFromText(f.odds) === prev ? '' : f.odds };
}

/** The whole bet marked a no brainer or not, its legs with it. */
export const withNoBrainer = (f: BetForm, on: boolean): BetForm => ({ ...f, ...settleMarks(f.type, on, f.legs.map(({ noBrainer: _n, ...l }) => (void _n, l as LegForm))) });

export interface Defaults {
  book: string;
  sport: string;
  situation: Situation;
  type: BetType;
  money?: Money;
}

export function newForm(defaults: Defaults, today = todayISO()): BetForm {
  return {
    stake: '',
    odds: '',
    result: 'pending',
    cashout: '',
    book: defaults.book,
    type: defaults.type,
    situation: defaults.situation,
    placedDate: formatDate(today),
    gameDate: formatDate(today),
    sport: defaults.sport,
    game: '',
    market: '',
    selection: '',
    betText: '',
    preAnalysis: '',
    liveAnalysis: '',
    postAnalysis: '',
    legs: [],
    money: defaults.money ?? 'real',
    label: '',
    actual: '',
    noBrainer: false,
  };
}

export function formFromBet(b: Bet): BetForm {
  const solo = b.type === 'solo' ? b.legs[0] : undefined;
  return {
    stake: String(b.stake),
    odds: formatOdds(b.odds),
    result: b.result,
    cashout: b.cashout == null ? '' : String(b.cashout),
    book: b.book,
    type: b.type,
    situation: b.situation,
    placedDate: formatDate(b.placedDate),
    gameDate: formatDate(b.gameDate),
    sport: solo?.sport ?? '',
    game: solo?.game ?? '',
    market: solo?.market ?? '',
    selection: solo?.selection ?? '',
    betText: b.betText,
    preAnalysis: b.preAnalysis,
    liveAnalysis: b.liveAnalysis,
    postAnalysis: b.postAnalysis,
    legs: b.type === 'combination' ? b.legs.map((l) => ({ sport: l.sport, game: l.game, market: l.market, selection: l.selection, odds: formatOdds(l.odds), result: l.result, actual: l.actual, part: readPart(l.part), timeLeft: l.timeLeft ?? '', had: hadBox(l.had, l.scoreIn), minIn: hadBox(l.minIn), ...leagueMark(l.league), ...spotMark(l.spot), overtime: l.overtime ?? null, ...nbMark(l.noBrainer) })) : [],
    money: b.money,
    ...(b.hypoBonus ? { hypoBonus: true } : {}),
    label: b.label,
    labelWhy: b.labelWhy ?? '',
    labelReasons: b.labelReasons ?? [],
    labelInjury: b.labelInjury ?? null,
    actual: solo?.actual ?? '',
    noBrainer: b.noBrainer,
    confidence: b.confidence ?? null,
    tvGame: !!b.tvGame,
    special: b.special ?? null,
    part: readPart(b.part),
    timeLeft: b.timeLeft ?? '',
    had: hadBox(b.had, solo?.scoreIn),
    minIn: hadBox(solo?.minIn),
    ...leagueMark(solo?.league),
    ...spotMark(solo?.spot),
    overtime: b.overtime ?? null,
  };
}

/** A new bet prefilled from an existing one: same bet, pending, no post-bet analysis; dated today, or as the original when that is over (BT-353: its result is then found by the pick, `knownResults`). */
export function duplicateForm(b: Bet, today = todayISO()): BetForm {
  const over = b.result !== 'pending';
  return {
    ...formFromBet(b),
    // BT-157: how sure he is of this one is not said yet
    confidence: null,
    // every leg is in again
    odds: formatOdds(b.fullOdds ?? b.odds),
    result: 'pending',
    cashout: '',
    placedDate: formatDate(over ? b.placedDate : today),
    gameDate: formatDate(over ? b.gameDate : today),
    liveAnalysis: '',
    postAnalysis: '',
    label: '',
    labelWhy: '',
    labelReasons: [],
    labelInjury: null,
    actual: '',
    // BT-281: it is placed now, not when that one was
    minIn: '',
    overtime: null,
    legs: b.type === 'combination' ? formFromBet(b).legs.map((l) => ({ ...l, result: 'pending' as Result, actual: '', minIn: '', overtime: null })) : [],
  };
}

/** 2026-12-05: a new bet's stake starts at 1u when its money type has a unit size (else empty: "1u" would not save). */
export const defaultStake = (money: Money, sizes: UnitSizes): string => (sizes[money] ? '1u' : '');

/** The money type changed: a stake still at its default follows the new type's default. */
export function withMoney(f: BetForm, money: Money, sizes: UnitSizes, hypoBonus = false): BetForm {
  return { ...f, money, hypoBonus: hypoBonus || undefined, stake: f.stake === defaultStake(f.money, sizes) ? defaultStake(money, sizes) : f.stake };
}

/** The unit sizes arrived or changed while the form is open: a stake still at its default follows them, a typed one stays. */
export function withSizes(f: BetForm, before: UnitSizes, now: UnitSizes): BetForm {
  return f.stake === defaultStake(f.money, before) ? { ...f, stake: defaultStake(f.money, now) } : f;
}

/** After "Save and add another": keep book, sport, dates, type and situation; clear the rest (stake back to its default). */
export function nextForm(f: BetForm, sizes: UnitSizes = NO_UNITS): BetForm {
  return {
    ...f,
    stake: defaultStake(f.money, sizes),
    odds: '',
    result: 'pending',
    cashout: '',
    game: '',
    market: '',
    selection: '',
    betText: '',
    preAnalysis: '',
    liveAnalysis: '',
    postAnalysis: '',
    label: '',
    actual: '',
    noBrainer: false,
    confidence: null,
    tvGame: false,
    special: null,
    part: 'full',
    timeLeft: '',
    had: '',
    league: undefined,
    spot: undefined,
    overtime: null,
    copied: undefined,
    partHeld: undefined,
    resultHeld: undefined,
    actualHeld: undefined,
    oddsHeld: undefined,
    legs: [],
  };
}

/** BT-254: a form that can only be a live bet; what is on hidden boxes (a Solo's leg rows) does not count. */
export const formOnlyLive = (f: BetForm): boolean => onlyLive({ part: f.type !== 'solo' && typedLegs(f.legs).length ? 'full' : f.part, betText: f.betText, legs: f.type === 'solo' ? [{ selection: f.selection }] : typedLegs(f.legs) });

/** `sizes`: the unit sizes, so a stake typed in units ("1,5u", BT-38) becomes money; a prefix ("H$2u") picks the money. */
export function formToBet(form: BetForm, today = todayISO(), sizes: UnitSizes = NO_UNITS): Validated {
  const f = form.type === 'solo' ? withSoloEnding(form) : withPartOnLegs(withTextEnding(form));
  const st = readStake(f.stake, f.money, sizes);
  if (!st) return { ok: false, error: 'Stake is required' };
  if (!st.ok) return { ok: false, error: st.error };
  const stake = st.amount;
  if (!f.odds.trim()) return { ok: false, error: 'Odds are required' };
  const odds = oddsFromText(f.odds);
  if (odds == null) return { ok: false, error: 'Odds: cannot read "' + f.odds.trim() + '" (decimal, American, fractional…)' };
  const placedDate = f.placedDate.trim() ? parseDateInput(f.placedDate, today) : today;
  if (!placedDate) return { ok: false, error: 'Placed date: use dd/mm/yyyy' };
  const gameDate = f.gameDate.trim() ? parseDateInput(f.gameDate, today) : placedDate;
  if (!gameDate) return { ok: false, error: 'Game date: use dd/mm/yyyy' };
  let cashout: number | null = null;
  if (f.result === 'cash-out') {
    cashout = parseNumber(f.cashout);
    if (cashout == null) return { ok: false, error: 'Cash-out amount is required' };
  }
  // the box is there on part of a game only, and a combination's are on its legs
  const typed = typedLegs(f.legs).map((l) => {
    const cut = withPartEnding(l.selection, l.timeLeft, l.had, l.minIn);
    return cut ? { ...l, selection: cut.text, part: cut.part, timeLeft: cut.timeLeft, had: cut.had, minIn: cut.minIn } : l;
  });
  // BT-267: what a bet with legs says of itself is what they say; one leg typed is the whole bet (saved as a Solo)
  const fromLegs = f.type !== 'solo' && typed.length > 0;
  const only = fromLegs && typed.length === 1 ? typed[0]! : null;
  const counts = [...(onePick(f) ? [f] : []), ...(f.type === 'solo' ? [] : typed)];
  const wrong = counts.find(badHad);
  if (wrong) return { ok: false, error: scoreBox(wrong) ? scoreInError(wrong.sport ?? '') : 'Had coming in must be a number (0 or more)' };
  if (counts.some((x) => readPart(x.part) === 'more' && x.minIn?.trim() && readMinIn(minOf(x)) == null)) return { ok: false, error: MIN_ERROR };
  const legs =
    f.type === 'solo'
      ? [{ sport: f.sport, game: f.game, market: f.market, selection: f.selection, odds, result: f.result, actual: f.actual, minIn: minOf(f), scoreIn: scoreOf(f), ...leagueMark(f.league), ...spotMark(f.spot) }]
      : typed.map((l) => {
          const lo = l.odds.trim() ? oddsFromText(l.odds) : null;
          return { sport: l.sport, game: l.game, market: l.market, selection: l.selection, odds: l.odds.trim() && lo == null ? NaN : lo, result: l.result, actual: l.actual, part: l.part ?? 'full', timeLeft: l.timeLeft ?? '', had: hadOf(l), minIn: minOf(l), scoreIn: scoreOf(l), ...leagueMark(l.league), ...spotMark(l.spot), ...legMark(l.overtime), ...nbMark(l.noBrainer) };
        });
  return validateBet({
    book: f.book,
    placedDate,
    gameDate,
    type: f.type,
    situation: formOnlyLive(f) ? 'live' : f.situation,
    stake,
    odds,
    result: f.result,
    cashout,
    preAnalysis: f.preAnalysis,
    liveAnalysis: f.liveAnalysis,
    postAnalysis: f.postAnalysis,
    betText: f.betText.trim() ? f.betText : autoText(f),
    legs,
    money: st.money,
    hypoBonus: f.hypoBonus,
    label: f.label,
    labelWhy: f.labelWhy ?? '',
    labelReasons: f.labelReasons ?? [],
    labelInjury: f.labelInjury ?? null,
    noBrainer: f.noBrainer,
    confidence: f.confidence ?? null,
    tvGame: !!f.tvGame,
    special: f.special ?? null,
    ...(fromLegs ? wholePart(typed) : { part: f.part ?? 'full', timeLeft: f.timeLeft ?? '' }),
    had: only ? hadOf(only) : onePick(f) ? hadOf(f) : null,
    // read into its one leg (src/lib/validate.ts)
    minIn: only ? minOf(only) : onePick(f) ? minOf(f) : null,
    // the legs' marks add up to the bet's (`overtimeOf`); one on the bet alone, from before, stays
    overtime: only ? (only.overtime ?? f.overtime ?? null) : fromLegs && typed.some((l) => l.overtime) ? null : (f.overtime ?? null),
  });
}

/**
 * What saving the edit form sends. The form has no dutch, rollover, banked, ladder or would-have field: the edited bet
 * keeps them (a ladder rung stays a rung). A bet in a rollover keeps its money; the unit size stays the bet's own
 * unless the money type changed (then the current one of the new type, BT-38).
 */
/** `bankOnWin`: the Edit bet form's tick (BT-101); left out, the bet keeps its own. Either way only where it can apply. */
export function editPatch(editing: Bet, value: BetInput, sizes: UnitSizes = NO_UNITS, bankOnWin?: boolean): BetInput {
  const money = editing.rolloverId ? editing.money : value.money;
  // BT-328: a dutch's split has its pick on its leg only (the table edits it there): the automatic text is not put on it
  const bare = !!editing.dutchId && !editing.betText && value.type === 'solo' && normalize(value.betText) === normalize(value.legs[0]?.selection ?? '');
  return {
    ...value,
    ...(bare ? { betText: '' } : {}),
    dutchId: editing.dutchId,
    rolloverId: editing.rolloverId,
    banked: editing.banked,
    ladder: editing.ladder,
    wouldHave: editing.wouldHave,
    fullOdds: editedFullOdds(editing, value.odds, value.legs),
    // BT-86: the form has no link field: the label's link stays while there is a label
    labelLink: value.label.trim() ? (editing.labelLink ?? '') : '',
    // BT-101: the Edit bet form has the tick too (pending bets); without it the bet keeps its own
    bankOnWin: bankOnWin === undefined ? !!editing.bankOnWin : bankOnWin && autoBankable({ odds: value.odds, money, hypoBonus: value.hypoBonus, ladder: editing.ladder, dutchId: editing.dutchId }),
    unitSize: money === editing.money ? editing.unitSize : sizes[money],
    money,
    hypoBonus: !!value.hypoBonus,
  };
}

/**
 * BT-94: a text ending "@2h" / "@more 5 min left in 3q" moves into the part chips (the bet form does this when the bet
 * text or a leg's selection is left); null when the text has no such ending.
 */
export function withPartEnding(text: string, timeLeft = '', had = '', minIn = ''): { text: string; part: GamePart; timeLeft: string; had: string; minIn: string } | null {
  const cut = cutPartEnding(text);
  if (!cut) return null;
  return { text: cut.text, part: cut.part, timeLeft: cut.part === 'more' ? cut.timeLeft || timeLeft : '', had: cut.scoreIn ?? (cut.had == null ? had : String(cut.had)), minIn: cut.minIn == null ? minIn : String(cut.minIn) };
}
