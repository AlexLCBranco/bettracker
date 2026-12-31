// BT-335, BT-350: how he does on a spot lately, and when to say it out loud: losing, winning or level. Pure; drawn by src/components/MarketRecord.tsx (the rail) and
// src/components/SpotWarning.tsx (the bet and dutch windows). The picks and their record are src/lib/spotRecord.ts, as on Analytics.

import { formatOdds } from './money';
import { marketKey, pickRecord, RECENT_DAYS, recentPicks, rowName, type PickRecord, type SpotPick } from './spotRecord';
import { spotKey } from './spot';
import { formatPercent } from './stats';
import { tidyText, type NameCasing } from './tidy';

/** Picks won or lost in the last 30 days before a spot's record is said out loud. Chosen in Claude chat, not confirmed by the owner. */
export const WARN_FROM = 5;

/** Enough picks, and won less often than their average odds need to break even, by however little: BT-340's own line. A spot's note goes by `spotState`. */
export const isBadSpot = (r: PickRecord) => r.settled >= WARN_FROM && r.needs != null && r.winRate! < r.needs - 1e-9;

/** BT-350: this close to the rate the odds need (0.05 = 5 points) is level. Chosen in Claude chat, not confirmed by the owner. */
export const LEVEL = 0.05;

export type SpotState = 'bad' | 'good' | 'level';

/** Null: nothing is said out loud: too few picks, or none with odds. */
export function spotState(r: PickRecord): SpotState | null {
  if (r.settled < WARN_FROM || r.needs == null) return null;
  const over = r.winRate! - r.needs;
  return Math.abs(over) <= LEVEL + 1e-9 ? 'level' : over < 0 ? 'bad' : 'good';
}

/** "Good" and "level" are Claude chat's words, not confirmed by the owner. */
export const SPOT_SAYS: Record<SpotState, string> = { bad: 'You fall for it every time. STOP.', good: 'This spot pays.', level: 'Coin flip.' };
export const recordText = (r: PickRecord) => `${r.won}–${r.lost}`;
/** What the state is judged by, in small under it. */
export const spotBasis = (r: PickRecord) => `Last ${RECENT_DAYS} days at average odds ${formatOdds(r.odds!, 2)}: you win ${formatPercent(r.winRate)}, they need ${formatPercent(r.needs)}.`;

export interface SpotNow {
  key: string;
  /** The spot, or "Moneyline · the spot" when it is about that pair. */
  label: string;
  /** Won or lost in the last 30 days, newest first. */
  picks: SpotPick[];
  record: PickRecord;
  state: SpotState | null;
}

/** One line per spot of these picks: about the spot and market together when that pair alone is bad, else about the spot. */
export function spotsNow(all: SpotPick[], asked: { spot?: string; market?: string }[], today: string, names: NameCasing = new Map()): SpotNow[] {
  const out = new Map<string, SpotNow>();
  for (const { spot = '', market = '' } of asked) {
    const key = spotKey(spot);
    if (!key) continue;
    const mine = recentPicks(all.filter((p) => spotKey(p.spot) === key), today);
    const pair = marketKey(market) ? mine.filter((p) => marketKey(p.market) === marketKey(market)) : [];
    const onPair = spotState(pickRecord(pair)) === 'bad';
    const picks = onPair ? pair : mine;
    const record = pickRecord(picks);
    const k = onPair ? `spot|${key}|${marketKey(market)}` : `spot|${key}`;
    if (!out.has(k)) out.set(k, { key: k, label: rowName({ spot: spot.trim(), market: onPair ? tidyText(market.trim(), names) : null }), picks, record, state: spotState(record) });
  }
  return [...out.values()];
}
