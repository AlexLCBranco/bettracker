// BT-87: "Bank it if it wins", set when the bet is made. A bet under shot odds (1.80) that wins is banked by itself,
// exactly as the hand step of BT-29 does it (useRollover's bank: a new rollover id, banked), ready for its next leg.
// Applied on the server whenever a bet is saved, so every way of settling (buttons, keys, form, bulk) does it.
import { newRolloverId, SHOT_TARGET } from './rollover';
import type { Bet, BetInput } from './types';

/** Can this bet carry the tick: under shot odds, not bonus money, not a ladder rung, not a dutch split. */
export const autoBankable = (b: Pick<BetInput, 'odds' | 'money' | 'ladder' | 'dutchId'>) => b.odds < SHOT_TARGET && b.money !== 'bonus' && !b.ladder && !b.dutchId;

/**
 * The fields the save also changes. Settled as a win (from anything but won): banked under a new rollover id, unless
 * it is already in a rollover. A win taken back (undo, or changed to another result) while it is still banked alone
 * (no next leg added yet): back to a plain bet. Lost, void or cashed out: nothing, the tick just stops showing.
 * `chainSize`: how many bets share its stored rollover id (only asked for when a win is taken back).
 */
export function autoBankPatch(before: Pick<Bet, 'result'> | null, next: BetInput, chainSize = 0): Partial<BetInput> {
  if (!next.bankOnWin) return {};
  const wasWon = before?.result === 'won';
  if (next.result === 'won' && !wasWon && !next.rolloverId && !next.banked) return { rolloverId: newRolloverId(), banked: true };
  if (wasWon && next.result !== 'won' && next.banked && next.rolloverId && chainSize <= 1) return { rolloverId: null, banked: false };
  return {};
}
