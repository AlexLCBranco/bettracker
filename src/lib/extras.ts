// BT-257: what "What happened" says beside its number, and the number he typed held against the box score's. Both are read from
// the leg (`facts`, src/lib/facts.ts), filled in by src/lib/results.ts; nothing here is in any total.

import { inferLeg } from './actuals';
import { statIn } from './bigSwings';
import { countsOf, pickText } from './had';
import { minutesText } from './minutes';
import { isFootball } from './tidy';
import type { Bet, Leg, Result } from './types';
import { toWolves } from './wolves';

/** A leg with its own words, part and result: a solo's are its bet's. */
export const ownLeg = (b: Bet, i: number): Leg => {
  const l = b.legs[i]!;
  return b.type === 'solo' ? { ...l, selection: pickText(l.selection, b.betText), part: b.part, timeLeft: b.timeLeft, had: b.had, result: b.result } : l;
};

/** A pick on a player's assists: the one that has a "Potential assists" box. */
export const onAssists = (leg: Pick<Leg, 'selection' | 'market' | 'sport'>) => !isFootball(leg.sport) && !!(statIn(leg.selection) ?? statIn(leg.market))?.key.split('+').includes('ast');

/** The quieter lines under "What happened"; none before the game. BT-281: the minutes after the bet stand with the numbers. */
export function extraLines(leg: Pick<Leg, 'facts' | 'part' | 'minIn' | 'timeLeft'>): string[] {
  const { pot } = leg.facts ?? {};
  // BT-322: the app's own words, some read before the team's name changed
  const box = (leg.facts?.box ?? []).map(toWolves);
  const said = [...(pot == null ? [] : [`${pot} potential assists`]), minutesText(leg)].filter(Boolean).join(' · ');
  if (!said) return box;
  return box.length ? box.map((l, i) => (i ? l : `${l} · ${said}`)) : [said];
}

export interface BoxCheck {
  /** As typed, and as the box score has it. */
  typed: string;
  says: string;
  /** What the pick is by the box score's number, when that is not its result now; null when nothing would change. */
  result: 'won' | 'lost' | 'void' | null;
  /** BT-343: the scorer corrected it since: the number itself, what he had coming in (`had`, as it is now), or both. */
  fixed?: { number: boolean; had?: number };
}

const OPEN: Result[] = ['pending', 'won', 'lost'];

/** The number he typed is not the box score's, and he has not said to keep it. */
export function boxCheck(leg: Leg): BoxCheck | null {
  const { says, kept, fixed, had: h } = leg.facts ?? {};
  const typed = says && leg.actual.trim() ? countsOf(leg)?.part : null;
  const real = says ? countsOf({ ...leg, actual: says })?.part : null;
  const differs = typed != null && real != null && typed !== real && typed !== kept;
  const had = h?.offer ? h.now : undefined;
  if (!differs && had == null) return null;
  const now = differs ? says! : leg.actual.trim();
  const by = inferLeg(had == null ? leg : { ...leg, had }, now);
  return { typed: leg.actual.trim(), says: now, ...(had != null || fixed ? { fixed: { number: differs, ...(had == null ? {} : { had }) } } : {}), result: (by === 'won' || by === 'lost' || by === 'void') && by !== leg.result && OPEN.includes(leg.result) ? by : null };
}

/** "You typed 24 pts · box score says 26 pts"; BT-343: "A stat correction changes this: box score now says 9 ass". */
export const checkText = (c: BoxCheck) =>
  c.fixed ? `${c.result ? 'A stat correction changes this' : 'Stat corrected'}: box score now says ${[c.fixed.number ? c.says : '', c.fixed.had == null ? '' : `${c.fixed.had} coming in`].filter(Boolean).join(' · ')}` : `You typed ${c.typed} · box score says ${c.says}`;
