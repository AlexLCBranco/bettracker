// BT-34: the cash-out box reads either the money returned ("140", "140,50") or a percentage ("70%") of the bet's FULL
// PAYOUT (stake × odds). What is stored never changes: result `cash-out` and `cashout` = the amount returned. The
// percentage is derived for display only. (The percentage base, the full payout, is Claude's choice, not the owner's.)

import { formatMoney, parseNumber, potentialReturn, type MoneyScope } from './money';
import { formatUnits } from './units';
import { RESULT_LABEL, type Bet } from './types';

export type CashoutMode = 'amount' | 'percent';

export interface CashoutRead {
  /** The money returned, rounded to cents: what is saved. */
  amount: number;
  /** The amount as a share of the full payout, in percent (70 = 70%). */
  percent: number;
  /** Stake × odds. */
  fullPayout: number;
  /** Amount − stake. */
  profit: number;
  /** BT-38: the units typed ("1,45u"), when the amount was typed in units. */
  units?: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The amount returned as a percentage of the full payout; null when the bet has no payout to compare with. */
export function cashoutPercent(amount: number, stake: number, odds: number): number | null {
  const full = potentialReturn(stake, odds);
  return full > 0 ? (amount / full) * 100 : null;
}

/**
 * Reads the box. A trailing "%" always means a percentage, whatever the toggle says; otherwise the toggle (R$ / %)
 * decides. Comma or dot decimals, "R$ 140" accepted. Null for empty or unreadable text, or a negative value.
 */
export function readCashout(text: string, mode: CashoutMode, stake: number, odds: number, unitSize?: number | null): CashoutRead | null {
  const t = text.trim();
  if (!t) return null;
  // BT-38: "1,45u" is units of the bet's unit size (null without one)
  if (/u$/i.test(t)) {
    const u = parseNumber(t.slice(0, -1).trim());
    if (u == null || !unitSize) return null;
    const amount = round2(u * unitSize);
    const fullPayout = potentialReturn(stake, odds);
    return { amount, percent: fullPayout > 0 ? (amount / fullPayout) * 100 : 0, fullPayout, profit: round2(amount - stake), units: u };
  }
  const isPct = t.endsWith('%') || mode === 'percent';
  const n = parseNumber(t.replace(/%$/, '').trim());
  if (n == null) return null;
  const fullPayout = potentialReturn(stake, odds);
  const amount = isPct ? round2((fullPayout * n) / 100) : round2(n);
  const percent = isPct ? n : fullPayout > 0 ? (amount / fullPayout) * 100 : 0;
  return { amount, percent, fullPayout, profit: round2(amount - stake) };
}

/** "70%", "70.5%", "33.33%": at most 2 decimals, no trailing zeros. */
export function formatPct(p: number): string {
  return `${String(Math.round(p * 100) / 100)}%`;
}

/** The line under the box: "R$ 140,00 returned · 70% of full payout (R$ 200,00)"; the profit is shown next to it. */
export function cashoutLine(r: CashoutRead, money: MoneyScope): string {
  return `${r.units != null ? `${formatUnits(r.units)} = ` : ''}${formatMoney(r.amount, money)} returned · ${formatPct(r.percent)} of full payout (${formatMoney(r.fullPayout, money)})`;
}

/** BT-125: how far from the stake a cash-out may land and still read "even-ish": 20%, both ways. */
export const EVEN_ISH_SHARE = 0.2;

/**
 * BT-125 (was BT-121's exact stake): a cash-out that gave back the stake give or take EVEN_ISH_SHARE, both ends
 * included (80% to 120% of the stake). Compared in cents so 80% of the stake is never lost to float error.
 */
export function isEvenCashout(amount: number, stake: number): boolean {
  if (!(stake > 0)) return Math.round(amount * 100) === Math.round(stake * 100);
  const c = Math.round(amount * 100);
  const s = stake * 100;
  return c >= s * (1 - EVEN_ISH_SHARE) - 1e-6 && c <= s * (1 + EVEN_ISH_SHARE) + 1e-6;
}

/** The word for a cashed-out bet's result: "Even cash-out" for the stake to the cent (BT-161), "Even-ish cash-out" within 20% of it (BT-125), else "Cash-out". */
export function cashoutWord(amount: number, stake: number): string {
  if (Math.round(amount * 100) === Math.round(stake * 100)) return 'Even cash-out';
  return isEvenCashout(amount, stake) ? 'Even-ish cash-out' : 'Cash-out';
}

/** A bet's result as the app writes it: RESULT_LABEL, except an even or even-ish cash-out (BT-121, BT-125, BT-161), or one covered from a banked win (BT-344): "Even · covered 0,1u". */
export function betResultLabel(b: Pick<Bet, 'result' | 'stake' | 'cashout'> & Partial<Pick<Bet, 'covered' | 'unitSize' | 'money'>>): string {
  if (b.result === 'cash-out' && b.covered) {
    const back = round2((b.cashout ?? 0) + b.covered);
    return `${back === round2(b.stake) ? 'Even' : cashoutWord(back, b.stake)} · covered ${b.unitSize ? formatUnits(b.covered / b.unitSize) : formatMoney(b.covered, b.money)}`;
  }
  return b.result === 'cash-out' && b.cashout != null ? cashoutWord(b.cashout, b.stake) : RESULT_LABEL[b.result];
}

/** A cashed-out bet's result, both values: "Cash-out · R$ 140,00 (70%)" ("Even cash-out · …", "Even-ish cash-out · …": see cashoutWord). */
export function cashoutLabel(amount: number, stake: number, odds: number, money: MoneyScope, fmt?: (n: number) => string): string {
  const p = cashoutPercent(amount, stake, odds);
  return `${cashoutWord(amount, stake)} · ${fmt ? fmt(amount) : formatMoney(amount, money)}${p == null ? '' : ` (${formatPct(p)})`}`;
}
