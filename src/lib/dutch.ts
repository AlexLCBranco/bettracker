// Dutch bets: several ordinary solo bets that share a `dutchId`. Money figures stay bet by bet everywhere; counts
// (bets, pending, wins, losses, win rate) treat a whole dutch as ONE bet.

import { formatDate, parseDateInput, todayISO } from './dates';
import { ownProfit, parseNumber, profit } from './money';
import { chainAsBet, chainPending, chainsOf, chainSummary, isLadder } from './rollover';
import type { Bet, BetInput, Ladder, Leg, Money, Result, Situation, LabelInjury } from './types';
import type { BetSource } from './betSource';
import { NO_UNITS, type UnitSizes } from './units';
import { validateBet } from './validate';
import { legMark, type OvertimeMark } from './overtime';
import { cutPartEnding, readPart, type GamePart } from './part';
import { readHad } from './had';
import { readScoreIn, readScoreline, scoreInError } from './footballScore';
import { takesScore } from './teamPick';
import { leagueMark, type LeagueOf } from './league';
import { spotMark } from './spot';
import { normalize } from './normalize';
import { MIN_ERROR, readMinIn } from './minutes';
import { onlyLive } from './onlyLive';
import { nbMark } from './noBrainer';
import type { DutchNotePatch } from './dutchNotes';
import { inRange, type DateRange } from './period';
import { isVoid, reducedOdds } from './voidLegs';

export type BetRow = { kind: 'bet'; bet: Bet } | { kind: 'dutch'; dutchId: string; bets: Bet[] } | { kind: 'rollover'; rolloverId: string; bets: Bet[] };

const byCreated = (a: Bet, b: Bet) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * Table rows: a dutch (or a rollover shot, BT-29) becomes one row at the position of its first bet in `bets` (which
 * keeps its order otherwise), holding its bets in the order they were logged. A dutch split banked for a rollover is
 * in both: its dutch, and its shot's row (where it is the first bet).
 */
export function groupRows(bets: Bet[]): BetRow[] {
  const inChain = chainDutchIds(bets);
  const rows: BetRow[] = [];
  const groups = new Map<string, Bet[]>();
  const seen = new Set<string>();
  for (const b of bets) {
    if (seen.has(b.id)) continue;
    seen.add(b.id);
    if (!b.dutchId && !b.rolloverId) {
      rows.push({ kind: 'bet', bet: b });
      continue;
    }
    // BT-54: a dutch placed as a rollover leg is shown under its shot only
    for (const id of [b.dutchId && !inChain.has(b.dutchId) && `d:${b.dutchId}`, b.rolloverId && `r:${b.rolloverId}`]) {
      if (!id) continue;
      let g = groups.get(id);
      if (!g) {
        g = [];
        groups.set(id, g);
        rows.push(id.startsWith('d:') ? { kind: 'dutch', dutchId: b.dutchId!, bets: g } : { kind: 'rollover', rolloverId: b.rolloverId!, bets: g });
      }
      g.push(b);
    }
  }
  for (const g of groups.values()) g.sort(byCreated);
  return rows;
}

/**
 * BT-54: the dutches placed as a leg of a rollover shot: every bet of the dutch (two or more) is in the same chain.
 * (A shot banked from a dutch split, BT-39, has only that split in its chain: that dutch is not one of these.) BT-186: a
 * ladder's dutch rung is one, also with one split left: a ladder never starts from a split.
 */
export function chainDutchIds(bets: Bet[]): Set<string> {
  const chainOf = new Map<string, string | null>();
  const size = new Map<string, number>();
  for (const b of bets) {
    if (!b.dutchId) continue;
    size.set(b.dutchId, (size.get(b.dutchId) ?? 0) + (b.ladder && b.rolloverId ? 2 : 1));
    const prev = chainOf.get(b.dutchId);
    chainOf.set(b.dutchId, prev === undefined ? b.rolloverId : prev === b.rolloverId ? prev : null);
  }
  return new Set([...chainOf].filter(([id, r]) => r != null && size.get(id)! >= 2).map(([id]) => id));
}

/** The row a bet is shown in: its dutch's, its shot's (BT-29; a dutch leg's too, BT-54), or its own. */
export function rowKeyOf(b: Bet, inChain: Set<string>): string {
  if (b.dutchId && !inChain.has(b.dutchId)) return `dutch:${b.dutchId}`;
  return b.rolloverId ? `rollover:${b.rolloverId}` : `bet:${b.id}`;
}

/** A row's selection key: "bet:<id>", "dutch:<dutchId>" or "rollover:<rolloverId>". */
export const rowKey = (r: BetRow) => (r.kind === 'bet' ? `bet:${r.bet.id}` : r.kind === 'dutch' ? `dutch:${r.dutchId}` : `rollover:${r.rolloverId}`);

/** What a bet is called in a dutch: a combination's bet text (its legs joined), else its selection. */
export function betLabel(b: Bet): string {
  if (b.type === 'combination')
    return (
      b.betText ||
      b.legs
        .map((l) => l.selection)
        .filter(Boolean)
        .join(' + ') ||
      'combination'
    );
  return b.legs[0]?.selection || b.betText || 'selection';
}

const legKey = (selection: string) => selection.trim().toLowerCase();

/**
 * The legs every bet of a dutch has in common (same selection, ignoring case): its shared legs. Only when every bet
 * is a combination with legs; in the order they appear on the first bet.
 */
