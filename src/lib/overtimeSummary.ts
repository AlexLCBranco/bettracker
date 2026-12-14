// BT-104: the Analytics line on bets whose game went to overtime (apart from overtime.ts, which the betkit bundles).

import { profit } from './money';
import { overtimeOf, type OvertimeMark } from './overtime';
import type { Bet } from './types';

export interface OvertimeSummary {
  /** bets in overtime games (a dutch counts once) and how many overtime won, lost, or found already decided */
  bets: number;
  won: number;
  lost: number;
  decided: number;
  /** net profit of every bet given, and the same with the "OT won it" / "OT lost it" bets taken out */
  net: number;
  netWithoutOtWins: number;
  netWithoutOtLosses: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The Analytics line. A dutch is one bet in the counts (its splits' marks: lost, then won, then decided); money stays bet by bet. */
export function overtimeSummary(bets: Bet[]): OvertimeSummary {
  const groups = new Map<string, OvertimeMark[]>();
  let net = 0;
  let otWins = 0;
  let otLosses = 0;
  for (const b of bets) {
    const p = profit(b);
    net += p;
    const m = overtimeOf(b);
    if (!m) continue;
    if (m === 'won') otWins += p;
    if (m === 'lost') otLosses += p;
    const key = b.dutchId ?? b.id;
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  const out = { bets: groups.size, won: 0, lost: 0, decided: 0 };
  for (const marks of groups.values()) out[marks.includes('lost') ? 'lost' : marks.includes('won') ? 'won' : 'decided']++;
  return { ...out, net: round2(net), netWithoutOtWins: round2(net - otWins), netWithoutOtLosses: round2(net - otLosses) };
}
