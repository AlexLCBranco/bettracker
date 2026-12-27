// BT-251: what a record says of its ladders. They are no win and no loss in it (`inNormalRecord`, src/lib/dutch.ts): a quiet
// line beside it says how each one ended, on the day it ended. The words are the Ladders page's (`tally`, src/lib/ladderLog.ts).

import { inRange, type DateRange } from './period';
import { chainPending, chainsOf, chainSummary, isLadder } from './rollover';
import type { Bet } from './types';

export type LadderEndKind = 'dead' | 'won' | 'cashed' | 'even';

export interface LadderEnd {
  id: string;
  end: LadderEndKind;
  /** The day of its last rung, where its row stands in the log. */
  date: string;
}

/** The ladders that are over and ended within `range`, newest first. `bets`: whole ladders. */
export function ladderEnds(bets: Bet[], range?: DateRange): LadderEnd[] {
  return [...chainsOf(bets)]
    .filter(([, chain]) => isLadder(chain))
    .flatMap(([id, chain]): LadderEnd[] => {
      const s = chainSummary(chain, bets);
      if (chainPending(s.outcome)) return [];
      const date = chain.map((b) => b.gameDate || b.placedDate).sort().at(-1)!;
      return inRange(date, range) ? [{ id, end: s.cashed ? 'cashed' : s.outcome === 'lost' ? 'dead' : s.outcome === 'won' ? 'won' : 'even', date }] : [];
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

const KINDS: LadderEndKind[] = ['dead', 'won', 'cashed', 'even'];
const SAID: Record<LadderEndKind, [one: string, many: string]> = { dead: ['ladder death', 'ladder deaths'], won: ['ladder won', 'ladders won'], cashed: ['ladder cashed', 'ladders cashed'], even: ['ladder even', 'ladders even'] };

/** "1 ladder death", "2 ladders won": one piece per way they ended, with the newest ladder of each. */
export function endPieces(ends: LadderEnd[]): { end: LadderEndKind; text: string; id: string }[] {
  return KINDS.flatMap((end) => {
    const of = ends.filter((e) => e.end === end);
    return of.length ? [{ end, text: `${of.length} ${SAID[end][of.length === 1 ? 0 : 1]}`, id: of[0]!.id }] : [];
  });
}
