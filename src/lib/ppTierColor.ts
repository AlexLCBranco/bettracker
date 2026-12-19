// BT-127: the border colour that says which tier a PP's leg is. Never green, red or amber: those mean a result or a
// warning. A leg's result is its fill and text, its tier is its border, so both read at once.

import { legUse, type PPBatch, type PPTier } from './pp';
import { roles } from './ppBuilder';

const EVERY = 'border-zinc-100';
const SHOT = 'border-fuchsia-500';
const MAJORS = ['border-blue-500', 'border-cyan-300', 'border-violet-400', 'border-slate-400'];
/** More Major levels than colours: the same colours again, dashed and then dotted. */
const STYLES = ['', ' border-dashed', ' border-dotted'];
/** A leg whose tier is gone from the batch. */
const NO_TIER = 'border-zinc-700';

/** The border classes of one tier, by its place in the batch's order (its name can be changed). */
export function tierBorder(tiers: PPTier[], id: string): string {
  const r = roles(tiers).get(id);
  if (!r) return NO_TIER;
  if (r.role === 'every') return EVERY;
  if (r.role === 'fixed') return SHOT;
  return MAJORS[r.level % MAJORS.length]! + STYLES[Math.floor(r.level / MAJORS.length) % STYLES.length]!;
}

/** The key above the PPs: the batch's tiers with a leg on any PP, in the batch's order. */
export function tierKey(batch: Pick<PPBatch, 'tiers' | 'legs' | 'tickets'>): { tier: PPTier; border: string }[] {
  const use = legUse(batch);
  const used = new Set(batch.legs.filter((l) => use.get(l.id)!.on > 0).map((l) => l.tier));
  return batch.tiers.filter((t) => used.has(t.id)).map((tier) => ({ tier, border: tierBorder(batch.tiers, tier.id) }));
}
