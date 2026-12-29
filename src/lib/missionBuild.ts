// BT-306: what a mission keeps of its system builder (`Mission.build`, one JSON column): the picks being typed, and every
// system logged, for good. What the systems make of them is src/lib/missionSystem.ts.

import { leagueMark } from './league';
import type { Situation } from './types';

export const SYSTEMS = ['anchor', 'pairs', 'triples', 'all-in'] as const;
export type System = (typeof SYSTEMS)[number];
export const SYSTEM_LABEL: Record<System, string> = { anchor: 'Anchor', pairs: 'Round robin pairs', triples: 'Round robin triples', 'all-in': 'All in' };
export const isSystem = (v: unknown): v is System => SYSTEMS.includes(v as System);

/** His confidence, always chosen by him: '' = not chosen yet, never guessed. */
export const PICK_TIERS = ['major-major', 'major'] as const;
export type PickTier = (typeof PICK_TIERS)[number];
export const TIER_LABEL: Record<PickTier, string> = { 'major-major': 'Major-major', major: 'Major' };

/** A pick as typed. */
export interface MissionPick {
  id: string;
  tier: PickTier | '';
  sport: string;
  /** Missing = not typed (filled in when sure, src/lib/league.ts), '' = emptied by hand. */
  league?: string;
  game: string;
  market: string;
  selection: string;
  odds: string;
}

export interface BuildDraft {
  picks: MissionPick[];
  system: System | null;
  /** Every bet the same stake; off: every bet pays the same. */
  sameStake: boolean;
  /** As typed; '' = what the mission still lacks. */
  amount: string;
  situation: Situation;
  /** The book's prices typed over the estimates, by `comboKey`. */
  prices: Record<string, string>;
}

export interface LoggedSystem {
  system: System;
  sameStake: boolean;
  picks: MissionPick[];
  /** ISO. */
  at: string;
}

export interface MissionBuild {
  draft: BuildDraft | null;
  logged: LoggedSystem[];
}

/** One combination, whatever the order of its picks: the same one in two systems has one price. */
export const comboKey = (picks: Pick<MissionPick, 'id'>[]): string => picks.map((p) => p.id).sort().join('+');

export const MAX_PICKS = 30;
const ID = /^[A-Za-z0-9_-]{1,100}$/;
const KEY = /^[A-Za-z0-9_+-]{1,4000}$/;
const text = (v: unknown) => (typeof v === 'string' ? v.slice(0, 200) : '');
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

const readPicks = (raw: unknown): MissionPick[] =>
  (Array.isArray(raw) ? raw : []).slice(0, MAX_PICKS).flatMap((x): MissionPick[] => {
    const r = obj(x);
    if (!r || typeof r.id !== 'string' || !ID.test(r.id)) return [];
    const league = r.league === '' ? { league: '' } : leagueMark(r.league);
    return [{ id: r.id, tier: PICK_TIERS.find((t) => t === r.tier) ?? '', sport: text(r.sport), ...league, game: text(r.game), market: text(r.market), selection: text(r.selection), odds: text(r.odds) }];
  });

/** As stored or sent; anything unreadable is left out, never an error. Null = nothing built. */
export function readBuild(raw: unknown): MissionBuild | null {
  let r = obj(raw);
  if (typeof raw === 'string') {
    try {
      r = obj(JSON.parse(raw));
    } catch {
      return null;
    }
  }
  if (!r) return null;
  const d = obj(r.draft);
  const draft: BuildDraft | null = d && {
    picks: readPicks(d.picks),
    system: isSystem(d.system) ? d.system : null,
    sameStake: d.sameStake === true,
    amount: text(d.amount),
    situation: d.situation === 'live' ? 'live' : 'pregame',
    prices: Object.fromEntries(Object.entries(obj(d.prices) ?? {}).filter((e): e is [string, string] => KEY.test(e[0]) && typeof e[1] === 'string').slice(0, 500).map(([k, v]) => [k, text(v)])),
  };
  const logged = (Array.isArray(r.logged) ? r.logged : []).slice(0, 50).flatMap((x): LoggedSystem[] => {
    const l = obj(x);
    return l && isSystem(l.system) && typeof l.at === 'string' ? [{ system: l.system, sameStake: l.sameStake === true, picks: readPicks(l.picks), at: l.at.slice(0, 40) }] : [];
  });
  return draft || logged.length ? { draft, logged } : null;
}

export const buildJSON = (b: MissionBuild | null): string | null => (b ? JSON.stringify(b) : null);
