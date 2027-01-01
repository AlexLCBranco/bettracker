// BT-30: the PP system. A batch is a pool of legs (each entered once, in a tier) plus the tickets ("PPs") made from
// them. A leg is settled once; every ticket's result follows from its legs, never typed. PPs live only on the PP page:
// they never count in the Bets or Analytics totals.
//
// Ticket odds = its legs' odds multiplied ("estimated"), unless the book's real price was typed over it. That is the
// second stated exception to "never multiply legs" (CLAUDE.md).

import { isValidISODate } from './dates';
import { bonusSpentOf, profit, winReturn } from './money';
import { DEFAULT_LOWEST, isAverage, isPPSize, lowestAt, sizeAmount, sizeOf, stakeLabel, type LowestBets, type PPSize, type Sized } from './ppSize';
import { MONEY, type Money } from './types';

export const PP_LEG_RESULTS = ['pending', 'won', 'lost', 'void'] as const;
export type PPLegResult = (typeof PP_LEG_RESULTS)[number];

export interface PPTier {
  id: string;
  name: string;
}

/**
 * Owner, 2026-11-27: any leg can be a combo: one pool leg made of several selections at the book's combo price. Its
 * parts can be from different sports, played on different days.
 */
export interface PPLegPart {
  sport: string;
  /** The day it is played, "YYYY-MM-DD"; "" not typed. */
  date: string;
  game: string;
  market: string;
  selection: string;
  odds: number;
  /** BT-130: this part is void: it stays on the leg but no longer counts (price, same-game rule). Absent = it counts. */
  void?: boolean;
}

export interface PPLeg {
  id: string;
  sport: string;
  game: string;
  market: string;
  selection: string;
  odds: number;
  /** A tier id of the batch. */
  tier: string;
  result: PPLegResult;
  /** What actually happened ("11", "111-112"), as BT-27. */
  actual: string;
  /** His confidence or theory on it. */
  note: string;
  /** A combo's selections (empty: a single selection). Its odds are the book's combo price; it settles as one leg. */
  parts: PPLegPart[];
  /** BT-130: only while some parts are void: the price with every part counting (`odds` is the remaining parts'). */
  fullOdds?: number;
}

/** A combo's parts multiplied: the estimate its price starts from (never forced: the book's price is typed over it). */
export const partsOdds = (parts: Pick<PPLegPart, 'odds'>[]) => Math.round(parts.reduce((p, x) => p * x.odds, 1) * 100) / 100;

/** The parts of a combo that still count (BT-130). */
export const liveParts = (parts: PPLegPart[]) => parts.filter((x) => !x.void);

/** A leg's text where it cannot be struck through: a combo with a void part says so, "A + B (void)". */
export const legText = (l: Pick<PPLeg, 'selection' | 'parts'>) => (l.parts.some((x) => x.void) ? l.parts.map((x) => (x.void ? `${x.selection} (void)` : x.selection)).join(' + ') : l.selection);

/**
 * BT-130: a combo with these parts void (one flag per part). The leg stays pending at `price`, or at the remaining parts'
 * odds multiplied (estimated); every part void: the whole leg is void; none: it is back at its full price.
 */
export function withVoidParts(leg: PPLeg, flags: boolean[], price?: number | null): PPLeg {
  const { fullOdds, ...rest } = leg;
  const full = fullOdds ?? leg.odds;
  const wasAllVoid = leg.parts.length > 0 && leg.parts.every((x) => x.void);
  const parts = leg.parts.map((x, i): PPLegPart => {
    const { void: _was, ...p } = x;
    void _was;
    return flags[i] ? { ...p, void: true } : p;
  });
  if (parts.length && parts.every((x) => x.void)) return { ...rest, parts, odds: full, result: 'void' };
  const result = wasAllVoid && leg.result === 'void' ? 'pending' : leg.result;
  if (!parts.some((x) => x.void)) return { ...rest, parts, odds: full, result };
  return { ...rest, parts, odds: price ?? partsOdds(liveParts(parts)), fullOdds: full, result };
}

export interface PPTicket {
  id: string;
  /** PP 1, PP 2, ... */
  number: number;
  legIds: string[];
  placed: boolean;
  /** The book's real price, typed over the estimate; null = estimated from the legs. */
  oddsOverride: number | null;
  /** This PP's own stake (owner, 2026-11-27: same payout on every PP); null = the batch's stake (batches from before). */
  stake: number | null;
  /** BT-130: this PP's own price for a leg (by leg id), when the odds moved between one PP and another. A combo: with every part counting. */
  legOdds?: Record<string, number>;
  /** BT-130: legs left out of this PP only: they count as void here, whatever they do elsewhere. */
  out?: string[];
  /** BT-130: what a swapped-in leg replaced ("was Liverpool ML"). */
  was?: { leg: string; text: string }[];
  /** BT-134: paid whole by the batch's bonus; absent = his own money. In an all-bonus batch every PP is: read it with `onBonus`. */
  bonus?: boolean;
}

/** PP board: a pick on the board that is not a leg: it counts nowhere. `odds` 0 = none typed yet. */
export interface ParkedLeg extends Pick<PPLeg, 'id' | 'sport' | 'game' | 'market' | 'selection' | 'odds' | 'note' | 'parts'> {
  /** "maybe" (Mulling on screen), "small", "trash", or the tier whose column it stands in while it has no odds. */
  pile: string;
  /** In the trash: the column it was in. */
  from?: string;
  /** How it went, when that is known (it came from a settled bet, or was a settled leg); absent = pending. */
  result?: Exclude<PPLegResult, 'pending'>;
  actual?: string;
}

