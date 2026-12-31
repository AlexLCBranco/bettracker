// BT-87: "Bank it if it wins", set when the bet is made. A bet under shot odds (1.80) that wins is banked by itself,
// exactly as the hand step of BT-29 does it (useRollover's bank: a new rollover id, banked), ready for its next leg.
// Applied on the server whenever a bet is saved, so every way of settling (buttons, keys, form, bulk) does it.
import { bankableResult, newRolloverId, SHOT_TARGET } from './rollover';
import { dutchLevel } from './dutchLevel';
import { normalWin } from './ladderMoney';
import { paidByBonus } from './money';
import type { Bet, BetInput, Money } from './types';

/** Can this bet carry the tick: under shot odds, not bonus money, not a ladder rung, not a dutch split. */
export const autoBankable = (b: Pick<BetInput, 'odds' | 'money' | 'hypoBonus' | 'ladder' | 'dutchId'>) => b.odds < SHOT_TARGET && !paidByBonus(b) && !b.ladder && !b.dutchId;

/**
 * BT-174: does a new bet's tick start on. `pick`: what was ticked or unticked for this bet (null: nothing yet), over the
 * setting "Bank a win under 1.80 by itself" (Settings page). Whether the bet can carry it at all is `autoBankable` / `dutchBankable`.
 */
export const tickStarts = (pick: boolean | null | undefined, setting: boolean) => pick ?? setting;

/**
 * The fields the save also changes. Settled as a win (from anything but won), or cashed out for more than its stake (BT-344: a
 * win at what the cash-out paid): banked under a new rollover id, unless
 * it is already in a rollover. A win taken back (undo, or changed to another result) while it is still banked alone
 * (no next leg added yet): back to a plain bet. Lost, void or cashed out for less: nothing, the tick just stops showing.
 * `chainSize`: how many bets share its stored rollover id (only asked for when a win is taken back).
 */
export function autoBankPatch(before: (Pick<Bet, 'result'> & Partial<Pick<Bet, 'stake' | 'cashout'>>) | null, next: BetInput, chainSize = 0): Partial<BetInput> {
  // a dutch split is judged with its dutch (BT-116, dutchBankPlan)
  if (!next.bankOnWin || next.dutchId) return {};
  const wasWon = !!before && bankableResult({ stake: 0, cashout: null, ...before });
  if (bankableResult(next) && !wasWon && !next.rolloverId && !next.banked) return { rolloverId: newRolloverId(), banked: true };
  if (wasWon && !bankableResult(next) && next.banked && next.rolloverId && chainSize <= 1) return { rolloverId: null, banked: false };
  return {};
}

// BT-116: "Bank it if only one wins", BT-87 for a dutch whose combined odds are below solo level (BT-112's line, 1.80:
// `dutchLevel`). The tick is kept on every split; the dutch is judged as a whole.

/** Can a dutch carry the tick: below solo level, not bonus money, not a leg of a rollover or ladder. */
export const dutchBankable = (d: { combined: number; money: Money; hypoBonus?: boolean; rolloverId?: string | null }) =>
  Number.isFinite(d.combined) && dutchLevel(d.combined) !== 'solo' && !paidByBonus(d) && !d.rolloverId;

/** Can a split carry the tick on its own (validation: its siblings are not known there). */
export const dutchSplitBankable = (b: Pick<BetInput, 'money' | 'hypoBonus' | 'ladder' | 'dutchId'>) => !!b.dutchId && !paidByBonus(b) && !b.ladder;

/**
 * What a ticked dutch's splits change after one of its results changed. With every split won or lost and at least one won,
 * the dutch's normal win is banked, as the hand Bank does it: one entry, the split that won, or of two or more winners the
 * one that paid the least (BT-238, `normalWin`; the rest is the extra, which waits for his answer: src/lib/ladderReady.ts).
 * BT-344: none won, but one was cashed out for more than the whole dutch's stake and the others lost: that one is banked.
 * Anything else (none won, a void, another cash-out, still pending): a split banked by itself (no next leg yet) goes back to plain.
 * `chainSize`: how many bets share a rollover id.
 */
export function dutchBankPlan(splits: Bet[], chainSize: (rolloverId: string) => number): { id: string; patch: Pick<BetInput, 'rolloverId' | 'banked'> }[] {
  if (splits.length < 2 || !splits.some((s) => s.bankOnWin)) return [];
  const combined = 1 / splits.reduce((t, s) => t + 1 / s.odds, 0);
  // a dutch that is itself a rollover leg shares one rollover id on every split: never touched here
  const shared = splits.every((s) => s.rolloverId && s.rolloverId === splits[0]!.rolloverId);
  if (shared || !dutchBankable({ combined, money: splits[0]!.money }) || splits.some((s) => s.ladder)) return [];
  const settled = splits.every((s) => s.result === 'won' || s.result === 'lost');
  const cashed = splits.filter((s) => s.result === 'cash-out');
  const stake = splits.reduce((t, s) => t + s.stake, 0);
  const cashWin = cashed.length === 1 && splits.every((s) => s === cashed[0] || s.result === 'lost') && Math.round(((cashed[0]!.cashout ?? 0) - stake) * 100) > 0 ? cashed[0]! : null;
  const normal = settled ? normalWin(splits) : cashWin;
  const alone = splits.filter((s) => s.banked && s.rolloverId && chainSize(s.rolloverId) <= 1);
  // the normal win banked already: only a banked split that lost since goes back
  const back = !normal ? alone : normal.rolloverId ? alone.filter((s) => s.result === 'lost') : alone;
  // a win that went on to a next leg, or was closed there, is what this dutch banked: never a second one
  const used = splits.some((s) => s.rolloverId && !back.includes(s));
  return [
    ...back.map((s) => ({ id: s.id, patch: { rolloverId: null, banked: false } })),
    ...(normal && !used ? [{ id: normal.id, patch: { rolloverId: newRolloverId(), banked: true } }] : []),
  ];
}
