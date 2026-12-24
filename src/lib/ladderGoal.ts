// BT-188: a ladder's goal as typed: an amount, or units of the ladder's own money ("20u"). A new ladder's box starts with
// the default number of units (Settings, 20): a fixed amount, whatever the ladder starts with. A money with no unit size
// has no default. A goal is stored as an amount only.

import { formatUnits, moneyPreview, parseStakeText, previewText, unitsToMoney, type UnitSizes } from './units';
import { parseNumber, profitMoney } from './money';
import type { Money } from './types';

/** What a new ladder's goal box starts with: "20u"; empty with no default, or no unit size to read it with. */
export const goalStart = (units: number, money: Money, sizes: UnitSizes): string => (units > 0 && sizes[money] ? formatUnits(units) : '');

/** The same as an amount, for a ladder started with one click; null = no goal. */
export function goalDefault(units: number, money: Money, sizes: UnitSizes): number | null {
  const r = readGoal(goalStart(units, money, sizes), money, sizes);
  return r.ok ? r.amount : null;
}

export type GoalText = { ok: true; amount: number | null; units: number | null } | { ok: false; error: string };

/** The text of a goal box; empty is no goal. `money`: the ladder's, whose unit size counts (a bonus ladder's goal is in R$, its units are the bonus ones). */
export function readGoal(text: string, money: Money, sizes: UnitSizes): GoalText {
  if (!text.trim()) return { ok: true, amount: null, units: null };
  const s = parseStakeText(text);
  if (s?.units && (!s.money || s.money === money)) {
    const r = unitsToMoney(s.value, money, sizes);
    if (!r.ok) return r;
    if (r.amount > 0) return { ok: true, amount: r.amount, units: s.value };
  }
  const amount = s?.units ? null : s?.money && [money, profitMoney(money)].includes(s.money) ? s.value : parseNumber(text);
  return amount != null && amount > 0 ? { ok: true, amount, units: null } : { ok: false, error: 'The ladder goal must be an amount above 0, or units like "20u"' };
}

/** What the box says of it: "20u = H$ 20.000,00", or "H$ 20.000,00 = 20u" for an amount typed; null when there is nothing to say. */
export function goalHint(text: string, money: Money, sizes: UnitSizes, fmt: (n: number, m: Money) => string): string | null {
  const g = readGoal(text, money, sizes);
  if (!g.ok || g.amount == null) return null;
  if (g.units != null) return previewText(g.units, g.amount, profitMoney(money), fmt);
  return sizes[money] ? moneyPreview(g.amount, sizes[money], profitMoney(money), fmt) : null;
}
