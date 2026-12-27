// BT-137, BT-138: a ladder started from a win. The bet form is filled with what the win paid; every rung of the ladder keeps
// where it came from (`Bet.source`, src/lib/betSource.ts), so the link holds whichever rung is edited or deleted. The PP
// and its batch, or the dutch, are never written. A PP's win changes no total: the ladder is a ladder like any other. A
// dutch's is money its bets made already, so it is moved from the dutch to the ladder (src/lib/ladderMoney.ts).

import { isWinSource, winKey, type BetSource, type PPWinSource, type WinSource } from './betSource';
import { dutchName, rolloverName } from './dutchName';
import type { DutchNotes } from './dutchNotes';
import type { BetForm } from './form';
import { dutchExtra, dutchLadders, dutchWin } from './ladderMoney';
import { betsOfWin, betWin } from './ladderWins';
import { formatMoney, MONEY_SYMBOL, profitMoney } from './money';
import { ticketView, type PPBatch, type TicketResult, type TicketView } from './pp';
import { winLadders, type LadderSeed } from './ladderSeed';
import { bankableResult, chainOrder, chainPending, chainSummary, newRolloverId } from './rollover';
import { betLabel } from './dutch';
import { tidyText, type NameCasing } from './tidy';
import type { Bet, Money } from './types';

const round2 = (n: number) => Math.round(n * 100) / 100;

/** A ladder about to start from a win: the form's prefill and the link its rungs will keep. */
export interface LadderFrom {
  prefill: Pick<BetForm, 'stake' | 'money' | 'book'>;
  source: WinSource;
}

/** The amount as a ladder waiting for its first bet, with no goal yet. */
export const seedFrom = ({ prefill, source }: LadderFrom): LadderSeed => ({ id: newRolloverId(), amount: Number(prefill.stake), money: prefill.money!, book: prefill.book ?? '', source, goalRungs: null, goalAmount: null, createdAt: new Date().toISOString() });

/** What a PP's win paid, and can be put on a ladder; null when it is not won, or not placed (the bankroll leaves it out). */
export const ppPaid = (v: Pick<TicketView, 'result' | 'potential' | 'ticket'>): number | null => (v.result === 'won' && v.ticket.placed && v.potential > 0 ? v.potential : null);

/**
 * The bet form for a ladder from a PP: its payout (a bonus PP's winnings, as real money), the batch's book. `unit`: the
 * H$ unit size now, kept with a hypothetical ladder (its money is shown at today's unit, the PP's is not).
 */
export function ladderFromPP(v: TicketView, batch: Pick<PPBatch, 'id' | 'book' | 'money'>, unit: number | null = null): LadderFrom | null {
  const paid = ppPaid(v);
  if (paid == null) return null;
  const money = profitMoney(batch.money);
  return {
    prefill: { stake: String(paid), money, book: batch.book },
    source: { kind: 'pp-win', batch: batch.id, ticket: v.ticket.id, ...(money === 'hypothetical' && unit ? { unit } : {}) },
  };
}

/** BT-138: the bet form for a ladder from a double dutch win: only the extra side rides. Null when the dutch has none to start. */
export function ladderFromDutch(dutch: Bet[]): LadderFrom | null {
  // a part of a split dutch whose extra is on the ladder the whole dutch started: nothing left to start one with
  const win = dutch.some((b) => b.splitFrom && b.toLadder) ? null : dutchWin(dutch);
  return win && { prefill: { stake: String(win.amount), money: win.money, book: win.book }, source: { kind: 'dutch-win', dutch: dutch[0]!.dutchId! } };
}

/** The win a ladder came from, read from any of its rungs; null for any other chain. */
export function ladderSource(chain: Pick<Bet, 'source' | 'ladder'>[]): WinSource | null {
  for (const b of chain) if (b.ladder && isWinSource(b.source)) return b.source;
  return null;
}

/** The ladder with each win's money, by the win's key (the oldest one, should there ever be two). */
export const laddersByWin = winLadders;

/** The ladder started from each PP of a batch, by the PP's id (the oldest one, should there ever be two). */
export function laddersFrom(bets: Bet[], batchId: string): Map<string, string> {
  const start = winKey({ kind: 'pp-win', batch: batchId, ticket: '' });
  return new Map([...winLadders(bets)].flatMap(([k, id]) => (k.startsWith(start) ? [[k.slice(start.length), id] as const] : [])));
}

/** What a source points at now; null when its PP or batch is gone. */
export function ppOf(source: BetSource | null | undefined, batches: PPBatch[]): { batch: PPBatch; view: TicketView; name: string } | null {
  if (source?.kind !== 'pp-win') return null;
  const batch = batches.find((b) => b.id === source.batch);
  const ticket = batch?.tickets.find((t) => t.id === source.ticket);
  if (!batch || !ticket) return null;
  return { batch, view: ticketView(ticket, batch), name: `PP ${ticket.number}, ${batch.name}` };
}

const NOT_WON: Record<Exclude<TicketResult, 'won'>, string> = { pending: 'back to pending', lost: 'now lost', void: 'now void' };

