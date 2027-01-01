// BT-342: a bet placed on a number that was not true. The leg's `had` is always the TRUE number, so whatever works something out
// from it is right by itself; what he believed is in `facts.had`, and the line moves by the difference: "4 more" thinking he had
// 33 is 37, which with 30 is 7 more (`shiftOf`, read by `needLine` in ./had). Marked by hand where the app cannot check: `facts.wrong`.
//
// BT-343: a number that was true and that the scorer corrected later is the same sum with another name: "STAT CHANGED". What he typed is
// what the box score had then (`typed` = `box`), and the leg's `had` is the corrected number.
//
// The money of such a bet always counts. The judgment numbers (his record by market, spot, no brainer, player and team, and the
// swing list) leave it out, unless he counts them: `judged`.

import { readPart } from './part';
import type { Bet, BetInput, Leg } from './types';

export type BadKind = 'wrong' | 'changed';
export const BAD_LABEL: Record<BadKind, string> = { wrong: 'Wrong info', changed: 'Stat changed' };
export const BAD_TITLE = 'Bad information';

type Known = Partial<Pick<Leg, 'facts' | 'had' | 'scoreIn'>>;

/** BT-362: placed thinking the score was another; the leg's `scoreIn` is the true one. */
export const wrongScore = ({ facts, scoreIn }: Partial<Pick<Leg, 'facts' | 'scoreIn'>>): boolean => !!facts?.score && facts.score.typed !== facts.score.box && scoreIn === facts.score.box;

/** What was wrong with the number a leg was placed on; null when nothing is known to be. `leg`: a solo's with its bet's `had`. */
export function badInfo(leg: Known): BadKind | null {
  const { had, wrong } = leg.facts ?? {};
  if (wrong != null || wrongScore(leg)) return 'wrong';
  if (wasChanged(leg)) return 'changed';
  if (!had || leg.had == null || had.typed === had.box || (had.kept && leg.had === had.typed)) return null;
  return 'wrong';
}

/** BT-343: right when it was placed, corrected since. */
export const wasChanged = (leg: Known): boolean => {
  const h = leg.facts?.had;
  return !!h && leg.had != null && h.typed === h.box && leg.had !== h.typed;
};
/** "had 6, corrected to 5"; '' for any other. */
export const changedText = (leg: Known): string => (wasChanged(leg) ? `had ${leg.facts!.had!.typed}, corrected to ${leg.had}` : '');

/** How much more the pick needs than its words say. */
export const shiftOf = (leg: Known): number => (leg.facts?.had && leg.had != null ? Math.round((leg.facts.had.typed - leg.had) * 100) / 100 : 0);

const legOf = (b: Pick<Bet, 'type' | 'had'>, l: Leg): Leg => (b.type === 'solo' ? { ...l, had: b.had } : l);

/** What was corrected, on any leg of these bets. */
export const changedWords = (bets: Bet[]): string[] => [...new Set(bets.flatMap((b) => b.legs.flatMap((l) => changedText(legOf(b, l)) || [])))];

/** Each leg's. */
export const badLegs = (b: Bet): (BadKind | null)[] => b.legs.map((l) => badInfo(legOf(b, l)));
export const badOf = (b: Bet): BadKind | null => badLegs(b).find((k) => k) ?? null;

/** The words of the chips of these bets. */
export const badMarks = (bets: Bet[]): string[] => [...new Set(bets.flatMap((b) => badLegs(b).flatMap((k) => (k ? [BAD_LABEL[k]] : []))))];
export const isBadMark = (mark: string) => Object.values(BAD_LABEL).includes(mark);

/** The bets his judgment is judged by: without the ones on bad information, each with its whole dutch and chain. */
export function judged(bets: Bet[], count = false): Bet[] {
  if (count) return bets;
  const bad = bets.filter((b) => badOf(b));
  if (!bad.length) return bets;
  const [ids, dutches, chains] = [new Set(bad.map((b) => b.id)), new Set(bad.flatMap((b) => b.dutchId ?? [])), new Set(bad.flatMap((b) => b.rolloverId ?? []))];
  return bets.filter((b) => !ids.has(b.id) && !dutches.has(b.dutchId ?? '') && !chains.has(b.rolloverId ?? ''));
}

/** A leg's facts without what was believed, for a number or a score he types over. */
export const withoutHad = (l: Pick<Leg, 'facts'>): Leg['facts'] => {
  if (!l.facts?.had && !l.facts?.score) return l.facts;
  const { had: _had, score: _score, ...rest } = l.facts;
  void [_had, _score];
  return rest;
};

/** BT-343: marks these picks STAT CHANGED by hand, from one number to the other; null takes it off, one the app set too, which it then never sets again. Null when nothing changes. */
export function markChanged(b: Bet, on: (l: Leg) => boolean, to: { was: number; now: number } | null): Partial<BetInput> | null {
  const solo = b.type === 'solo';
  let had = b.had;
  let changed = false;
  const legs = b.legs.map((l) => {
    const own = legOf(b, l);
    if (!on(l) || (to ? readPart(solo ? b.part : l.part) === 'full' || to.was === to.now : !wasChanged(own))) return l;
    changed = true;
    const next = to ? to.now : own.facts!.had!.typed;
    if (solo) had = next;
    const { now: _now, offer: _offer, ...auto } = l.facts?.had ?? { typed: 0, box: 0 };
    void [_now, _offer];
    const facts = to ? { ...l.facts, had: { typed: to.was, box: to.was, now: to.now } } : auto.at ? { ...l.facts, had: { ...auto, kept: true as const } } : withoutHad(l);
    return { ...l, ...(solo ? {} : { had: next }), facts };
  });
  return changed ? { ...(had !== b.had ? { had } : {}), legs } : null;
}

/** Marks these picks of a bet WRONG INFO, with his words for it; `why` null clears it: what he believed is then what counts. Null when nothing changes. */
export function markWrong(b: Bet, on: (l: Leg) => boolean, why: string | null): Partial<BetInput> | null {
  const solo = b.type === 'solo';
  let had = b.had;
  let changed = false;
  const legs = b.legs.map((l) => {
    if (!on(l) || (why != null ? l.facts?.wrong === why.trim() : badInfo(legOf(b, l)) !== 'wrong')) return l;
    changed = true;
    const { wrong: _wrong, ...facts } = l.facts ?? {};
    void _wrong;
    if (why != null) return { ...l, facts: { ...facts, wrong: why.trim() } };
    // BT-343: a number the scorer corrected is not one he had wrong
    const back = facts.had && facts.had.typed !== facts.had.box ? facts.had.typed : null;
    const { score, ...rest } = facts;
    const own = score && wrongScore(l) ? { ...l, scoreIn: score.typed, facts: rest } : { ...l, facts };
    if (back == null) return own;
    if (solo) had = back;
    return { ...own, ...(solo ? {} : { had: back }), facts: withoutHad(own) };
  });
  return changed ? { ...(had !== b.had ? { had } : {}), legs } : null;
}
