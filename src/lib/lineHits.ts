// BT-96: how often a line bet missed by 1, or won with exactly the number it needed. Read from what the app already
// stores: the line in the selection ("Wemby 30 pts" = 30+, "over 24.5", "under 9.5") and the leg's final number
// (`actual`). Counted per leg: a combination's legs one by one, a dutch's splits one by one, with a leg every split of
// a dutch shares counted once.
// BT-220: and how far from the line the overs ended, round numbers apart from the others.

import { isLost, knownLegResults, legKey } from './actuals';
import { countsOf } from './had';
import { isRoundNumber, lineOf, type Line } from './line';
import type { Bet, Leg } from './types';

export { finalNumber, lineOf } from './line';
export type { Line, LineForm, LineSide } from './line';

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

/** BT-220: where an over ended, against the number it needed. Further: 3 or more away, either way. */
export const DISTANCES = ['short2', 'short1', 'exact', 'over1', 'over2', 'further'] as const;
export type Distance = (typeof DISTANCES)[number];

export function distanceOf(needed: number, got: number): Distance {
  return ({ '-2': 'short2', '-1': 'short1', '0': 'exact', '1': 'over1', '2': 'over2' } as const)[String(got - needed)] ?? 'further';
}

export const DISTANCE_ROWS = ['round', 'other', 'all'] as const;
/** Overs that needed a round number, the other overs, and both. */
export type DistanceRow = (typeof DISTANCE_ROWS)[number];

export interface LineReport {
  /** Settled line legs: the "M" of "counted on N of M". */
  total: number;
  /** Those with a final number typed: the "N". */
  counted: number;
  missedBy1: LineLeg[];
  exactly: LineLeg[];
  /** Settled line legs with no final number, to fill in. */
  missing: LineLeg[];
  /** BT-220: the counted overs by where they ended (an under's "short" runs the other way: never here). */
  distances: Record<DistanceRow, Record<Distance, LineLeg[]>>;
  /** Lost half-point overs that ended on a round number, 1 short ("over 20.5", had 20): a round line would have won. */
  hook: LineLeg[];
}

const noDistances = (): Record<Distance, LineLeg[]> => ({ short2: [], short1: [], exact: [], over1: [], over2: [], further: [] });

const SETTLED = new Set(['won', 'lost', 'half-won', 'half-lost', 'cash-out']);

export function lineReport(bets: Bet[]): LineReport {
  const r: LineReport = { total: 0, counted: 0, missedBy1: [], exactly: [], missing: [], distances: { round: noDistances(), other: noDistances(), all: noDistances() }, hook: [] };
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
      // BT-207: on part of a game the line is the part's, so the number is too
      const got = countsOf({ ...leg, result: known[i] })?.part ?? null;
      if (got == null) return void r.missing.push({ bet, leg });
      r.counted++;
      const m = lineMargin(line, got);
      if (m === 'missed-by-1') r.missedBy1.push({ bet, leg });
      else if (m === 'exactly') r.exactly.push({ bet, leg });
      if (line.side !== 'over') return;
      const at = distanceOf(line.needed, got);
      r.distances[isRoundNumber(line.needed) ? 'round' : 'other'][at].push({ bet, leg });
      r.distances.all[at].push({ bet, leg });
      // a solo leg's result is the bet's
      const lost = isLost(bet.type === 'combination' ? known[i]! : bet.result);
      if (lost && line.form === 'half' && at === 'short1' && isRoundNumber(got)) r.hook.push({ bet, leg });
    });
  }
  return r;
}
