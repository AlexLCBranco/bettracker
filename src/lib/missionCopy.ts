// BT-352: bets of the log put on a hypothetical mission from its card, each as a copy with the stake it has there. The bet
// copied from is never written. A copy keeps when the original was saved, so a mission with hours (BT-310) reads it as that
// one, and it is saved as a deleted bet is put back (`restore`): nothing is asked, banked or marked again.

import { unmarked } from './ladderMoney';
import { missReasons, type Mission } from './missions';
import { situationOf } from './situation';
import type { Bet } from './types';

const cents = (n: number) => Math.round(n * 100);

/** A total over several parts, in their proportions, to the cent: the last one takes what the rounding leaves. */
export function shareOut(total: number, parts: number[]): number[] {
  const sum = parts.reduce((s, p) => s + p, 0);
  let left = cents(total);
  return parts.map((p, i) => {
    const mine = i === parts.length - 1 ? left : Math.min(left, cents((total * p) / sum));
    left -= mine;
    return mine / 100;
  });
}

/** Copies of one bet, or of a dutch's splits, for this mission, staking `total` together. */
export function missionCopies(m: Pick<Mission, 'id'>, bets: Bet[], total: number, newId: () => string = () => crypto.randomUUID(), now = new Date().toISOString()): Bet[] {
  const stakes = shareOut(total, bets.map((b) => b.stake));
  const dutchId = bets.length > 1 ? newId() : null;
  return unmarked(bets).map((b, i) => {
    // what ties the original to other bets, and what is worked out or decided about it alone, stays with it; a copy never spends the hypothetical bonus again (BT-354)
    const { pair: _p, splitFrom: _s, cancelled: _c, again: _a, angle: _g, pictures: _i, rungOf: _r, hypoBonus: _h, cover: _o, joinedAt: _j, ...rest } = b;
    void [_p, _s, _c, _a, _g, _i, _r, _h, _o, _j];
    const stake = stakes[i]!;
    return {
      ...rest,
      id: newId(),
      legs: b.legs.map((l) => ({ ...l, id: newId() })),
      stake,
      cashout: b.cashout == null ? null : cents((b.cashout * stake) / b.stake) / 100,
      dutchId,
      rolloverId: null,
      ladder: null,
      banked: false,
      bankOnWin: false,
      source: { kind: 'mission', mission: m.id },
      updatedAt: now,
    };
  });
}

/** Why the mission would not count each of these copies; an empty list = it counts. A dutch is live or pregame as a whole. */
export function copyMisses(m: Mission, copies: Bet[]): string[][] {
  const situation = situationOf(copies);
  return copies.map((b) => missReasons(m, b, { situation: situation(b) }));
}
