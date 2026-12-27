// BT-256: the books pay a PREGAME moneyline early: once the team led by enough, the bet is won, whatever the final score.
// THE rule, a line per sport. Never for a live bet, and for no other market. The leg keeps it as `facts.lead`
// (src/lib/facts.ts), only while it is won; the bet counts as any other win.

import { isMoneyline } from './labelStarters';
import { moneylineTeam, pickOf } from './margin';
import { normalize } from './normalize';
import { guessPart, readPart } from './part';
import { isFootball } from './tidy';
import type { Bet } from './types';

export interface EarlyRule {
  /** The lead that wins it. */
  by: number;
  chip: string;
  menu: string;
  hint: string;
}

export const EARLY_RULES = {
  nba: { by: 20, chip: '20+ lead', menu: 'Won by 20+ lead', hint: 'Won early: the team led by 20 points or more (pregame moneyline)' },
  football: { by: 2, chip: '2-goal lead', menu: 'Won by 2-goal lead', hint: 'Won early: the team led by 2 goals or more (pregame moneyline)' },
} as const satisfies Record<string, EarlyRule>;

/** Words of any football bet that is not "this team wins". */
const NOT_A_WIN = /\b(?:draw|empate|dnb|double chance|dupla chance|or|ou|handicap|spread|over|under|nil|btts|both|half|ht|qualify|corners?|cards?|goals?|gols?)\b|[+-]\d/;
const SAYS_WIN = /\S\s+(?:ml|moneyline|money line|w|win|wins|to win)$/;

function footballWin(text: string, market: string): boolean {
  const [pick, on] = [normalize(text), normalize(market)];
  if (!pick || NOT_A_WIN.test(pick) || NOT_A_WIN.test(on)) return false;
  return SAYS_WIN.test(pick) || isMoneyline(market);
}

/** The rule a leg is under; null for a live bet and for anything but a moneyline on the whole game. */
export function earlyRule(b: Pick<Bet, 'situation' | 'type' | 'legs' | 'betText' | 'part'>, i: number): EarlyRule | null {
  if (b.situation !== 'pregame' || !b.legs[i]) return null;
  const pick = pickOf(b, i);
  if (!isFootball(pick.sport)) return moneylineTeam(pick) ? EARLY_RULES.nba : null;
  return readPart(pick.part) === 'full' && !guessPart(`${pick.text} ${pick.market}`) && footballWin(pick.text, pick.market) ? EARLY_RULES.football : null;
}

const legResult = (b: Pick<Bet, 'type' | 'result' | 'legs'>, i: number) => (b.type === 'solo' ? b.result : b.legs[i]!.result);

/** The rule that won a leg; null when none did. */
export const leadOf = (b: Bet, i: number): EarlyRule | null => (b.legs[i]?.facts?.lead && legResult(b, i) === 'won' ? earlyRule(b, i) : null);
/** The same for a bet as a whole: the first of its legs won that way. */
export const betLead = (b: Bet): EarlyRule | null => b.legs.reduce<EarlyRule | null>((r, _, i) => r ?? leadOf(b, i), null);

/** The rule "Won by 20+ lead" can be marked with: not on a leg that has it, or one cashed out, void or half settled. */
export const canWinByLead = (b: Bet, i: number): EarlyRule | null => (['pending', 'won', 'lost'].includes(legResult(b, i)) && !leadOf(b, i) ? earlyRule(b, i) : null);