export function sharedLegNames(bets: Bet[]): string[] {
  if (bets.length < 2 || !bets.every((b) => b.type === 'combination' && b.legs.length >= 2)) return [];
  const sets = bets.map((b) => new Set(b.legs.map((l) => legKey(l.selection)).filter(Boolean)));
  return bets[0]!.legs.map((l) => l.selection.trim()).filter((s, i, a) => s && a.indexOf(s) === i && sets.every((set) => set.has(legKey(s))));
}

export const isLeg = (selection: string, name: string) => legKey(selection) === legKey(name);

/** The bets of a row, flattened back. */
export const rowBets = (r: BetRow): Bet[] => (r.kind === 'bet' ? [r.bet] : r.bets);

export type GroupOutcome = 'pending' | 'won' | 'lost' | 'even';

/**
 * A dutch (or any set of bets counted as one): pending while any is pending; else by net profit's sign. By what its bets
 * made: a double win stays a win when its extra goes to a ladder (BT-138), whatever that leaves.
 */
export function groupOutcome(bets: Bet[]): GroupOutcome {
  if (bets.some((b) => b.result === 'pending')) return 'pending';
  const net = bets.reduce((s, b) => s + ownProfit(b), 0);
  const cents = Math.round(net * 100);
  return cents > 0 ? 'won' : cents < 0 ? 'lost' : 'even';
}

