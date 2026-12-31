// A dutch made on the fly: bets already logged one by one (live, as the game swung) joined into one dutch afterwards,
// or more bets added to a dutch ticked with them. Only `dutchId` changes: stakes, odds, results and money stay as
// they were, so money figures never move; the counts then take the dutch as ONE bet (src/lib/dutch.ts).
import { rowBets, type BetRow } from './dutch';
import type { Bet } from './types';

export type DutchJoin =
  | { ok: true; dutchId: string | null; join: Bet[]; size: number }
  | { ok: false; error: string };

/** What "Make dutch" does with the ticked rows: `dutchId` null = a new dutch; `join` = the bets that get the id. */
export function dutchJoinPlan(rows: BetRow[]): DutchJoin {
  const dutches = rows.filter((r) => r.kind === 'dutch');
  if (dutches.length > 1) return { ok: false, error: 'Two dutches are ticked: tick one dutch and the bets to add to it' };
  if (rows.some((r) => r.kind === 'rollover')) return { ok: false, error: 'Rollovers and ladders cannot be part of a dutch' };
  const join = rows.flatMap((r) => (r.kind === 'bet' ? [r.bet] : []));
  if (!join.length) return { ok: false, error: 'Tick the bets to put in the dutch' };
  if (join.some((b) => b.rolloverId || b.ladder)) return { ok: false, error: 'Rollovers and ladders cannot be part of a dutch' };
  const all = rows.flatMap(rowBets);
  if (all.length < 2) return { ok: false, error: 'A dutch needs at least two bets' };
  if (new Set(all.map((b) => `${b.money}${b.hypoBonus ? ' bonus' : ''}`)).size > 1) return { ok: false, error: 'A dutch is in one money: these bets are in different ones' };
  const d = dutches[0];
  return { ok: true, dutchId: d?.kind === 'dutch' ? d.dutchId : null, join, size: all.length };
}