/** PP board: what the board has that the legs do not (src/lib/ppBoard.ts). */
export interface PPBoard {
  parked: ParkedLeg[];
  /** A card's colour, by id (a leg's too). */
  tints: Record<string, number>;
  /** A pick typed at odds under this waits in Small picks. */
  line: number;
  /** The plan's numbers while no PPs are made with them (a scheme, as `PPBatch.scheme`). */
  plan?: Record<string, unknown>;
}

export interface PPBatch {
  id: string;
  name: string;
  placedDate: string;
  book: string;
  /** The size's amount (BT-133): the minimum stake per PP (the longest PP gets it, shorter ones more) or the average one. A PP with no stake of its own is at it. */
  stake: number;
  /** BT-133: absent on batches from before: read it with `sizeOf`. */
  size?: PPSize;
  /** BT-133: the book's lowest bet when the size was chosen; absent = 0.50. */
  lowest?: number;
  targetOdds: number;
  money: Money;
  /** The scheme used to build it (BT-31); null for batches made by hand. */
  scheme: Record<string, unknown> | null;
  /** BT-132: the most the batch may cost, in its own money; absent or null = no ceiling (every batch from before). With a `bonus`: the most of HIS money, 0 or more. */
  ceiling?: number | null;
  /** BT-134: the bonus that pays part of a real or hypothetical batch; absent or null = none. Never on an all-bonus batch (money "bonus"). */
  bonus?: number | null;
  /** BT-134: the book's conditions for the bonus, in his words. */
  bonusNote?: string;
  /** BT-309: the id of the mission whose bonus it was made with; read it with `missionOfBatch` (src/lib/missionBonus.ts). It only links. */
  bonusFrom?: string;
  notes: string;
  /** Ordered: the first is the most confident ("Major-major"). */
  tiers: PPTier[];
  legs: PPLeg[];
  tickets: PPTicket[];
  /** PP board: absent on batches that never used the board. */
  board?: PPBoard;
  createdAt: string;
  updatedAt: string;
}

export type BatchInput = Omit<PPBatch, 'id' | 'createdAt' | 'updatedAt'>;

export const DEFAULT_TIERS: PPTier[] = [
  { id: 'mm', name: 'Major-major' },
  { id: 'major', name: 'Major' },
  { id: 'shot', name: 'PP shot' },
];

