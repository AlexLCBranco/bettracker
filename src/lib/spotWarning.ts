// BT-335: how he does on a spot lately, and when to say it out loud. Pure; drawn by src/components/MarketRecord.tsx (the rail) and
// src/components/SpotWarning.tsx (the bet and dutch windows). The picks and their record are src/lib/spotRecord.ts, as on Analytics.

import { formatOdds } from './money';
import { marketKey, pickRecord, recentPicks, rowName, type PickRecord, type SpotPick } from './spotRecord';
import { spotKey } from './spot';
import { tidyText, type NameCasing } from './tidy';

/** Picks won or lost in the last 30 days before a spot can be called bad. Chosen in Claude chat, not confirmed by the owner. */
export const WARN_FROM = 5;

/** Enough picks, and won less often than their average odds need to break even. */
export const isBadSpot = (r: PickRecord) => r.settled >= WARN_FROM && r.needs != null && r.winRate! < r.needs - 1e-9;

export const warningText = (r: PickRecord) => `You are ${r.won}–${r.lost} on this in the last 30 days at average odds ${formatOdds(r.odds!, 2)}. You fall for it every time. STOP.`;

export interface SpotNow {
  key: string;
  /** The spot, or "Moneyline · the spot" when it is about that pair. */
  label: string;
  /** Won or lost in the last 30 days, newest first. */
  picks: SpotPick[];
  record: PickRecord;
  bad: boolean;
}

/** One line per spot of these picks: about the spot and market together when that pair alone is bad, else about the spot. */
export function spotsNow(all: SpotPick[], asked: { spot?: string; market?: string }[], today: string, names: NameCasing = new Map()): SpotNow[] {
  const out = new Map<string, SpotNow>();
  for (const { spot = '', market = '' } of asked) {
    const key = spotKey(spot);
    if (!key) continue;
    const mine = recentPicks(all.filter((p) => spotKey(p.spot) === key), today);
    const pair = marketKey(market) ? mine.filter((p) => marketKey(p.market) === marketKey(market)) : [];
    const onPair = isBadSpot(pickRecord(pair));
    const picks = onPair ? pair : mine;
    const record = pickRecord(picks);
    const k = onPair ? `spot|${key}|${marketKey(market)}` : `spot|${key}`;
    if (!out.has(k)) out.set(k, { key: k, label: rowName({ spot: spot.trim(), market: onPair ? tidyText(market.trim(), names) : null }), picks, record, bad: isBadSpot(record) });
  }
  return [...out.values()];
}