/** Why a ladder's PP is no win any more; null while it is. */
export const ppWarning = (v: TicketView): string | null => (v.result !== 'won' ? `PP ${v.ticket.number} is ${NOT_WON[v.result]}` : !v.ticket.placed ? `PP ${v.ticket.number} is not ticked as placed` : null);

export interface LadderOrigin {
  batch: PPBatch;
  /** "PP 7, Batch 18/12" */
  name: string;
  /** The PP's win is gone (its result changed, or it is not ticked as placed): what the ladder's row warns of. */
  warning: string | null;
  /** The PP's profit plus the ladder's, in `money`; null while the ladder plays, or when it would not be true. */
  total: number | null;
  /** Whether the row shows that figure at all ("-" while the ladder plays). */
  counts: boolean;
  money: Money;
}

/** Where a ladder came from, as its row shows it; null for a ladder that came from nothing (or from a PP deleted since). */
export function ladderOrigin(chain: Bet[], batches: PPBatch[]): LadderOrigin | null {
  const source = ladderSource(chain) as PPWinSource | null;
  const pp = ppOf(source, batches);
  if (!pp) return null;
  const { batch, view, name } = pp;
  const money = profitMoney(batch.money);
  const s = chainSummary(chain);
  const warning = ppWarning(view);
  const counts = !warning && s.bets[0]!.money === money;
  // an H$ ladder is shown at today's unit size: the PP's side follows it, or the two would not add up
  const unit = s.bets[0]!.unitSize;
  const scale = money === 'hypothetical' && source!.unit && unit ? unit / source!.unit : 1;
  return { batch, name, warning, total: counts && !chainPending(s.outcome) ? round2(view.profit * scale + s.profit) : null, counts, money };
}

export interface DutchOrigin {
  dutch: string;
  /** The dutch's name (BT-84). */
  name: string;
  /** The extra win is gone (a split's result changed): the ladder's stake counts as his own money again. */
  warning: string | null;
}

/** BT-138: the dutch a ladder came from, as its row shows it; null when it came from none (or from one deleted since). */
export function dutchOrigin(chain: Pick<Bet, 'source' | 'ladder'>[], bets: Bet[], notes: DutchNotes, names?: NameCasing): DutchOrigin | null {
  const source = ladderSource(chain);
  const dutch = source?.kind === 'dutch-win' ? chainOrder(bets.filter((b) => b.dutchId === source.dutch)) : [];
  if (!dutch.length) return null;
  const warning = dutch.some((b) => b.result === 'pending') ? 'that dutch is back to pending' : !dutchExtra(dutch) ? 'that dutch has no second win any more' : null;
  return { dutch: dutch[0]!.dutchId!, name: dutchName(notes[dutch[0]!.dutchId!], dutch, names), warning };
}

/** The name of the bet, the rollover or the one-sided dutch win a source points at; null when it is gone. */
export function betWinName(source: BetSource | null | undefined, bets: Bet[], notes: DutchNotes, names?: NameCasing): string | null {
  if (source?.kind !== 'bet-win') return null;
  const of = chainOrder(betsOfWin(source, bets));
  if (!of.length) return null;
  if (source.of === 'bet') return tidyText(of[0]!.betText || betLabel(of[0]!), names) || 'a bet';
  return source.of === 'rollover' ? rolloverName(notes[source.id], of, notes, names) : dutchName(notes[source.id], of, names);
}

/** Where a ladder came from, when it was a won rollover or a dutch won on one side; null otherwise, or when it is deleted since. */
export function betWinOrigin(chain: Pick<Bet, 'source' | 'ladder'>[], bets: Bet[], notes: DutchNotes, names?: NameCasing): { key: string; name: string; bets: Bet[]; warning: string | null } | null {
  const source = ladderSource(chain);
  const name = betWinName(source, bets, notes, names);
  if (source?.kind !== 'bet-win' || name == null) return null;
  return { key: `${source.of}:${source.id}`, name, bets: betsOfWin(source, bets), warning: betWin(source, bets) ? null : `that ${source.of} is not a win any more` };
}

export interface NameInput {
  bets: Bet[];
  batches: PPBatch[];
  notes: DutchNotes;
  names?: NameCasing;
}

/** BT-180: where one piece of a ladder's money came from: "PP 7, Batch 18/12", a dutch's name, "a typed amount". */
export function winName(source: WinSource | null, o: NameInput): string {
  if (!source) return 'a typed amount';
  const dutch = source.kind === 'dutch-win' ? chainOrder(o.bets.filter((b) => b.dutchId === source.dutch)) : [];
  if (dutch.length) return dutchName(o.notes[dutch[0]!.dutchId!], dutch, o.names);
  return ppOf(source, o.batches)?.name ?? betWinName(source, o.bets, o.notes, o.names) ?? 'a win deleted since';
}