export const DEFAULT_TARGET = 20;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** "Batch 23/11". */
/** BT-360: on a mission's bonus, `bonusBook` is that mission's book: "Old Book mission bonus 31/12". */
export const defaultBatchName = (iso: string, bonusBook?: string) => `${bonusBook?.trim() ? `${bonusBook.trim()} mission bonus` : 'Batch'} ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export type TicketResult = 'pending' | 'won' | 'lost' | 'void';
export type TicketStatus = 'alive' | 'one-away' | 'won' | 'dead' | 'void';

export const STATUS_LABEL: Record<TicketStatus, string> = { alive: 'Alive', 'one-away': 'One leg away', won: 'Won', dead: 'Dead', void: 'Void' };

/** BT-130: a leg as one PP has it: at that PP's own price, and void when left out of it. */
function legOn(t: PPTicket, l: PPLeg): PPLeg {
  const own = t.legOdds?.[l.id];
  const out = t.out?.includes(l.id);
  if (own == null && !out) return l;
  const view = { ...l };
  if (own != null) {
    view.odds = l.fullOdds ? (own * l.odds) / l.fullOdds : own;
    if (l.fullOdds) view.fullOdds = own;
  }
  if (out) view.result = 'void';
  return view;
}

/** A ticket's legs as this PP has them (its own prices, the ones left out void), in the ticket's order (unknown ids dropped). */
export function ticketLegs(t: PPTicket, legs: PPLeg[]): PPLeg[] {
  const byId = new Map(legs.map((l) => [l.id, l]));
  return t.legIds.map((id) => byId.get(id)).filter((l): l is PPLeg => !!l).map((l) => legOn(t, l));
}

/** What the legs (and combo parts) that went void took out of a price the book gave for all of them. */
export const voidFactor = (mine: Pick<PPLeg, 'result' | 'odds' | 'fullOdds'>[]) =>
  mine.reduce((p, l) => (l.result === 'void' ? p * (l.fullOdds ?? l.odds) : l.fullOdds ? (p * l.fullOdds) / l.odds : p), 1);

/** "Liverpool ML, Kane 2+": what the legs swapped into this PP replaced (BT-130); '' when nothing was. */
export const wasText = (t: Pick<PPTicket, 'was' | 'legIds'>) => (t.was ?? []).filter((w) => t.legIds.includes(w.leg)).map((w) => w.text).join(', ');

/** Derived, never typed: lost as soon as a leg is lost; won when every leg is won or void and one is won; void when all are void. */
export function ticketResult(legs: Pick<PPLeg, 'result'>[]): TicketResult {
  if (legs.some((l) => l.result === 'lost')) return 'lost';
  if (legs.some((l) => l.result === 'pending')) return 'pending';
  if (legs.some((l) => l.result === 'won')) return 'won';
  return 'void';
}

/** For reading: Alive (no lost leg, legs pending), One leg away (alive with exactly one pending), Won, Dead, Void. */
export function ticketStatus(legs: Pick<PPLeg, 'result'>[]): TicketStatus {
  const r = ticketResult(legs);
  if (r === 'lost') return 'dead';
  if (r === 'won') return 'won';
  if (r === 'void') return 'void';
  return legs.filter((l) => l.result === 'pending').length === 1 ? 'one-away' : 'alive';
}

export const isAlive = (s: TicketStatus) => s === 'alive' || s === 'one-away';

/**
 * The odds a ticket is at. Estimated: the non-void legs' odds multiplied (a void leg drops out). Typed over: the book's
 * price, divided by the odds of legs (and combo parts) that went void since (the book recalculates the same way).
 */
export function ticketOdds(t: PPTicket, legs: PPLeg[]): { odds: number; estimated: boolean } {
  const mine = ticketLegs(t, legs);
  const live = mine.filter((l) => l.result !== 'void').reduce((p, l) => p * l.odds, 1);
  if (t.oddsOverride != null) return { odds: t.oddsOverride / voidFactor(mine), estimated: false };
  return { odds: live, estimated: true };
}

/** A PP's stake: its own, else the batch's. */
export const ticketStake = (t: Pick<PPTicket, 'stake'>, batch: Pick<PPBatch, 'stake'>) => t.stake ?? batch.stake;

/** BT-134: is this PP paid by a bonus? In an all-bonus batch every PP is. */
export const onBonus = (t: Pick<PPTicket, 'bonus'>, batch: Pick<PPBatch, 'money'>) => batch.money === 'bonus' || t.bonus === true;

/** The money a PP's stake is in. A hypothetical batch's bonus is a rehearsal: H$ all the same. */
export const stakeMoney = (t: Pick<PPTicket, 'bonus'>, batch: Pick<PPBatch, 'money'>): Money => (t.bonus && batch.money === 'real' ? 'bonus' : batch.money);

/** What each 1.00 staked brings in when the PP wins: its odds, or without the stake on a bonus (BT-33). */
export const winsPer = (odds: number, bonus: boolean) => (bonus ? odds - 1 : odds);

/** BT-134: is the batch paid by both a bonus and his own money (or may it be)? */
export const isMixed = (batch: Pick<PPBatch, 'money' | 'bonus' | 'tickets'>) => batch.money !== 'bonus' && (batch.bonus != null || batch.tickets.some((t) => t.bonus));

/** BT-134: a PP moved to the bonus or to his own money by hand. Not placed yet, its stake moves with it so a win still brings in the same. */
export function payWith(t: PPTicket, batch: Pick<PPBatch, 'legs' | 'money'> & Sized, bonus: boolean): PPTicket {
  const { bonus: was, ...rest } = t;
  const { odds } = ticketOdds(t, batch.legs);
  const moved = !!was !== bonus && !t.placed && odds > 1 ? Math.max(stakeRule(batch).lowest, round2((ticketStake(t, batch) * winsPer(odds, !!was)) / winsPer(odds, bonus))) : t.stake;
  return { ...rest, stake: moved, ...(bonus ? { bonus: true } : {}) };
}

/**
 * Owner, 2026-11-27: he types only the minimum per PP; each PP's stake follows so every PP pays about the same if it
 * wins. The longest PP gets the minimum; the others minimum × longest odds ÷ their odds, rounded to the cent, never under
 * the minimum.
 */
export function equalPayoutStakes(odds: number[], min: number): number[] {
  if (!odds.length) return [];
  const top = Math.max(...odds);
  return odds.map((o) => Math.max(min, round2((min * top) / o)));
}

/** How a batch's stakes are set: where they start, and what a cost ceiling (BT-132) may do to them. */
export interface StakeRule {
  amount: number;
  /** minimum: the longest PP gets the amount, shorter ones more; average: the amount is the average PP's. */
  kind: 'minimum' | 'average';
  /** The amount is a floor a ceiling never lowers; soft: every stake comes down together to fit, never under `lowest`. */
  hard: boolean;
  /** The least a PP may be staked, whatever the ceiling. */
  lowest: number;
}

/** A batch's stake rule, by its size (BT-133): only Micro's minimum is hard. A Custom amount typed under the book's lowest bet is taken at his word. */
export function stakeRule(batch: Sized): StakeRule {
  const size = sizeOf(batch);
  const amount = batch.stake;
  if (size === 'micro') return { amount, kind: 'minimum', hard: true, lowest: amount };
  const lowest = batch.lowest ?? DEFAULT_LOWEST;
  return isAverage(size) ? { amount, kind: 'average', hard: false, lowest } : { amount, kind: 'minimum', hard: false, lowest: Math.min(lowest, amount) };
}

/** BT-133: the average stake when it is over the size's amount, because the longest PP is held at the book's lowest bet and the others rose with it; else null. */
export function raisedAverage(rule: StakeRule, stakes: number[]): number | null {
  if (rule.kind !== 'average' || !stakes.length) return null;
  const average = round2(sum2(stakes) / stakes.length);
  return average > rule.amount ? average : null;
}

export interface StakeFit {
  stakes: number[];
  total: number;
  /** What the total is over the ceiling by, in whole cents; 0: it fits, or there is no ceiling. */
  over: number;
  /** Soft stakes brought down to fit: the amount (its minimum or average, as the rule's kind) before and after. */
  lowered: { from: number; to: number } | null;
}

const sum2 = (xs: number[]) => round2(xs.reduce((a, x) => a + x, 0));

/** What every PP pays by its rule. `odds`: what each 1.00 brings in (`winsPer`). */
export const rulePays = (odds: number[], rule: StakeRule) => {
  const top = Math.max(...odds);
  return rule.kind === 'minimum' ? rule.amount * top : Math.max(rule.lowest * top, (rule.amount * odds.length) / odds.reduce((a, o) => a + 1 / o, 0));
};
/** The stakes that bring in `pays`, none under the lowest bet. */
export const stakesPaying = (pays: number, odds: number[], rule: Pick<StakeRule, 'lowest'>) => odds.map((o) => Math.max(rule.lowest, round2(pays / o)));
/** The amount these stakes are at, in the rule's own terms: the least one, or the average. */
export const stakeLevel = (xs: number[], rule: Pick<StakeRule, 'kind'>) => (rule.kind === 'minimum' ? Math.min(...xs) : round2(xs.reduce((a, x) => a + x, 0) / xs.length));

/**
 * The PPs' stakes at these odds, every PP paying about the same, under an optional ceiling (BT-132). A hard rule's stakes are
 * the same with and without one. A soft rule over it comes down only as far as needed, never under `lowest`: when even that
 * is over, the stakes are the lowest there can be and `over` says by how much. For bonus PPs the "odds" are `winsPer`:
 * src/lib/ppBonus.ts prices a whole batch, whatever pays for it.
 */
export function fitStakes(odds: number[], rule: StakeRule, ceiling: number | null = null): StakeFit {
  if (!odds.length) return { stakes: [], total: 0, over: 0, lowered: null };
  const top = Math.max(...odds);
  const least = rule.lowest * top;
  const at = (pays: number) => stakesPaying(pays, odds, rule);
  const pays = rulePays(odds, rule);
  const stakes = rule.kind === 'minimum' ? equalPayoutStakes(odds, rule.amount) : at(pays);
  const overBy = (xs: number[]) => (ceiling == null ? 0 : Math.max(0, round2(sum2(xs) - ceiling)));
  const fit = (xs: number[], lowered: StakeFit['lowered'] = null): StakeFit => ({ stakes: xs, total: sum2(xs), over: overBy(xs), lowered });
  if (rule.hard || !overBy(stakes) || least >= pays) return fit(stakes);
  if (overBy(at(least))) return fit(at(least));
  // the most every PP can pay with the total still under the ceiling
  let lo = least;
  let hi = pays;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (overBy(at(mid))) hi = mid;
    else lo = mid;
  }
  return fit(at(lo), { from: stakeLevel(stakes, rule), to: stakeLevel(at(lo), rule) });
}

/** The most PPs a ceiling could ever pay for, each at the least a PP may be staked. */
export const mostPPs = (rule: Pick<StakeRule, 'lowest'>, ceiling: number) => Math.floor(ceiling / rule.lowest + 1e-9);

/** Batches newest first: by placed date, then by when they were made. */
export const newestFirst = <T extends Pick<PPBatch, 'placedDate' | 'createdAt'>>(batches: T[]): T[] =>
  [...batches].sort((a, b) => (a.placedDate === b.placedDate ? (a.createdAt < b.createdAt ? 1 : -1) : a.placedDate < b.placedDate ? 1 : -1));

/** BT-132: the ceiling a new batch of this size starts with: the last one of that size's, on or off (BT-133: a Micro batch's 10 never lands on a Big one). With a bonus it is another number, his own money only: those batches are left out. */
export const startingCeiling = (batches: PPBatch[], size: PPSize): number | null => newestFirst(batches.filter((b) => sizeOf(b) === size && b.bonus == null))[0]?.ceiling ?? null;

/** BT-133: the size a new batch starts with: the last batch's (Micro with none), and its amount when that was typed. */
export function startingSize(batches: PPBatch[]): { size: PPSize; typed: number | null } {
  const last = newestFirst(batches)[0];
  const size = last ? sizeOf(last) : 'micro';
  return { size, typed: last && size === 'custom' ? last.stake : null };
}

type StakeChange = Partial<Pick<PPBatch, 'stake' | 'size' | 'lowest' | 'ceiling' | 'tickets'>>;

/** Another amount for the batch; PPs without a stake of their own (from before) keep the one they had. */
const restake = (batch: PPBatch, stake: number): StakeChange => ({
  stake,
  ...(stake !== batch.stake && batch.tickets.some((t) => t.stake == null) ? { tickets: batch.tickets.map((t) => ({ ...t, stake: ticketStake(t, batch) })) } : {}),
});

/** BT-133: a size picked in Edit: its amount, and the ceiling last used with it (with a bonus: what he'd add stays). No PP's stake changes. */
export function pickSize(batch: PPBatch, size: PPSize, lows: LowestBets, batches: PPBatch[]): StakeChange {
  const lowest = lowestAt(lows, batch.book);
  return { ...restake(batch, sizeAmount(size, lowest) ?? batch.stake), size, lowest, ...(batch.bonus == null ? { ceiling: startingCeiling(batches.filter((b) => b.id !== batch.id), size) } : {}) };
}

/** BT-133: an amount typed over the size's in Edit: the batch is Custom. No PP's stake changes. */
export const typeStake = (batch: PPBatch, stake: number): StakeChange => ({ ...restake(batch, stake), size: 'custom' });

/** BT-133: another book in Edit: its lowest bet counts (Micro's amount too) while the batch has no PPs; one already made keeps its stake. */
export function moveBook(batch: PPBatch, book: string, lows: LowestBets): Partial<Pick<PPBatch, 'book' | 'stake' | 'lowest'>> {
  if (batch.tickets.length) return { book };
  const lowest = lowestAt(lows, book);
  return { book, lowest, ...(sizeOf(batch) === 'micro' ? { stake: lowest } : {}) };
}

/** BT-134: another kind of money in Edit. All on the bonus: what was the batch's bonus is what it may cost. */
export const pickMoney = (batch: Pick<PPBatch, 'bonus'>, money: Money): Partial<Pick<PPBatch, 'money' | 'bonus' | 'ceiling'>> => (money === 'bonus' && batch.bonus != null ? { money, bonus: null, ceiling: batch.bonus } : { money });

/** BT-132: what every PP of the batch costs, placed or not, when that is over its ceiling (a stake typed higher, a PP added or a leg swapped since); else null. PPs on a bonus added to his own money never count (BT-134). */
export function overCeiling(batch: Pick<PPBatch, 'stake' | 'tickets' | 'ceiling'> & Partial<Pick<PPBatch, 'money'>>): { total: number; over: number } | null {
  if (batch.ceiling == null) return null;
  const total = sum2(batch.tickets.filter((t) => !t.bonus || batch.money === 'bonus').map((t) => ticketStake(t, batch)));
  const over = round2(total - batch.ceiling);
  return over > 0 ? { total, over } : null;
}

/** The stake a new PP at these odds gets to bring in what the batch's PPs do (the largest payout among them), on the bonus or not, never under the least its rule allows. */
export function suggestStake(odds: number, batch: Pick<PPBatch, 'stake' | 'size' | 'lowest' | 'legs' | 'tickets' | 'money'>, bonus = batch.money === 'bonus'): number {
  const payouts = batch.tickets.map((t) => ticketStake(t, batch) * winsPer(ticketOdds(t, batch.legs).odds, onBonus(t, batch)));
  const payout = payouts.length ? Math.max(...payouts) : 0;
  return odds > 1 && payout > 0 ? Math.max(stakeRule(batch).lowest, round2(payout / winsPer(odds, bonus))) : Math.max(stakeRule(batch).lowest, batch.stake);
}

export interface TicketView {
  ticket: PPTicket;
  legs: PPLeg[];
  result: TicketResult;
  status: TicketStatus;
  odds: number;
  estimated: boolean;
  /** Pending legs left. */
  left: number;
  stake: number;
  /** BT-134: paid by a bonus (`onBonus`). */
  bonus: boolean;
  /** The money its stake is in (`stakeMoney`). What it pays is in the batch's profit money, `profitMoney(batch.money)`. */
  money: Money;
  /** What it pays if it wins, as it is now; once won, what it paid (on a bonus: the winnings only, never the stake). */
  potential: number;
  /** Settled: profit in the batch's profit money (on a bonus: real money won). 0 while pending. */
  profit: number;
}

export function ticketView(t: PPTicket, batch: Pick<PPBatch, 'legs' | 'stake' | 'money'>): TicketView {
  const legs = ticketLegs(t, batch.legs);
  const result = ticketResult(legs);
  const { odds, estimated } = ticketOdds(t, batch.legs);
  const stake = ticketStake(t, batch);
  const bonus = onBonus(t, batch);
  // BT-33's rules, PP by PP; a hypothetical batch's bonus follows them too, in H$
  const asBet = { stake, odds, result, cashout: null, money: bonus ? ('bonus' as const) : batch.money };
  return {
    ticket: t,
    legs,
    result,
    status: ticketStatus(legs),
    odds,
    estimated,
    left: legs.filter((l) => l.result === 'pending').length,
    stake,
    bonus,
    money: stakeMoney(t, batch),
    potential: winReturn(asBet),
    profit: result === 'pending' ? 0 : profit(asBet),
  };
}

export interface LegUse {
  /** Tickets containing the leg. */
  on: number;
  /** Of those, still alive. */
  alive: number;
  /** Alive tickets where this is the last pending leg: settling it decides them. */
  decides: number;
}

export function legUse(batch: Pick<PPBatch, 'legs' | 'tickets'>): Map<string, LegUse> {
  const m = new Map<string, LegUse>(batch.legs.map((l) => [l.id, { on: 0, alive: 0, decides: 0 }]));
  for (const t of batch.tickets) {
    const legs = ticketLegs(t, batch.legs);
    const status = ticketStatus(legs);
    const pending = legs.filter((l) => l.result === 'pending');
    for (const l of legs) {
      const u = m.get(l.id)!;
      u.on++;
      if (isAlive(status)) u.alive++;
    }
    if (isAlive(status) && pending.length === 1) m.get(pending[0]!.id)!.decides++;
  }
  return m;
}

/**
 * Owner, 2026-11-27: the system the batch was built with, read from its PPs: per tier (in tier order), how many of
 * its legs each PP carries (min–max when PPs differ) and how many legs the tier has in the pool. Tiers no PP uses are
 * left out; legs of an unknown tier count as "No tier". Short names by the tier's place, as the builder's roles
 * (owner): the first "mjmj", the last of 3+ "shot", the ones between "mj" (a second Major level "mj2", ...).
 */
export function batchSystem(batch: Pick<PPBatch, 'tiers' | 'legs' | 'tickets'>): { tier: PPTier; short: string; min: number; max: number; pool: number }[] {
  const known = new Set(batch.tiers.map((t) => t.id));
  const tierOf = new Map(batch.legs.map((l) => [l.id, known.has(l.tier) ? l.tier : '']));
  const n = batch.tiers.length;
  const short = (i: number) => (i === 0 ? 'mjmj' : i === n - 1 && n >= 3 ? 'shot' : i === 1 ? 'mj' : `mj${i}`);
  const tiers = [...batch.tiers.map((tier, i) => ({ tier, short: short(i) })), { tier: { id: '', name: 'No tier' }, short: 'no tier' }];
  const out: { tier: PPTier; short: string; min: number; max: number; pool: number }[] = [];
  if (!batch.tickets.length) return out;
  for (const { tier, short } of tiers) {
    const counts = batch.tickets.map((t) => t.legIds.filter((id) => tierOf.get(id) === tier.id).length);
    const max = Math.max(...counts);
    if (max > 0) out.push({ tier, short, min: Math.min(...counts), max, pool: batch.legs.filter((l) => tierOf.get(l.id) === tier.id).length });
  }
  return out;
}

/** The legs of each tier, in tier order; within a tier the legs that decide tickets first, then as entered. */
export function legsByTier(batch: Pick<PPBatch, 'tiers' | 'legs' | 'tickets'>): { tier: PPTier; legs: PPLeg[] }[] {
  const use = legUse(batch);
  const known = new Set(batch.tiers.map((t) => t.id));
  const groups = batch.tiers.map((tier) => ({ tier, legs: batch.legs.filter((l) => l.tier === tier.id) }));
  const orphans = batch.legs.filter((l) => !known.has(l.tier));
  if (orphans.length) groups.push({ tier: { id: '', name: 'No tier' }, legs: orphans });
  for (const g of groups) {
    const pos = new Map(g.legs.map((l, i) => [l.id, i]));
    g.legs.sort((a, b) => Number(use.get(b.id)!.decides > 0) - Number(use.get(a.id)!.decides > 0) || pos.get(a.id)! - pos.get(b.id)!);
  }
  return groups.filter((g) => g.legs.length || g.tier.id);
}

export interface BatchSummary {
  tickets: number;
  won: number;
  alive: number;
  oneAway: number;
  dead: number;
  void: number;
  /** Placed tickets only, whatever paid for them. */
  staked: number;
  /** BT-134: of that, on a bonus and on his own (or hypothetical) money. */
  stakedBonus: number;
  stakedOwn: number;
  /** What the settled placed tickets paid back (bonus: real winnings; void: the stake back). */
  returned: number;
  /** Against his own money: a bonus PP never costs any. */
  profit: number;
  /** Real money the settled bonus PPs won. */
  bonusWon: number;
  /** That / the bonus they spent (BT-33); null with none spent. */
  converted: number | null;
}

export function batchSummary(batch: PPBatch): BatchSummary {
  const s: BatchSummary = { tickets: batch.tickets.length, won: 0, alive: 0, oneAway: 0, dead: 0, void: 0, staked: 0, stakedBonus: 0, stakedOwn: 0, returned: 0, profit: 0, bonusWon: 0, converted: null };
  let bonusSpent = 0;
  for (const t of batch.tickets) {
    const v = ticketView(t, batch);
    if (v.status === 'won') s.won++;
    else if (v.status === 'dead') s.dead++;
    else if (v.status === 'void') s.void++;
    else {
      s.alive++;
      if (v.status === 'one-away') s.oneAway++;
    }
    if (!t.placed) continue;
    const { stake } = v;
    s.staked += stake;
    if (v.bonus) s.stakedBonus += stake;
    else s.stakedOwn += stake;
    if (v.result === 'pending') continue;
    s.profit += v.profit;
    // bonus money: the stake was never real money, so what came back is the winnings (and nothing on a void)
    s.returned += v.bonus ? v.profit : stake + v.profit;
    if (!v.bonus) continue;
    s.bonusWon += v.profit;
    bonusSpent += bonusSpentOf({ stake, result: v.result });
  }
  for (const k of ['staked', 'stakedBonus', 'stakedOwn', 'returned', 'profit', 'bonusWon'] as const) s[k] = round2(s[k]);
  s.converted = bonusSpent > 0 ? s.bonusWon / bonusSpent : null;
  return s;
}

/**
 * Placed tickets as money items for the bankroll (BT-33), each in its own money (BT-134): a bonus PP comes out of the
 * bonus balance and its winnings go to the real one. A hypothetical batch's bonus touches neither: in H$ its stake costs
 * nothing, and a win brings in the winnings (the same as a cash-out of them on a stake of 0). BT-354: unless that bonus is
 * a claimed one (`entries`: its claim is in the bankroll): then its PPs come out of the hypothetical bonus balance.
 */
export function ticketMoney(batches: PPBatch[], entries: { hypoBonus?: boolean; mission?: string }[] = []) {
  const claims = new Set(entries.flatMap((e) => (e.hypoBonus && e.mission ? [e.mission] : [])));
  return batches.flatMap((b) =>
    b.tickets
      .filter((t) => t.placed)
      .map((t) => {
        const v = ticketView(t, b);
        const item = { money: v.money, book: b.book, placedDate: b.placedDate, stake: v.stake, odds: v.odds, result: v.result, cashout: null };
        if (!v.bonus || b.money !== 'hypothetical') return item;
        if (b.bonusFrom && claims.has(b.bonusFrom)) return { ...item, hypoBonus: true };
        return { ...item, stake: 0, ...(v.result === 'pending' ? {} : { result: 'cash-out' as const, cashout: v.profit }) };
      }),
  );
}

// Validation (server and import)

const ID = /^[A-Za-z0-9_-]{1,100}$/;
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export type ValidatedBatch = { ok: true; value: BatchInput } | { ok: false; error: string };

/** PP board: a stored or sent board, cleaned; undefined when there is none. A card that is a leg already, or does not read, is left out. */
export function readBoard(raw: unknown, legIds: Set<string>): PPBoard | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const parked: ParkedLeg[] = [];
  const seen = new Set(legIds);
  const oddsOf = (v: unknown) => Math.max(0, num(v) ?? 0);
  for (const x of (Array.isArray(r.parked) ? r.parked : []).slice(0, 300)) {
    const c = (x ?? {}) as Record<string, unknown>;
    const id = typeof c.id === 'string' && ID.test(c.id) ? c.id : '';
    const pile = str(c.pile, 100);
    if (!id || !pile || seen.has(id)) continue;
    seen.add(id);
    const parts = (Array.isArray(c.parts) ? c.parts : []).slice(0, 20).flatMap((p): PPLegPart[] => {
      const q = (p ?? {}) as Record<string, unknown>;
      const date = str(q.date);
      return oddsOf(q.odds) > 1 ? [{ sport: str(q.sport), date: isValidISODate(date) ? date : '', game: str(q.game), market: str(q.market), selection: str(q.selection), odds: oddsOf(q.odds), ...(q.void === true ? { void: true } : {}) }] : [];
    });
    const from = str(c.from, 100);
    const odds = oddsOf(c.odds);
    const result = PP_LEG_RESULTS.find((x) => x === c.result && x !== 'pending') as ParkedLeg['result'];
    const actual = result ? str(c.actual) : '';
    parked.push({ id, sport: str(c.sport), game: str(c.game), market: str(c.market), selection: str(c.selection), odds: odds > 1 ? odds : 0, note: str(c.note, 300), parts: parts.length > 1 ? parts : [], pile, ...(from ? { from } : {}), ...(result ? { result } : {}), ...(actual ? { actual } : {}) });
  }
  const tints: Record<string, number> = {};
  for (const [id, v] of Object.entries(r.tints && typeof r.tints === 'object' ? r.tints : {})) if (seen.has(id) && Number.isInteger(v) && (v as number) > 0 && (v as number) < 20) tints[id] = v as number;
  const line = num(r.line);
  const plan = r.plan && typeof r.plan === 'object' && !Array.isArray(r.plan) ? (r.plan as Record<string, unknown>) : null;
  return { parked, tints, line: line != null && line >= 1 && line <= 100 ? line : 1.7, ...(plan ? { plan } : {}) };
}

export function validateBatch(raw: unknown): ValidatedBatch {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Batch must be an object' };
  const r = raw as Record<string, unknown>;
  const placedDate = str(r.placedDate);
  if (!isValidISODate(placedDate)) return { ok: false, error: 'Placed date must be a valid date' };
  const name = str(r.name, 80) || defaultBatchName(placedDate);
  const size = r.size == null || r.size === '' ? undefined : r.size;
  if (size !== undefined && !isPPSize(size)) return { ok: false, error: 'Unknown batch size' };
  const stake = num(r.stake);
  if (stake == null || stake <= 0) return { ok: false, error: `${stakeLabel(size ?? 'custom')} must be a number above 0` };
  const lowest = r.lowest == null || r.lowest === '' ? null : round2(num(r.lowest) ?? 0);
  if (lowest != null && !(lowest > 0)) return { ok: false, error: "The book's lowest bet must be a number above 0" };
  const targetOdds = num(r.targetOdds) ?? DEFAULT_TARGET;
  if (!(targetOdds > 1)) return { ok: false, error: 'Target odds must be above 1' };
  const money = (r.money ?? 'real') as Money;
  if (!MONEY.includes(money)) return { ok: false, error: 'Money must be real, bonus or hypothetical' };
  const bonus = r.bonus == null || r.bonus === '' || money === 'bonus' ? null : round2(num(r.bonus) ?? 0);
  if (bonus != null && !(bonus > 0)) return { ok: false, error: 'The bonus must be a number above 0' };
  const bonusNote = str(r.bonusNote, 300);
  const bonusFrom = typeof r.bonusFrom === 'string' && ID.test(r.bonusFrom) ? r.bonusFrom : '';
  // with a bonus the ceiling is what he adds of his own: none typed is 0
  const ceiling = r.ceiling == null || r.ceiling === '' ? (bonus != null ? 0 : null) : round2(num(r.ceiling) ?? -1);
  if (ceiling != null && !(bonus != null ? ceiling >= 0 : ceiling > 0)) return { ok: false, error: bonus != null ? 'Your own money must be a number, 0 or more' : 'The cost ceiling must be a number above 0' };
  const scheme = r.scheme && typeof r.scheme === 'object' && !Array.isArray(r.scheme) ? (r.scheme as Record<string, unknown>) : null;

  const rawTiers = Array.isArray(r.tiers) && r.tiers.length ? r.tiers : DEFAULT_TIERS;
  const tiers: PPTier[] = [];
  for (const t of rawTiers) {
    const tr = (t ?? {}) as Record<string, unknown>;
    const id = typeof tr.id === 'string' && ID.test(tr.id) ? tr.id : '';
    const tname = str(tr.name, 40);
    if (!id || !tname) return { ok: false, error: 'Each tier needs an id and a name' };
    if (tiers.some((x) => x.id === id)) return { ok: false, error: `Tier ${id} appears twice` };
    tiers.push({ id, name: tname });
  }
  const tierIds = new Set(tiers.map((t) => t.id));

  const legs: PPLeg[] = [];
  for (const [i, l] of (Array.isArray(r.legs) ? r.legs : []).entries()) {
    const lr = (l ?? {}) as Record<string, unknown>;
    const id = typeof lr.id === 'string' && ID.test(lr.id) ? lr.id : '';
    if (!id) return { ok: false, error: `Leg ${i + 1} has no valid id` };
    if (legs.some((x) => x.id === id)) return { ok: false, error: `Leg ${i + 1}: the id appears twice` };
    const odds = num(lr.odds);
    if (odds == null || odds <= 1) return { ok: false, error: `Leg ${i + 1}: odds must be above 1` };
    const tier = str(lr.tier, 100);
    if (!tierIds.has(tier)) return { ok: false, error: `Leg ${i + 1}: unknown tier` };
    const result = (lr.result ?? 'pending') as PPLegResult;
    if (!PP_LEG_RESULTS.includes(result)) return { ok: false, error: `Leg ${i + 1}: result must be pending, won, lost or void` };
    const parts: PPLegPart[] = [];
    for (const [j, x] of (Array.isArray(lr.parts) ? lr.parts : []).slice(0, 20).entries()) {
      const xr = (x ?? {}) as Record<string, unknown>;
      const po = num(xr.odds);
      if (po == null || po <= 1) return { ok: false, error: `Leg ${i + 1}, part ${j + 1}: odds must be above 1` };
      const date = str(xr.date);
      if (date && !isValidISODate(date)) return { ok: false, error: `Leg ${i + 1}, part ${j + 1}: the date must be a valid date` };
      parts.push({ sport: str(xr.sport), date, game: str(xr.game), market: str(xr.market), selection: str(xr.selection), odds: po, ...(xr.void === true ? { void: true } : {}) });
    }
    if (parts.length === 1) return { ok: false, error: `Leg ${i + 1}: a combo needs two parts or more` };
    // the price with every part counting only means something while some, not all, of the parts are void
    const full = num(lr.fullOdds);
    const someVoid = parts.some((x) => x.void) && !parts.every((x) => x.void);
    if (someVoid && full != null && full <= 1) return { ok: false, error: `Leg ${i + 1}: odds must be above 1` };
    legs.push({ id, sport: str(lr.sport), game: str(lr.game), market: str(lr.market), selection: str(lr.selection), odds, tier, result, actual: str(lr.actual), note: str(lr.note, 300), parts, ...(someVoid && full != null ? { fullOdds: full } : {}) });
  }
  const legIds = new Set(legs.map((l) => l.id));

  const tickets: PPTicket[] = [];
  for (const [i, t] of (Array.isArray(r.tickets) ? r.tickets : []).entries()) {
    const tr = (t ?? {}) as Record<string, unknown>;
    const id = typeof tr.id === 'string' && ID.test(tr.id) ? tr.id : '';
    if (!id) return { ok: false, error: `Ticket ${i + 1} has no valid id` };
    if (tickets.some((x) => x.id === id)) return { ok: false, error: `Ticket ${i + 1}: the id appears twice` };
    const number = num(tr.number);
    if (number == null || !Number.isInteger(number) || number < 1) return { ok: false, error: `Ticket ${i + 1}: number must be 1 or more` };
    if (tickets.some((x) => x.number === number)) return { ok: false, error: `PP ${number} appears twice` };
    const ids = Array.isArray(tr.legIds) ? tr.legIds.filter((x): x is string => typeof x === 'string') : [];
    if (!ids.length) return { ok: false, error: `PP ${number} has no legs` };
    if (ids.some((x) => !legIds.has(x))) return { ok: false, error: `PP ${number} has a leg that is not in the pool` };
    if (new Set(ids).size !== ids.length) return { ok: false, error: `PP ${number} has the same leg twice` };
    const ov = tr.oddsOverride == null || tr.oddsOverride === '' ? null : num(tr.oddsOverride);
    if (tr.oddsOverride != null && tr.oddsOverride !== '' && (ov == null || ov <= 1)) return { ok: false, error: `PP ${number}: odds must be above 1` };
    const tstake = tr.stake == null || tr.stake === '' ? null : num(tr.stake);
    if (tr.stake != null && tr.stake !== '' && (tstake == null || tstake <= 0)) return { ok: false, error: `PP ${number}: stake must be above 0` };
    // BT-130: kept only for legs still on this PP
    const legOdds: Record<string, number> = {};
    for (const [k, v] of Object.entries(tr.legOdds && typeof tr.legOdds === 'object' ? tr.legOdds : {})) {
      if (!ids.includes(k)) continue;
      const o = num(v);
      if (o == null || o <= 1) return { ok: false, error: `PP ${number}: a leg's own odds must be above 1` };
      legOdds[k] = o;
    }
    const out = ids.filter((x) => Array.isArray(tr.out) && tr.out.includes(x));
    const was = (Array.isArray(tr.was) ? tr.was : [])
      .map((w) => ({ leg: str((w as Record<string, unknown> | null)?.leg, 100), text: str((w as Record<string, unknown> | null)?.text, 300) }))
      .filter((w) => w.text && ids.includes(w.leg))
      .slice(0, 50);
    tickets.push({
      id,
      number,
      legIds: ids,
      placed: tr.placed !== false,
      oddsOverride: ov,
      stake: tstake,
      ...(Object.keys(legOdds).length ? { legOdds } : {}),
      ...(out.length ? { out } : {}),
      ...(was.length ? { was } : {}),
      ...(tr.bonus === true ? { bonus: true } : {}),
    });
  }
  tickets.sort((a, b) => a.number - b.number);
  const board = readBoard(r.board, legIds);
  return { ok: true, value: { name, placedDate, book: str(r.book), stake, ...(size ? { size } : {}), ...(lowest != null ? { lowest } : {}), targetOdds, money, scheme, ...(ceiling != null ? { ceiling } : {}), ...(bonus != null ? { bonus } : {}), ...(bonusNote ? { bonusNote } : {}), ...(bonusFrom ? { bonusFrom } : {}), notes: str(r.notes, 2000), tiers, legs, tickets, ...(board ? { board } : {}) } };
}

/** A short random id for legs, tickets and tiers made in the browser. */
export const ppId = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 12)}`;

/** The lowest PP number not used yet. */
export const nextNumber = (tickets: PPTicket[]) => {
  const used = new Set(tickets.map((t) => t.number));
  let n = 1;
  while (used.has(n)) n++;
  return n;
};
