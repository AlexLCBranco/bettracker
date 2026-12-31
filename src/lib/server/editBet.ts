import 'server-only';

import { autoBankPatch, dutchBankPlan } from '../autoBank';
import { keepFacts } from '../facts';
import { bankableResult } from '../rollover';
import type { Bet } from '../types';
import { validateBet } from '../validate';
import { chainSize, dutchSplits, updateBet } from './db';

/**
 * The one way a saved bet is edited (PATCH /api/bets/<id>, and a note saved from the whiteboard, BT-159): the given
 * fields are merged into the bet, then the whole bet is validated again. `also` lists other bets the save changed
 * (BT-116: a split of the same dutch banked or unbanked).
 */
export async function editBet(existing: Bet, patch: Record<string, unknown>): Promise<{ ok: true; bet: Bet; also: Bet[] } | { ok: false; error: string }> {
  // BT-256: what is known of a leg stays with it, however the edit rebuilt it
  const sent = { ...existing, ...patch } as Bet;
  const v = validateBet({ ...sent, legs: Array.isArray(sent.legs) ? keepFacts(existing, sent, sent.legs) : sent.legs });
  if (!v.ok) return v;
  // BT-87: a bet set to bank on a win is banked when it wins, or is cashed out above its stake (BT-344), and unbanked when that win is taken back
  const bank = autoBankPatch(existing, v.value, existing.rolloverId && bankableResult(existing) ? await chainSize(existing.rolloverId) : 0);
  let saved = await updateBet(existing, { ...v.value, ...bank });
  const also: Bet[] = [];
  // BT-116: a ticked dutch below solo level banks itself when exactly one of its splits won
  if (saved.dutchId && (saved.result !== existing.result || saved.cashout !== existing.cashout)) {
    const splits = await dutchSplits(saved.dutchId);
    const ids = [...new Set(splits.map((b) => b.rolloverId).filter((x): x is string => !!x))];
    const sizes = new Map(await Promise.all(ids.map(async (r) => [r, await chainSize(r)] as const)));
    for (const c of dutchBankPlan(splits, (r) => sizes.get(r) ?? 0)) {
      const b = splits.find((x) => x.id === c.id)!;
      const changed = await updateBet(b, { ...b, ...c.patch });
      if (changed.id === saved.id) saved = changed;
      else also.push(changed);
    }
  }
  return { ok: true, bet: saved, also };
}
