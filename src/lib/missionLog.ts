// BT-312: the H$ bets made for a hypothetical mission are apart from the bet log, as PP batches are: AppProvider gives `bets`
// without them and `missionBets` with them only, so no total, count or list has to know. The server's answers leave them out
// with the same rule (`IN_LOG` in src/lib/server/db.ts). Nothing is saved on the bet but its `source`: with the source, or
// the mission, gone, it is an ordinary bet of the log again.

import { winKey } from './betSource';
import type { Mission } from './missions';
import type { Bet } from './types';

/** The missions whose bets are out of the log. */
export const apartMissions = (missions: Pick<Mission, 'id' | 'counts'>[]): Set<string> => new Set(missions.flatMap((m) => (m.counts === 'hypothetical' ? [m.id] : [])));

/** Is a bet out of the log? Only H$ ever is. */
export const isApart = (b: Pick<Bet, 'money' | 'source'>, apart: Set<string>): boolean => b.money === 'hypothetical' && b.source?.kind === 'mission' && apart.has(b.source.mission);

/** The bets of the log, and the ones apart. */
export function splitLog(bets: Bet[], missions: Pick<Mission, 'id' | 'counts'>[]): { log: Bet[]; missionBets: Bet[] } {
  const apart = apartMissions(missions);
  const missionBets = apart.size ? bets.filter((b) => isApart(b, apart)) : [];
  return missionBets.length ? { log: bets.filter((b) => !isApart(b, apart)), missionBets } : { log: bets, missionBets };
}

/** What goes out of the log, or back in it, with this bet: itself, or its whole dutch. */
export const withDutch = (b: Bet, bets: Bet[]): Bet[] => (b.dutchId ? bets.filter((x) => x.dutchId === b.dutchId) : [b]);

/** Can this bet of the log be put on a hypothetical mission by hand: H$, in no rollover or ladder, and no ladder was started with what it won. */
export const canGoApart = (b: Bet, bets: Bet[], startedLadders: Map<string, string>): boolean =>
  withDutch(b, bets).every(
    (x) =>
      x.money === 'hypothetical' &&
      // BT-354: what was played on hypothetical bonus is in its balance, which the log's bets make
      !x.hypoBonus &&
      !x.banked &&
      !x.rolloverId &&
      !x.ladder &&
      !startedLadders.has(winKey({ kind: 'bet-win', of: 'bet', id: x.id })) &&
      !(x.dutchId && (startedLadders.has(winKey({ kind: 'dutch-win', dutch: x.dutchId })) || startedLadders.has(winKey({ kind: 'bet-win', of: 'dutch', id: x.dutchId })))),
  );