export interface DutchSummary {
  stake: number;
  /** 1 / Σ(1/odds): the single odds the dutch behaves like. */
  combinedOdds: number;
  /** Net profit of its settled bets. */
  profit: number;
  outcome: GroupOutcome;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function dutchSummary(bets: Bet[]): DutchSummary {
  return {
    stake: round2(bets.reduce((s, b) => s + b.stake, 0)),
    combinedOdds: 1 / bets.reduce((s, b) => s + 1 / b.odds, 0),
    profit: round2(bets.reduce((s, b) => s + (b.result === 'pending' ? 0 : profit(b)), 0)),
    outcome: groupOutcome(bets),
  };
}

export interface Counts {
  /** Bets, a dutch counted once. */
  count: number;
  /** Still open, the ladders being played too: what is open is not a record. */
  pending: number;
  wins: number;
  losses: number;
  /** BT-71: Σ 1 / odds over the wins and losses (a dutch at its combined odds, a shot at its total odds). */
  implied: number;
  /** Settled as neither a win nor a loss, per result; "even" is a dutch or a shot that netted exactly 0. */
  other: OtherCounts;
}

export type OtherKind = Exclude<Result, 'pending' | 'won' | 'lost'> | 'even';
export type OtherCounts = Partial<Record<OtherKind, number>>;

type Chains = ReturnType<typeof chainsOf>;

/** A dutch row's bets as they are counted: a split that started a shot stands for its whole shot. */
const dutchMembers = (bets: Bet[], chains: Chains) => bets.map((b) => (b.rolloverId ? chainAsBet(chains.get(b.rolloverId)!) : b));

/** What a row counts as; null for a row that is not counted on its own (a shot counted with its dutch). */
function rowOutcome(r: BetRow, chains: Chains, inChain: ReadonlySet<string>): Result | GroupOutcome | null {
  // a shot started from a dutch split is counted with its dutch: dutch + shot are ONE bet (a dutch placed as a
  // later leg, BT-54, is inside the shot and has no row of its own: the shot counts)
  if (r.kind === 'rollover' && r.bets.some((b) => b.dutchId && !inChain.has(b.dutchId))) return null;
  // BT-344: a cash-out covered to the cent is even
  if (r.kind === 'bet') return r.bet.covered && ownProfit(r.bet) === 0 ? 'even' : r.bet.result;
  return r.kind === 'dutch' ? groupOutcome(dutchMembers(r.bets, chains)) : chainOutcomeForCount(r.bets);
}

/**
 * A dutch and the shots its splits started, as the ONE bet they count as (see countBets): its outcome and its net
 * (pending while a shot is open or in play).
 */
export function dutchWithShots(dutch: Bet[], shots: Bet[][]): { profit: number; outcome: GroupOutcome } {
  const chains = chainsOf([...new Map([...dutch, ...shots.flat()].map((b) => [b.id, b])).values()]);
  const members = dutchMembers(dutch, chains);
  return { profit: round2(members.reduce((s, b) => s + (b.result === 'pending' ? 0 : profit(b)), 0)), outcome: groupOutcome(members) };
}

/** What the headline record can show alone: its wins, its losses, or one of the names behind them. */
export type CountedKind = OtherKind | 'won' | 'lost';

/** Every row of these bets with what it counts as: the list all counts are made of. Null: not counted on its own (`rowOutcome`). */
export function countedRows(bets: Bet[], chains = chainsOf(bets)): { row: BetRow; outcome: Result | GroupOutcome | null }[] {
  const inChain = chainDutchIds(bets);
  return groupRows(bets).map((row) => ({ row, outcome: rowOutcome(row, chains, inChain) }));
}

/** The bets countBets counts as `kind`, each with the whole of its dutch or shot. */
export function countedAs(bets: Bet[], kind: CountedKind): Bet[] {
  const hit = new Set(countedRows(recordBets(bets)).filter((x) => x.outcome === kind).flatMap((x) => rowBets(x.row)).map((b) => b.id));
  return withWholeGroups(bets, bets.filter((b) => hit.has(b.id)));
}

/** BT-251: THE rule: a ladder is in no normal record (W, L, win rate, bet count), however it ended: it has its own, on the Ladders page. */
export const inNormalRecord = (r: BetRow) => r.kind !== 'rollover' || !isLadder(r.bets);

/**
 * BT-251: the bets the normal record counts: all but the ladders. A won bet that was made rung 1 of a ladder was a normal
 * bet when it won: it is here as that bet (`rungOf`), on its own day, whatever the ladder did; `range`: only when that day is in it.
 */
export function recordBets(bets: Bet[], range?: DateRange): Bet[] {
  const ladders = new Set(bets.flatMap((b) => (b.ladder && b.rolloverId ? [b.rolloverId] : [])));
  if (!ladders.size) return bets;
  return bets.flatMap((b): Bet[] => {
    if (!b.rolloverId || !ladders.has(b.rolloverId)) return [b];
    return b.ladder?.from?.includes(b.id) && inRange(b.gameDate || b.placedDate, range) ? [{ ...b, rolloverId: null, ladder: null, banked: false, rungOf: b.rolloverId }] : [];
  });
}

/** BT-251: the first rungs the normal record counts as the bets they were (`recordBets`). For counts only: their money is their ladder's. */
export const wonRungs = (bets: Bet[], range?: DateRange): Bet[] => recordBets(bets, range).filter((b) => b.rungOf);

/**
 * Counts with a dutch as one bet. A plain bet is a win only when its result is won, a loss only when lost (half
 * results, void and cash-out are neither), as before. A dutch is a win when its net profit is above 0, a loss when
 * below 0, neither at exactly 0, and pending while any of its bets is pending. BT-251: the normal record, so no ladder is
 * in it but in `pending`; `range`: the dates the bets were picked by (see `recordBets`).
 */
export function countBets(bets: Bet[], range?: DateRange): Counts {
  const record = recordBets(bets, range);
  const c = countRows(record);
  return record === bets ? c : { ...c, pending: countRows(bets).pending };
}

/** Every row counted, a ladder as one bet too: for what is no record (the ladders' own row, what is open, the bets on a day). */
export function countRows(bets: Bet[]): Counts {
  const c: Counts = { count: 0, pending: 0, wins: 0, losses: 0, implied: 0, other: {} };
  const other = (k: keyof OtherCounts) => (c.other[k] = (c.other[k] ?? 0) + 1);
  const chains = chainsOf(bets);
  for (const { row: r, outcome: o } of countedRows(bets, chains)) {
    if (o === null) continue;
    c.count++;
    if (o === 'pending') c.pending++;
    else if (o === 'won') c.wins++;
    else if (o === 'lost') c.losses++;
    else other(o);
    if (o === 'won' || o === 'lost') {
      c.implied += r.kind === 'bet' ? 1 / r.bet.odds : r.kind === 'dutch' ? dutchMembers(r.bets, chains).reduce((s, b) => s + 1 / b.odds, 0) : 1 / chainAsBet(r.bets).odds;
    }
  }
  return c;
}

/** BT-29: a rollover shot in counts: pending while a bet is pending or it is open, else won / lost / even. */
function chainOutcomeForCount(bets: Bet[]): GroupOutcome {
  const o = chainSummary(bets).outcome;
  return chainPending(o) ? 'pending' : o;
}

/** Every bet of any dutch or rollover that has at least one bet in `matched` is added (a group matches when any of its bets does). */
export function withWholeGroups(all: Bet[], matched: Bet[]): Bet[] {
  const ids = new Set(matched.map((b) => b.dutchId).filter((d): d is string => !!d));
  const chains = new Set(matched.map((b) => b.rolloverId).filter((d): d is string => !!d));
  if (!ids.size && !chains.size) return matched;
  const keep = new Set(matched.map((b) => b.id));
  return all.filter((b) => keep.has(b.id) || (b.dutchId != null && ids.has(b.dutchId)) || (b.rolloverId != null && chains.has(b.rolloverId)));
}

// ---- The "log as bets" form ----
// Game and market are chips (BT-8): the dutch lists every game and market it uses, and each leg picks its own.

export interface DraftLeg {
  selection: string;
  /** Unrounded decimal odds; null = not entered. */
  odds: number | null;
  /** Picked game / market; '' or missing = nothing picked (see resolvedPicks). */
  game?: string;
  market?: string;
  /** BT-198, on a leg copied from a logged one (missing = a new leg): its sport when it is not the dutch's, and how it went. */
  sport?: string;
  result?: Result;
  actual?: string;
  overtime?: OvertimeMark | null;
  noBrainer?: boolean;
  /** BT-231: its own part of the game, set by hand or typed ("@4q"). Missing: a split's leg follows the dutch's, a shared leg is on the full game. */
  part?: GamePart;
  timeLeft?: string;
  /** BT-207: "Had coming in", as typed. */
  had?: string;
  /** BT-281: "Min coming in", as typed (part More only). */
  minIn?: string;
  /** BT-301: its own league, where the dutch's box does not speak for every leg; missing = the dutch's. */
  league?: string;
  /** BT-333: its own spot, in the same way. */
  spot?: string;
  /** BT-353: its result, or what happened, was set by hand (src/lib/formReads.ts). */
  resultHeld?: boolean;
  actualHeld?: boolean;
}

export interface DutchDraftRow {
  /** For a combination split: its leg names joined with " + ". */
  selection: string;
  /** The split's own legs (a solo split: one, its selection). The draft's shared legs are added to every row. */
  legs: DraftLeg[];
  /** Unrounded decimal odds (a combination's total odds). */
  odds: number;
  stake: number;
  /** null = same book as the row above (the first row: the last-used book). */
  book: string | null;
  /** Editing a logged dutch (BT-12): the bet this row saves over; none = a split added in the edit. */
  betId?: string;
  /** BT-198, on a split copied from a logged one: how it went (`cashout` as typed) and its own label. Missing = pending, none. */
  result?: Result;
  cashout?: string;
  label?: string;
  labelWhy?: string;
  labelReasons?: string[];
  labelInjury?: LabelInjury | null;
  /** BT-353: the result was set by hand. */
  resultHeld?: boolean;
  /** BT-353: on a copy of a cashed-out split: what it gave back per unit staked, so that follows the stake until it is typed. */
  paid?: number;
}

export interface DutchDraft {
  rows: DutchDraftRow[];
  /** Legs that are part of every split, set once and copied to every bet. */
  shared: DraftLeg[];
  sport: string;
  /** The chips: every game / market this dutch uses. */
  games: string[];
  markets: string[];
  /** BT-231: the part of the game every split is on, but for the ones with their own. Missing = Full game. */
  part?: GamePart;
  timeLeft?: string;
  /** BT-353: it was clicked, Full game too: the selections do not say it any more. */
  partHeld?: boolean;
  /** BT-301: the league of every leg but the ones with their own; missing = not typed, '' = emptied by hand. */
  league?: string;
  /** BT-333: the spot of every leg but the ones with their own; '' or missing = none. */
  spot?: string;
  situation: Situation;
  /** Real (R$) or hypothetical (H$) money, for every bet of the dutch (BT-14). */
  money: Money;
  /** BT-354: that H$ is hypothetical bonus. */
  hypoBonus?: boolean;
  /** dd/mm/yyyy as typed */
  placedDate: string;
  gameDate: string;
  /** BT-44: the no brainer mark, for the whole dutch. Missing = off. */
  noBrainer?: boolean;
  /** BT-120: "TV game" and the "Special game" occasions, one set for the whole dutch. Missing = off. */
  tvGame?: boolean;
  special?: string[] | null;
  /** BT-116: "Bank it if only one wins", for the whole dutch (only below solo level). Missing = off. */
  bankOnWin?: boolean;
  /** BT-54: a dutch placed as the next leg of this open rollover shot (its stakes add up to the banked payout). */
  rolloverId?: string;
  /** BT-186: that rollover is a ladder: what each split carries, and the rung being played when the selections go on it. */
  ladder?: Ladder;
  source?: BetSource | null;
  rung?: Bet;
  /** BT-115: the total stake as it stands in the box ("1u", "100"): read again with the money chosen. Missing = the
   *  rows' stakes added up. */
  stakeText?: string;
  /** BT-198: the logged dutch this is a copy of (`results`: it brings some), and the name, label and notes the new one gets. */
  copied?: { dutch: string; name: string; results: boolean };
  note?: DutchNotePatch;
}

type DraftRowIn = { selection: string; odds: number; stake: number; legs?: DraftLeg[] };

export function newDutchDraft(rows: DraftRowIn[], defaults: { sport: string; situation: Situation; money?: Money }, today = todayISO(), shared: DraftLeg[] = []): DutchDraft {
  return {
    rows: rows.map((r) => ({ ...r, legs: r.legs?.length ? r.legs : [{ selection: r.selection, odds: r.odds }], book: null })),
    shared,
    sport: defaults.sport,
    games: [],
    markets: [],
    situation: defaults.situation,
    money: defaults.money ?? 'real',
    placedDate: formatDate(today),
    gameDate: formatDate(today),
  };
}

/** BT-231: the part of the game a leg of the draft is on: its own, else the dutch's (a shared leg: the full game). */
export function draftPart(d: Pick<DutchDraft, 'part' | 'timeLeft'>, l: DraftLeg, shared = false): { part: GamePart; timeLeft: string } {
  if (l.part) return { part: l.part, timeLeft: l.timeLeft ?? '' };
  return shared ? { part: 'full', timeLeft: '' } : { part: readPart(d.part), timeLeft: d.timeLeft ?? '' };
}

/**
 * BT-231: the endings typed on the selections ("Reaves 4 ass @2h had 6") moved into the legs' own part and count. The same
 * part typed on every split is the dutch's. The draft itself when there is none.
 */
export function cutDraftParts(d: DutchDraft): DutchDraft {
  let found = false;
  const cutLeg = (l: DraftLeg): DraftLeg => {
    const cut = cutPartEnding(l.selection);
    if (!cut) return l;
    found = true;
    return { ...l, selection: cut.text, part: cut.part, timeLeft: cut.part === 'more' ? cut.timeLeft || l.timeLeft : '', had: cut.scoreIn ?? (cut.had != null ? String(cut.had) : l.had), minIn: cut.minIn != null ? String(cut.minIn) : l.minIn };
  };
  const shared = d.shared.map(cutLeg);
  const rows = d.rows.map((r) => ({ ...r, selection: r.selection.split(' + ').map((s) => cutPartEnding(s)?.text ?? s).join(' + '), legs: r.legs.map(cutLeg) }));
  if (!found) return d;
  const own = rows.flatMap((r) => r.legs);
  const { part, timeLeft } = own[0]!;
  if (rows.length < 2 || !part || !own.every((l) => l.part === part && (l.timeLeft ?? '') === (timeLeft ?? ''))) return { ...d, rows, shared };
  return { ...d, shared, part, timeLeft, rows: rows.map((r) => ({ ...r, legs: r.legs.map((l) => ({ ...l, part: undefined, timeLeft: undefined })) })) };
}

const distinct = (xs: string[]) => xs.map((x) => x.trim()).filter((x, i, a) => x && a.indexOf(x) === i);

/** Duplicate a dutch: the same selections, odds, stakes, books, games and markets, dated today, to log as a new dutch. BT-353: a split that is settled brings how it went, and a dutch that is over its dates. */
export function duplicateDutchDraft(bets: Bet[], today = todayISO()): DutchDraft {
  const d = draftOf(bets, true);
  // BT-174: a new bet: not ticked on the first one, it starts as the setting says
  const over = bets.every((b) => b.result !== 'pending');
  const day = (k: 'placedDate' | 'gameDate') => formatDate(over ? bets.map((b) => b[k]).sort()[0]! : today);
  return { ...d, bankOnWin: d.bankOnWin || undefined, placedDate: day('placedDate'), gameDate: day('gameDate') };
}

/** Edit a logged dutch (BT-12): its draft as saved (dates included), each row tied to its bet. */
export function editDutchDraft(bets: Bet[]): DutchDraft {
  const d = draftOf(bets);
  return {
    ...d,
    rows: d.rows.map((r, i) => ({ ...r, betId: bets[i]!.id })),
    placedDate: formatDate(bets.map((b) => b.placedDate).sort()[0]!),
    gameDate: formatDate(bets.map((b) => b.gameDate).sort()[0]!),
  };
}

/** `full`: a copy to log again: at the odds it was placed at, a void leg's price back in, and with how its settled splits went. */
function draftOf(bets: Bet[], full = false): Omit<DutchDraft, 'placedDate' | 'gameDate'> {
  const sharedNames = sharedLegNames(bets);
  const isShared = (sel: string) => sharedNames.some((n) => isLeg(sel, n));
  const ownLegs = (b: Bet): Leg[] => (b.legs.length ? b.legs.filter((l) => !isShared(l.selection)) : [{ id: '', sport: '', game: '', market: '', selection: betLabel(b), odds: b.odds, result: b.result, actual: '' }]);
  // BT-231: a combination's own part, set in the bet form, is on all its legs
  const partOf = (b: Bet, l: Leg) => {
    const from = b.type === 'combination' && readPart(l.part) !== 'full' ? l : b;
    return { part: readPart(from.part), timeLeft: from.timeLeft ?? '' };
  };
  // the dutch's part is the one most of its splits are on; the others keep their own
  const seen = new Map<string, { part: GamePart; timeLeft: string; n: number }>();
  for (const b of bets)
    for (const l of ownLegs(b)) {
      const on = partOf(b, l);
      const key = `${on.part}|${on.timeLeft}`;
      seen.set(key, { ...on, n: (seen.get(key)?.n ?? 0) + 1 });
    }
  const main = [...seen.values()].sort((x, y) => y.n - x.n)[0] ?? { part: 'full' as GamePart, timeLeft: '' };
  const allLegs = bets.flatMap((b) => b.legs);
  const isOne = (k: 'league' | 'spot') => allLegs.every((l) => (l[k] ?? '') === (allLegs[0]?.[k] ?? ''));
  const [oneLeague, oneSpot] = [isOne('league'), isOne('spot')];
  const pick = (b: Bet, l: Leg, shared = false): DraftLeg => {
    const on = partOf(b, l);
    const had = b.type === 'combination' ? l.had : b.had;
    const own = shared ? on.part !== 'full' : on.part !== main.part || on.timeLeft !== main.timeLeft;
    return { selection: l.selection, odds: l.odds, game: l.game, market: l.market, ...(own ? on : {}), ...(l.scoreIn ? { had: l.scoreIn } : had != null ? { had: String(had) } : {}), ...(l.minIn != null ? { minIn: String(l.minIn) } : {}), ...(oneLeague ? {} : { league: l.league ?? '' }), ...(oneSpot ? {} : { spot: l.spot ?? '' }) };
  };
  const went = (b: Bet, l: Leg): Partial<DraftLeg> => {
    if (!full || b.result === 'pending') return {};
    const solo = b.type === 'solo';
    return { result: solo || (l.result === 'pending' && (b.result === 'won' || b.result === 'void')) ? b.result : l.result, actual: l.actual, ...legMark(solo ? b.overtime : l.overtime) };
  };
  // the same leg on every split has one result: the first split that knows it says it
  const sharedLeg = (n: string) => {
    const all = bets.map((b) => ({ b, l: b.legs.find((l) => isLeg(l.selection, n))! }));
    const said = all.map(({ b, l }) => went(b, l));
    return { ...pick(all[0]!.b, all[0]!.l, true), ...(said.find((w) => w.result && w.result !== 'pending') ?? said[0]) };
  };
  return {
    rows: bets.map((b) => ({
      selection: betLabel(b),
      odds: full ? (b.fullOdds ?? b.odds) : b.odds,
      stake: b.stake,
      book: b.book,
      legs: ownLegs(b).map((l) => ({ ...pick(b, l), ...went(b, l) })),
      ...(full && b.result !== 'pending' ? { result: b.result } : {}),
      ...(full && b.result === 'cash-out' && b.cashout != null ? { cashout: String(b.cashout), paid: b.cashout / b.stake } : {}),
    })),
    shared: sharedNames.map(sharedLeg),
    part: main.part,
    timeLeft: main.timeLeft,
    ...(oneLeague ? leagueMark(allLegs[0]?.league) : {}),
    ...(oneSpot ? spotMark(allLegs[0]?.spot) : {}),
    sport: bets[0]!.legs[0]?.sport ?? '',
    games: distinct(allLegs.map((l) => l.game)),
    markets: distinct(allLegs.map((l) => l.market)),
    situation: bets[0]!.situation,
    money: bets[0]!.money,
    ...(bets[0]!.hypoBonus ? { hypoBonus: true } : {}),
    noBrainer: bets.some((b) => b.noBrainer),
    bankOnWin: bets.some((b) => b.bankOnWin),
    tvGame: bets.some((b) => b.tvGame),
    special: bets.find((b) => b.special)?.special ?? null,
  };
}

/** The book each row really gets: its own, or the one above it, or (first row) the last-used book. */
export function resolvedBooks(rows: DutchDraftRow[], lastBook: string): string[] {
  const out: string[] = [];
  for (const [i, r] of rows.entries()) out.push(r.book ?? (i === 0 ? lastBook : out[i - 1]!));
  return out;
}

export type PickField = 'game' | 'market';

export interface ResolvedPick {
  /** The value the leg gets; null = nothing picked while there are several chips (the form is invalid). */
  value: string | null;
  /** Not picked on this leg: the only chip, or copied from the leg above. */
  inherited: boolean;
}

/**
 * The game or market each leg really gets. Own legs, row by row: the leg's own pick, else the one picked above it
 * (quick fill, like books), else the only chip, else '' when there are no chips. Shared legs: their own pick, else the
 * only chip. With several chips and nothing to go on: null.
 */
export function resolvedPicks(d: DutchDraft, field: PickField): { rows: ResolvedPick[][]; shared: ResolvedPick[] } {
  const chips = field === 'game' ? d.games : d.markets;
  const fallback = chips.length === 0 ? '' : chips.length === 1 ? chips[0]! : null;
  let above: string | null = null;
  const rows = d.rows.map((r) =>
    r.legs.map((l): ResolvedPick => {
      const own = (l[field] ?? '').trim();
      if (own) {
        above = own;
        return { value: own, inherited: false };
      }
      return { value: above ?? fallback, inherited: true };
    }),
  );
  const shared = d.shared.map((l): ResolvedPick => {
    const own = (l[field] ?? '').trim();
    return own ? { value: own, inherited: false } : { value: fallback, inherited: true };
  });
  return { rows, shared };
}

/** BT-301: the draft with each leg's league filled in by its game, while none was typed for the dutch or on the leg. */
export function withDraftLeagues(d: DutchDraft, leagueOf: LeagueOf): DutchDraft {
  if (d.league !== undefined) return d;
  const games = resolvedPicks(d, 'game');
  const fill = (l: DraftLeg, game: string | null): DraftLeg => (l.league === undefined && game ? { ...l, ...leagueMark(leagueOf(game, l.sport || d.sport)) } : l);
  return { ...d, rows: d.rows.map((r, i) => ({ ...r, legs: r.legs.map((l, k) => fill(l, games.rows[i]![k]!.value)) })), shared: d.shared.map((l, k) => fill(l, games.shared[k]!.value)) };
}

/** What the dutch's League box says: the one every leg has; `mixed`: they have not the same one. */
const draftOne = (d: DutchDraft, k: 'league' | 'spot'): { text: string; mixed: boolean } => {
  const all = [...d.rows.flatMap((r) => r.legs), ...d.shared].map((l) => l[k] ?? d[k] ?? '');
  const mixed = all.some((x) => normalize(x) !== normalize(all[0] ?? ''));
  return { text: mixed ? '' : (all[0] ?? d[k] ?? ''), mixed };
};
export function draftLeague(d: DutchDraft): { league: string; mixed: boolean } {
  const { text, mixed } = draftOne(d, 'league');
  return { league: text, mixed };
}
/** BT-333: its Spot box, the same way. */
export const draftSpot = (d: DutchDraft) => draftOne(d, 'spot');

/** Typed in that box: every leg's. */
export const withDraftLeague = (d: DutchDraft, league: string): DutchDraft => {
  const clear = (l: DraftLeg): DraftLeg => ({ ...l, league: undefined });
  return { ...d, league, rows: d.rows.map((r) => ({ ...r, legs: r.legs.map(clear) })), shared: d.shared.map(clear) };
};
export const withDraftSpot = (d: DutchDraft, spot: string): DutchDraft => {
  const clear = (l: DraftLeg): DraftLeg => ({ ...l, spot: undefined });
  return { ...d, spot, rows: d.rows.map((r) => ({ ...r, legs: r.legs.map(clear) })), shared: d.shared.map(clear) };
};

/** BT-254: a dutch with a split on a later part of the game is live as a whole. */
export function draftOnlyLive(typed: DutchDraft): boolean {
  const d = cutDraftParts(typed);
  return onlyLive({ legs: [...d.rows.flatMap((r) => r.legs.map((l) => draftPart(d, l))), ...d.shared.map((l) => draftPart(d, l, true))] });
}

/** One bet per row, with the result set on it (a combination when it has 2+ legs with the shared ones), all with the same new dutch id. */
export function draftToBets(typed: DutchDraft, lastBook: string, dutchId: string, today = todayISO()): { ok: true; value: BetInput[] } | { ok: false; error: string } {
  const d = cutDraftParts(typed);
  if (d.rows.length < 2) return { ok: false, error: 'A dutch needs at least two selections' };
  const placedDate = d.placedDate.trim() ? parseDateInput(d.placedDate, today) : today;
  if (!placedDate) return { ok: false, error: 'Placed date: use dd/mm/yyyy' };
  const gameDate = d.gameDate.trim() ? parseDateInput(d.gameDate, today) : placedDate;
  if (!gameDate) return { ok: false, error: 'Game date: use dd/mm/yyyy' };
  const games = resolvedPicks(d, 'game');
  const markets = resolvedPicks(d, 'market');
  const missing = (p: { rows: ResolvedPick[][]; shared: ResolvedPick[] }) => [...p.rows.flat(), ...p.shared].some((x) => x.value == null);
  if (missing(games)) return { ok: false, error: 'Pick the game for each leg' };
  if (missing(markets)) return { ok: false, error: 'Pick the market for each leg' };
  // the count is there on part of a game only
  const takes = (l: DraftLeg) => {
    const [i, k] = [d.rows.findIndex((r) => r.legs.includes(l)), d.shared.indexOf(l)];
    const at = (p: typeof games) => (i >= 0 ? p.rows[i]![d.rows[i]!.legs.indexOf(l)] : p.shared[k])?.value ?? '';
    return takesScore({ sport: l.sport || d.sport, game: at(games), market: at(markets), selection: l.selection || (i >= 0 ? d.rows[i]!.selection : '') });
  };
  const onPart = (l: DraftLeg, shared = false) => {
    const on = draftPart(d, l, shared);
    const scoreIn = on.part !== 'full' && takes(l) ? readScoreIn(l.had) : null;
    return { ...on, scoreIn, had: on.part !== 'full' && l.had?.trim() && !scoreIn ? parseNumber(l.had) : null, minIn: on.part === 'more' && l.minIn?.trim() ? parseNumber(l.minIn) : null };
  };
  const typedHad = [...d.rows.flatMap((r) => r.legs.map((l) => ({ l, shared: false }))), ...d.shared.map((l) => ({ l, shared: true }))];
  const wrong = typedHad.find(({ l, shared }) => l.had?.trim() && draftPart(d, l, shared).part !== 'full' && !onPart(l, shared).scoreIn && (readScoreline(l.had) || readHad(parseNumber(l.had)) == null));
  if (wrong) return { ok: false, error: takes(wrong.l) ? scoreInError(wrong.l.sport || d.sport) : 'Had coming in must be a number (0 or more)' };
  if (typedHad.some(({ l, shared }) => draftPart(d, l, shared).part === 'more' && l.minIn?.trim() && readMinIn(parseNumber(l.minIn)) == null)) return { ok: false, error: MIN_ERROR };
  const books = resolvedBooks(d.rows, lastBook);
  const situation = draftOnlyLive(d) ? 'live' : d.situation;
  const out: BetInput[] = [];
  for (const [i, r] of d.rows.entries()) {
    const result: Result = r.result ?? 'pending';
    const legs = [
      ...r.legs.map((l, k) => ({ l, on: onPart(l), game: games.rows[i]![k]!.value!, market: markets.rows[i]![k]!.value! })),
      ...d.shared.map((l, k) => ({ l, on: onPart(l, true), game: games.shared[k]!.value!, market: markets.shared[k]!.value! })),
    ];
    const combo = legs.length >= 2;
    // BT-198: a leg of a copied split has its own result; one nobody marked follows a split that won or came back whole
    const legResult = (l: DraftLeg): Result => (!combo ? result : (l.result ?? 'pending') === 'pending' && (result === 'won' || result === 'void') ? result : (l.result ?? 'pending'));
    const leg = (x: (typeof legs)[number], selection: string, odds: number | null) => ({ sport: x.l.sport || d.sport, game: x.game, market: x.market, selection, odds, result: legResult(x.l), actual: x.l.actual ?? '', ...x.on, ...leagueMark(x.l.league ?? d.league), ...spotMark(x.l.spot ?? d.spot), ...(combo ? { ...legMark(x.l.overtime), ...(d.noBrainer ? {} : nbMark(x.l.noBrainer)) } : {}) });
    const made = combo ? legs.map((x) => leg(x, x.l.selection, x.l.odds)) : [leg(legs[0]!, legs[0]!.l.selection || r.selection, r.odds)];
    const voided = combo && made.some(isVoid);
    // a combination is on part of the game when all of it is
    const { on } = legs[0]!;
    const whole = legs.every((x) => x.on.part === on.part && x.on.timeLeft === on.timeLeft) ? on : { part: 'full' as GamePart, timeLeft: '' };
    const v = validateBet({
      book: books[i],
      placedDate,
      gameDate,
      type: combo ? 'combination' : 'solo',
      situation,
      stake: r.stake,
      odds: voided ? (reducedOdds(r.odds, made) ?? r.odds) : r.odds,
      ...(voided ? { fullOdds: r.odds } : {}),
      result,
      cashout: result === 'cash-out' ? parseNumber(r.cashout ?? '') : null,
      label: r.label ?? '',
      labelWhy: r.labelWhy ?? '',
      labelReasons: r.labelReasons ?? [],
      labelInjury: r.labelInjury ?? null,
      overtime: combo ? null : (legs[0]!.l.overtime ?? null),
      preAnalysis: '',
      liveAnalysis: '',
      postAnalysis: '',
      betText: combo ? legs.map((x) => x.l.selection.trim()).join(' + ') : '',
      ...whole,
      had: combo ? null : on.had,
      dutchId,
      rolloverId: d.rolloverId ?? null,
      ladder: d.ladder ?? null,
      source: d.source ?? null,
      money: d.money,
      hypoBonus: d.hypoBonus,
      noBrainer: !!d.noBrainer,
      tvGame: !!d.tvGame,
      special: d.special ?? null,
      bankOnWin: !!d.bankOnWin,
      legs: made,
    });
    if (!v.ok)
      return {
        ok: false,
        error: `${r.selection || `Selection ${i + 1}`}: ${v.error}`,
      };
    out.push(v.value);
  }
  return { ok: true, value: out };
}

/**
 * Validates and saves a draft. `onSaved` (the Betting Tool clearing itself, BT-9) runs only after the save succeeded;
 * a refused draft or a failed save leaves everything as it was and returns the error to show.
 */
export async function logDraft(
  d: DutchDraft,
  lastBook: string,
  dutchId: string,
  create: (inputs: BetInput[]) => Promise<Bet[]>,
  onSaved?: (bets: Bet[]) => void,
): Promise<{ ok: true; bets: Bet[] } | { ok: false; error: string }> {
  const v = draftToBets(d, lastBook, dutchId);
  if (!v.ok) return v;
  let bets: Bet[];
  try {
    bets = await create(v.value);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  onSaved?.(bets);
  return { ok: true, bets };
}

export interface DutchEditPlan {
  /** Splits that still exist: saved over their bet, result, cash-out, analysis and leg results kept. */
  updates: { id: string; patch: Omit<BetInput, 'unitSize'> & { unitSize?: number | null } }[];
  /** Splits added in the edit: new pending bets in the same dutch. */
  creates: BetInput[];
  /** Bets whose split was removed. */
  deletes: string[];
}

/**
 * What saving an edited dutch does (BT-12): each row with a bet updates that bet in place (same dutch id; its result,
 * cash-out, analysis and the results of legs that are still there are kept), a new row adds a pending bet, a removed
 * row deletes its bet.
 */
export function planDutchEdit(d: DutchDraft, original: Bet[], lastBook: string, dutchId: string, today = todayISO(), sizes: UnitSizes = NO_UNITS): { ok: true; plan: DutchEditPlan } | { ok: false; error: string } {
  const v = draftToBets(d, lastBook, dutchId, today);
  if (!v.ok) return v;
  const byId = new Map(original.map((b) => [b.id, b]));
  const plan: DutchEditPlan = { updates: [], creates: [], deletes: [] };
  for (const [i, input] of v.value.entries()) {
    const old = d.rows[i]!.betId ? byId.get(d.rows[i]!.betId!) : undefined;
    if (!old) {
      plan.creates.push(input);
      continue;
    }
    const legs = input.legs.map((l, k) => {
      if (input.type === 'solo') return { ...l, result: old.result, actual: old.legs[0]?.actual ?? '' };
      // BT-104: a leg's overtime mark stays with it
      const same = old.legs.find((o) => isLeg(o.selection, l.selection)) ?? (old.legs.length === input.legs.length ? old.legs[k] : undefined);
      return { ...l, result: same?.result ?? 'pending', actual: same?.actual ?? '', ...legMark(same?.overtime) };
    });
    // units: the same money keeps the bet's own unit size (left out, so it isn't cleared); a new money type takes
    // that type's unit size now, like the bet form
    const { unitSize: _drop, ...rest } = input;
    void _drop;
    const unit = old.money === input.money ? {} : { unitSize: sizes[input.money] };
    plan.updates.push({ id: old.id, patch: { ...rest, ...unit, hypoBonus: !!input.hypoBonus, result: old.result, cashout: old.cashout, preAnalysis: old.preAnalysis, liveAnalysis: old.liveAnalysis, postAnalysis: old.postAnalysis, label: old.label, labelLink: old.labelLink ?? '', labelWhy: old.labelWhy ?? '', labelReasons: old.labelReasons ?? [], labelInjury: old.labelInjury ?? null, overtime: old.overtime ?? null, confidence: old.confidence ?? null, confidenceAt: old.confidenceAt ?? null, fullOdds: old.fullOdds ?? null, legs } });
  }
  const kept = new Set(d.rows.map((r) => r.betId).filter(Boolean));
  plan.deletes = original.filter((b) => !kept.has(b.id)).map((b) => b.id);
  return { ok: true, plan };
}