/** The dutch a win's money came from; none for any other source. */
const dutchOf = (s: WinSource, bets: Bet[]): Bet[] => {
  const id = s.kind === 'dutch-win' ? s.dutch : s.kind === 'bet-win' && s.of === 'dutch' ? s.id : null;
  return id ? chainOrder(bets.filter((b) => b.dutchId === id)) : [];
};
const splitText = (b: Bet, names?: NameCasing) => tidyText(b.betText || betLabel(b), names);

/**
 * BT-189: the side of a dutch whose payout is the ladder's money: "Jenkins 20 pts". Read from the dutch as it is: a double
 * win rides every winning side but the smallest (`dutchExtra`). Null when the source is no dutch, or its win is gone.
 */
export function winSide(source: WinSource, o: NameInput): string | null {
  const dutch = dutchOf(source, o.bets);
  const sides = source.kind === 'dutch-win' ? (dutchExtra(dutch)?.riding ?? []).map((r) => r.bet) : dutch.filter(bankableResult);
  return sides.map((b) => splitText(b, o.names)).filter(Boolean).join(' and ') || null;
}

/** Several waiting amounts, each named from its pieces; pieces from dutches that say the same are named by the side that won, when that tells them apart. */
export function winNamesApart(lists: { source: WinSource | null }[][], o: NameInput): string[] {
  // the name alone would not do: "20 pts or 6 ass" and "6 ass or 20 pts" are the same dutch logged twice
  const like = (s: WinSource) => {
    const dutch = dutchOf(s, o.bets);
    return !dutch.length || o.notes[dutch[0]!.dutchId!]?.name?.trim() ? winName(s, o) : dutch.map((b) => splitText(b, o.names).toLowerCase()).sort().join('\n');
  };
  const sides = new Map<string, Set<string | null>>();
  for (const { source: s } of lists.flat()) if (s) sides.set(like(s), (sides.get(like(s)) ?? new Set()).add(winSide(s, o)));
  return lists.map((parts) => winNames(parts, o, (s) => (sides.get(like(s))!.size > 1 && winSide(s, o)) || winName(s, o)));
}

/** The same for several pieces: "AD or Trae and PP 7, Batch 18/12"; the typed ones are said once. */
export function winNames(parts: { source: WinSource | null }[], o: NameInput, nameOf = (s: WinSource) => winName(s, o)): string {
  const typed = parts.filter((p) => !p.source).length;
  return [...parts.flatMap((p) => (p.source ? [nameOf(p.source)] : [])), ...(typed ? [typed > 1 ? `${typed} typed amounts` : 'a typed amount'] : [])].join(' and ');
}

export interface WinInfo {
  /** "PP 7, Batch 18/12", or the dutch's name. */
  name: string;
  what: 'PP' | 'dutch' | 'rollover' | 'bet';
  /** What can ride. */
  paid: number;
  money: Money;
  /** A dutch: what it keeps as its normal win. */
  kept?: number;
  /** The ladder already started from it. */
  ladder?: string;
}

/** What the bet form says of the win a ladder starts from; null when it is gone. */
export function winInfo(source: BetSource | null | undefined, o: { bets: Bet[]; batches: PPBatch[]; notes: DutchNotes; names?: NameCasing }): WinInfo | null {
  if (source?.kind === 'dutch-win') {
    const dutch = chainOrder(o.bets.filter((b) => b.dutchId === source.dutch));
    const win = dutchExtra(dutch);
    return win && { name: dutchName(o.notes[source.dutch], dutch, o.names), what: 'dutch', paid: win.amount, money: win.money, kept: win.kept, ladder: dutchLadders(o.bets).get(source.dutch) };
  }
  if (source?.kind === 'bet-win') {
    const win = betWin(source, o.bets);
    return win && { name: betWinName(source, o.bets, o.notes, o.names)!, what: source.of, paid: win.amount, money: win.money, ladder: laddersByWin(o.bets).get(winKey(source)) };
  }
  const pp = ppOf(source, o.batches);
  return pp && { name: pp.name, what: 'PP', paid: pp.view.potential, money: profitMoney(pp.batch.money), ladder: laddersFrom(o.bets, pp.batch.id).get(pp.view.ticket.id) };
}

/**
 * What the form says about the first stake against what the win paid; `own`: it has his own money in it. `dutchKeeps`:
 * the win is a dutch's, and this is its normal win, kept whatever rides.
 */
export function stakeNote(stake: number | null, money: Money, paid: number, paidIn: Money, dutchKeeps?: number): { text: string; own: boolean } | null {
  if (!stake || stake <= 0) return null;
  if (money !== paidIn) return { text: `The win paid in ${MONEY_SYMBOL[paidIn]}: a ladder in ${MONEY_SYMBOL[money]} is not that money.`, own: true };
  const extra = round2(stake - paid);
  if (extra > 0) return { text: `More than it paid: ${formatMoney(extra, money)} of this stake is your own money.`, own: true };
  if (dutchKeeps != null) return { text: `${formatMoney(stake, money)} rides, ${formatMoney(round2(dutchKeeps - extra), money)} kept from the dutch.`, own: false };
  return { text: extra < 0 ? `${formatMoney(stake, money)} rides, ${formatMoney(-extra, money)} kept.` : 'All of it rides.', own: false };
}
