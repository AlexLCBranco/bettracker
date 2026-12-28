// BT-77: the top bar's odds converter: what the small "Odds" box says about what is typed in it. Any format the
// Betting Tool reads (the same parser, src/lib/money.ts); several odds separated by ";" are shown one by one with
// their product. It only reads: nothing here touches a bet.

import { formatOdds, oddsFromText, parseOdds } from './money';
import { tierOf } from './rollover';

/** Decimal odds as American: 1.48 → "-208", 2.5 → "+150", 2 → "+100". */
export function toAmerican(decimal: number): string {
  if (!(decimal > 1)) return '';
  return decimal >= 2 ? `+${Math.round((decimal - 1) * 100)}` : `-${Math.round(100 / (decimal - 1))}`;
}

/** BT-293: odds as shown, both ways: "1.76" → "1.76 · -132"; null when there is no American form (1.00 or less, no odds). */
export function bothOdds(shown: string): string | null {
  const american = toAmerican(Number(shown));
  return american ? `${shown} · ${american}` : null;
}

export interface OddsReadout {
  text: string;
  /** false: something typed could not be read. */
  ok: boolean;
}

const withTier = (odds: number) => {
  const tier = tierOf(odds);
  return `${formatOdds(odds, 2)}${tier ? ` ${tier}` : ''}`;
};

/**
 * The readout for the box's text; null while it is empty.
 * "-210" → "1.48 Semi" · "1,48" → "1.48 Semi · -208" (typed decimal: its American form too) ·
 * "-210; 1,25" → "1.48 × 1.25 = 1.85 Shot".
 */
export function oddsReadout(typed: string): OddsReadout | null {
  const parts = typed.split(';').map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return null;
  const odds: number[] = [];
  for (const p of parts) {
    const o = oddsFromText(p);
    if (o == null) return { text: `Cannot read "${p}"`, ok: false };
    odds.push(o);
  }
  if (odds.length === 1) {
    const plain = parseOdds(parts[0]!, 'auto')?.plain;
    return { text: `${withTier(odds[0]!)}${plain ? ` · ${toAmerican(odds[0]!)}` : ''}`, ok: true };
  }
  const product = Math.round(odds.reduce((a, b) => a * b, 1) * 100) / 100;
  return { text: `${odds.map((o) => formatOdds(o, 2)).join(' × ')} = ${withTier(product)}`, ok: true };
}

/**
 * BT-79: the odds "Place this bet" puts in the New bet form: the decimal number the readout shows ("-210" → "1.48";
 * several with ";" → their product, the number after "="). null while the box is empty or cannot be read.
 */
export function placeOdds(typed: string): string | null {
  const parts = typed.split(';').map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return null;
  const odds = parts.map((p) => oddsFromText(p));
  if (odds.some((o) => o == null)) return null;
  return formatOdds((odds as number[]).reduce((a, b) => a * b, 1), 2);
}
