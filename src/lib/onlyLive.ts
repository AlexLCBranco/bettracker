// BT-254: a bet on a part of the game that is only there once the game is on can never be pregame. The one place for that
// rule: every way to make or edit a bet reads it (beside src/lib/situation.ts, which says what a whole dutch or chain is).

import { cutPartEnding, readPart, type GamePart } from './part';
import type { BetInput, Situation } from './types';

/** The parts of a game that are only there once it is on. The first quarter and half can be bet before tip-off. */
const LATER: ReadonlySet<GamePart> = new Set(['more', '2q', '3q', '4q', '2h', 'ot', 'et']);
export const ONLY_LIVE = 'A bet on this part of the game is placed during the game';

type OnPart = { part?: GamePart; betText?: string; legs?: { part?: GamePart; selection?: string }[] };
/** A bet with anything on a later part of the game is live, never pregame. An ending still typed in a text ("@4q") counts. */
export function onlyLive(b: OnPart): boolean {
  const later = (part: GamePart | undefined, text = '') => LATER.has(cutPartEnding(text)?.part ?? readPart(part));
  return later(b.part, b.betText) || (b.legs ?? []).some((l) => later(l.part, l.selection));
}

/** A bet about to be made, live when it can only be. */
export const madeLive = <T extends OnPart & { situation: Situation }>(b: T): T => (onlyLive(b) ? { ...b, situation: 'live' } : b);

/** An edit that puts a bet on a later part of the game makes it live. One that was on it already is left as it is: old ones are his to fix. */
export const editLive = (before: OnPart, patch: Partial<BetInput>): Partial<BetInput> => (!onlyLive(before) && onlyLive({ ...before, ...patch }) ? { ...patch, situation: 'live' } : patch);

/** The bets saved as pregame that cannot be: "Fix old bets" lists them. */
export const wrongPregame = <T extends OnPart & { situation: Situation }>(bets: T[]): T[] => bets.filter((b) => b.situation === 'pregame' && onlyLive(b));
