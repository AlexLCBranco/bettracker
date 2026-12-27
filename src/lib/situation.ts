// BT-204: pregame or live, for a bet counted as a whole: the one rule for Analytics' switch, its Situation breakdown and the
// Bets page opened from them. A dutch is live when any of its splits is; a rollover or ladder goes by its first bet (one
// started from a dutch split, by that dutch: the two are one bet). What can never be pregame is src/lib/onlyLive.ts.

import { chainDutchIds } from './dutch';
import { chainLegs, chainsOf, isLadder } from './rollover';
import type { Bet, Situation } from './types';

export type SituationView = 'all' | Situation;
export const SITUATION_VIEWS: SituationView[] = ['all', 'pregame', 'live'];
export const SITUATION_VIEW_LABEL: Record<SituationView, string> = { all: 'All', pregame: 'Pregame', live: 'Live' };

type Ids = Pick<Bet, 'dutchId' | 'rolloverId' | 'situation'>;

/** Each dutch by its own splits, wherever it is played (a ladder's rung too). */
export function dutchSituations(bets: Ids[]): Map<string, Situation> {
  const out = new Map<string, Situation>();
  for (const b of bets) if (b.dutchId && out.get(b.dutchId) !== 'live') out.set(b.dutchId, b.situation);
  return out;
}

/** What a bet counts as, with the whole of its dutch or chain (a chain made one bet by `collapseRollovers` too). */
export function situationOf(bets: Bet[]): (b: Ids) => Situation {
  const dutches = dutchSituations(bets);
  const own = (b: Ids) => (b.dutchId ? dutches.get(b.dutchId) : undefined) ?? b.situation;
  const chains = new Map([...chainsOf(bets)].map(([id, chain]) => [id, own(chainLegs(chain)[0]![0]!)]));
  return (b) => (b.rolloverId ? chains.get(b.rolloverId) : undefined) ?? own(b);
}

/** The bets of one situation, every dutch, rollover and ladder whole. */
export function onlySituation(bets: Bet[], view: SituationView): Bet[] {
  if (view === 'all') return bets;
  const of = situationOf(bets);
  return bets.filter((b) => of(b) === view);
}

/** For the Dutches section: the dutches of one situation, a ladder's rung by its own splits; every other bet stays, so shots still count whole. */
export function onlyDutchSituation(bets: Bet[], view: SituationView): Bet[] {
  if (view === 'all') return bets;
  const dutches = dutchSituations(bets);
  // a dutch placed as a leg of a rollover is in no dutch figure, and its rollover needs it
  const legs = chainDutchIds(bets);
  const keep = (b: Bet) => !b.dutchId || (legs.has(b.dutchId) && !isLadder([b])) || dutches.get(b.dutchId) === view;
  return bets.filter(keep);
}
