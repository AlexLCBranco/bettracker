// BT-96: how often a line bet missed by 1, or won with exactly the number it needed. Read from what the app already
// stores: the line in the selection ("Wemby 30 pts" = 30+, "over 24.5", "under 9.5") and the leg's final number
// (`actual`). Counted per leg: a combination's legs one by one, a dutch's splits one by one, with a leg every split of
// a dutch shares counted once.

import { bareLine, knownLegResults, legKey } from './actuals';
import type { Bet, Leg } from './types';

export type LineSide = 'over' | 'under';

export interface Line {
  side: LineSide;
  /** Over: the least final number that wins. Under: the most that wins. */
  needed: number;
}

const NUM = /-?\d+(?:[.,]\d+)?/;
const num = (s: string) => Number(s.replace(',', '.'));

/**
 * The line a selection sets, as the whole number it needs: "30+" / "Wemby 30 pts" → over, 30; "over 24.5" → over, 25;
 * "over 24" → over, 25 (24 is a push); "under 24.5" → under, 24; "under 24" → under, 23. Null when it is no line.
 */
export function lineOf(selection: string): Line | null {
  const plus = selection.match(/(\d+(?:[.,]\d+)?)\s*\+/);
  if (plus) return { side: 'over', needed: Math.ceil(num(plus[1]!)) };
  const over = selection.match(/\b(?:over|o)\s*(\d+(?:[.,]\d+)?)/i);
  if (over) return { side: 'over', needed: Math.floor(num(over[1]!)) + 1 };
  const under = selection.match(/\b(?:under|u)\s*(\d+(?:[.,]\d+)?)/i);
  if (under) return { side: 'under', needed: Math.ceil(num(under[1]!)) - 1 };
  // a bare line ("Morant 25 pts") is a "+" line: the same rule inferLegResult uses
  const bare = bareLine(selection);
  return bare == null ? null : { side: 'over', needed: Math.ceil(bare) };
}

/** The final number typed for a leg; null when none (or a score like "111-112"). */
export function finalNumber(actual: string): number | null {
  if (/\d\s*[-x:]\s*\d/i.test(actual)) return null;
  const m = actual.match(NUM);
  return m ? num(m[0]) : null;
}

export type Margin = 'missed-by-1' | 'exactly' | null;

/** Missed by 1: lost with the final number 1 short of the line. Exactly: won with the final number it needed. */
export function lineMargin(line: Line, got: number): Margin {
  if (line.side === 'over') return got === line.needed ? 'exactly' : got === line.needed - 1 ? 'missed-by-1' : null;
  return got === line.needed ? 'exactly' : got === line.needed + 1 ? 'missed-by-1' : null;
}

export interface LineLeg {
  bet: Bet;
  leg: Leg;
}

export interface LineReport {
  /** Settled line legs: the "M" of "counted on N of M". */
  total: number;
  /** Those with a final number typed: the "N". */
  counted: number;
  missedBy1: LineLeg[];
  exactly: LineLeg[];
  /** Settled line legs with no final number, to fill in. */
  missing: LineLeg[];
}

const SETTLED = new Set(['won', 'lost', 'half-won', 'half-lost', 'cash-out']);

export function lineReport(bets: Bet[]): LineReport {
  const r: LineReport = { total: 0, counted: 0, missedBy1: [], exactly: [], missing: [] };
  const seen = new Set<string>();
  const byDutch = new Map<string, Bet[]>();
  for (const b of bets) if (b.dutchId) byDutch.set(b.dutchId, [...(byDutch.get(b.dutchId) ?? []), b]);
  for (const bet of bets) {
    if (!SETTLED.has(bet.result)) continue;
    const known = knownLegResults(bet, bet.dutchId ? byDutch.get(bet.dutchId) : []);
    bet.legs.forEach((leg, i) => {
      if (known[i] === 'void') return;
      const line = lineOf(leg.selection);
      if (!line) return;
      if (bet.dutchId) {
        const k = `${bet.dutchId}|${legKey(leg)}`;
        if (seen.has(k)) return;
        seen.add(k);
      }
      r.total++;
      const got = finalNumber(leg.actual ?? '');
      if (got == null) return void r.missing.push({ bet, leg });
      r.counted++;
      const m = lineMargin(line, got);
      if (m === 'missed-by-1') r.missedBy1.push({ bet, leg });
      else if (m === 'exactly') r.exactly.push({ bet, leg });
    });
  }
  return r;
}
