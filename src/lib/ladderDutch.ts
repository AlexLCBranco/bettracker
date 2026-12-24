// BT-186: a dutch going into a ladder: what its splits stake and carry. Three ways in: the first bet of a ladder still
// waiting, the next rung of one that is open (all that rides), or new selections on the rung being played, whose legs then
// go on every split. How a dutch rung is read afterwards: `asRung` (src/lib/rollover.ts).

import { betLabel } from './dutch';
import { withAdded } from './ladderAdds';
import { asLegs, playingRung } from './ladderLegs';
import { addsFor, type LadderSeed } from './ladderSeed';
import { ladderSource } from './ladderStart';
import { everyLeg } from './noBrainer';
import { chainSummary, isLadder, ladderOf } from './rollover';
import type { Bet, BetInput, Ladder, Money } from './types';
import type { WinSource } from './betSource';

export interface DutchRung {
  kind: 'first' | 'next' | 'playing';
  /** The whole of what rides: the dutch's total stake. */
  stake: number;
  money: Money;
  book: string;
  ladder: Ladder;
  source: WinSource | null;
  /** `playing`: the rung the selections go on. */
  rung?: Bet;
}

/** What a dutch put on this ladder now stakes and carries; null when the ladder takes none. `seed`: it still waits for a first bet; `adds`: money waiting for its next rung. */
export function dutchForLadder(chain: Bet[], seed: LadderSeed | undefined, adds: LadderSeed[] = []): DutchRung | null {
  if (!chain.length) return seed ? { kind: 'first', stake: seed.amount, money: seed.money, book: seed.book, ladder: withAdded({ goalRungs: seed.goalRungs, goalAmount: seed.goalAmount, taken: false }, seed.added ?? []), source: seed.source } : null;
  if (!isLadder(chain)) return null;
  const s = chainSummary(chain);
  const source = ladderSource(chain);
  if (s.outcome === 'open') return { kind: 'next', stake: s.banked, money: s.bankedMoney, book: s.bets.at(-1)!.book, ladder: withAdded({ ...ladderOf(chain), taken: false }, addsFor(chain, adds)), source };
  const rung = playingRung(chain);
  return rung && { kind: 'playing', stake: rung.stake, money: rung.money, book: rung.book, ladder: rung.ladder ?? ladderOf(chain), source, rung };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The splits with the legs of the rung being played on each. A split's odds are already the whole price (the rung's times
 * its own); `own`: each split's odds without the rung's.
 */
export function dutchOnRung(rung: Bet, splits: BetInput[], own: (number | null)[]): BetInput[] {
  const text = rung.betText || betLabel(rung);
  return splits.map((x, i) => {
    const mine = x.type === 'solo' ? x.legs.map((l) => ({ ...l, odds: own[i] ?? round2(x.odds / rung.odds), ...(x.noBrainer ? { noBrainer: true } : {}) })) : x.legs;
    const legs = [...asLegs(rung), ...mine];
    return {
      ...x,
      type: 'combination',
      legs,
      noBrainer: everyLeg(legs),
      fullOdds: rung.fullOdds != null ? round2((x.odds / rung.odds) * rung.fullOdds) : null,
      betText: [text, x.betText || mine.map((l) => l.selection).join(' + ')].filter(Boolean).join(' + '),
      gameDate: [rung.gameDate, x.gameDate].sort().at(-1)!,
      unitSize: rung.unitSize ?? null,
    };
  });
}

/** What the rung's own bet becomes: the first split, with its notes, pictures, label and place in the ladder kept. */
export const firstSplitPatch = ({ type, legs, noBrainer, odds, fullOdds, betText, gameDate, stake, book, dutchId }: BetInput): Partial<BetInput> => ({ type, legs, noBrainer, odds, fullOdds, betText, gameDate, stake, book, dutchId, part: 'full', timeLeft: '', overtime: null });
