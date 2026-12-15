// BT-112: a dutch's level, from its combined odds (1 / Σ(1/odds)), with the shot system's bands (BT-61, `TIERS` in
// rollover.ts): 1.10–1.32 Mini, 1.33–1.50 Semi, 1.51–1.79 Pepsi, 1.80+ Solo, under 1.10 "Under mini".

import { tierOf, type TierName } from './rollover';

export const DUTCH_LEVELS = ['under', 'mini', 'semi', 'pepsi', 'solo'] as const;
export type DutchLevel = (typeof DUTCH_LEVELS)[number];

/**
 * The names, the one place to rename them. Provisional (owner, 2026-12-15: "im not sure about the names yet");
 * "Solo level" = the 1.80+ band, as read in chat, not yet confirmed by the owner.
 */
export const DUTCH_LEVEL_LABEL: Record<DutchLevel, string> = {
  under: 'Under mini',
  mini: 'Mini level',
  semi: 'Semi level',
  pepsi: 'Pepsi level',
  solo: 'Solo level',
};

const FROM_TIER: Record<TierName, DutchLevel> = { Mini: 'mini', Semi: 'semi', Pepsi: 'pepsi', Shot: 'solo' };

/** The level of a dutch at these combined odds (judged at 2 decimals, as the tiers are). */
export function dutchLevel(combinedOdds: number): DutchLevel {
  const t = tierOf(combinedOdds);
  return t ? FROM_TIER[t] : 'under';
}

export const isDutchLevel = (v: unknown): v is DutchLevel => (DUTCH_LEVELS as readonly unknown[]).includes(v);
