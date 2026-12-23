// BT-146: skipped bets in the bet form (apart from src/lib/skippedBets.ts, which the server reads).

import { formFromBet, formToBet, newForm, type BetForm } from './form';
import { pickForm } from './planForm';
import { asBet, checkSkipped, SKIP_RESULTS, type SkippedBet, type SkipResult } from './skippedBets';
import type { Money, PickAngle, PlannedPick } from './types';
import type { UnitSizes } from './units';

type Keep = Pick<SkippedBet, 'id' | 'ladder' | 'after' | 'createdAt'>;
export const newSkip = (ladder: string | null = null, after: string | null = null): Keep => ({ id: crypto.randomUUID(), ladder, after, createdAt: new Date().toISOString() });

/** The form as a skipped bet; its stake and odds can be empty. */
export function formToSkip(f: BetForm, why: string, sizes: UnitSizes, keep: Keep = newSkip()): ReturnType<typeof checkSkipped> {
  if (!why.trim()) return { ok: false, error: 'Say why you skipped it' };
  if (!SKIP_RESULTS.includes(f.result as SkipResult)) return { ok: false, error: 'A skipped bet is pending, won, lost or void' };
  const noStake = !f.stake.trim();
  const noOdds = !f.odds.trim();
  const v = formToBet({ ...f, result: 'pending', ...(noStake ? { stake: '1' } : {}), ...(noOdds ? { odds: '2' } : {}) }, undefined, sizes);
  if (!v.ok) return v;
  const { value } = v;
  return checkSkipped({ ...keep, why, result: f.result, bet: { ...value, unitSize: sizes[value.money] ?? null, stake: noStake ? null : value.stake, odds: noOdds ? null : value.odds } });
}

/** A skipped bet in the form, to change it. */
export function formFromSkip(s: SkippedBet): BetForm {
  return { ...formFromBet(asBet(s)), result: s.result, stake: s.bet.stake == null ? '' : String(s.bet.stake), ...(s.bet.odds == null ? { odds: '' } : {}) };
}

export interface SkipFrom {
  /** The ladder it is skipped on, and its last rung then. */
  ladder?: { id: string; after: string };
  book: string;
  sport: string;
  money: Money;
  noBrainer?: boolean;
}

/** A pick (typed on a ladder, or a planned one) as a skipped bet: no stake. */
export function skipPick(p: PlannedPick & PickAngle, why: string, from: SkipFrom, sizes: UnitSizes): ReturnType<typeof checkSkipped> {
  const form = { ...newForm({ book: from.book, sport: from.sport, situation: 'pregame', type: 'solo', money: from.money }), ...pickForm([p], from.sport), noBrainer: !!from.noBrainer };
  return formToSkip(form, why, sizes, newSkip(from.ladder?.id ?? null, from.ladder?.after ?? null));
}
