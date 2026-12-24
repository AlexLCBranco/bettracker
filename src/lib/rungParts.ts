// BT-197: a ladder rung of one dutch plus single legs. Saved as the dutch's splits with the singles on every one of them,
// so the money needs no rule of its own: each single multiplies what every split pays, and one lost loses them all. Here
// is how such a rung is read back: the singles once, and each split's own part. The dutch counts as one leg.

import { knownLegResults, legKey } from './actuals';
import { normalize } from './normalize';
import type { Bet, Leg, Result } from './types';

const isVoid = (r: Result) => r === 'void';
const isWon = (r: Result) => r === 'won' || r === 'half-won';
const isLost = (r: Result) => r === 'lost' || r === 'half-lost';

/** The legs on every split; none when they are no rung of this kind (a split with nothing of its own, or only one bet). */
export function singlesOf(splits: Bet[]): Leg[] {
  if (splits.length < 2 || !splits.every((b) => b.type === 'combination' && b.legs.length >= 2)) return [];
  const keys = splits.map((b) => new Set(b.legs.map(legKey)));
  const shared = splits[0]!.legs.filter((l) => keys.every((s) => s.has(legKey(l))));
  const all = new Set(shared.map(legKey));
  if (!splits.every((b) => b.legs.some((l) => !all.has(legKey(l))))) return [];
  // the same leg on every split has one result: the first split that knows it says it
  return shared.map((l) => {
    if (l.result !== 'pending') return l;
    const known = splits.flatMap((b) => b.legs).find((x) => legKey(x) === legKey(l) && x.result !== 'pending');
    return known ? { ...l, result: known.result } : l;
  });
}

/** The places, in a split's legs, of the ones that are its own; all of them when the rung has no singles. */
export function ownIndexes(b: Bet, singles: Pick<Leg, 'game' | 'selection'>[]): number[] {
  const keys = new Set(singles.map(legKey));
  return b.legs.flatMap((l, i) => (keys.has(legKey(l)) ? [] : [i]));
}

/** What became of a split's own part, whatever its singles did; 'pending' while it is not known. */
export function ownResult(b: Bet, splits: Bet[]): Result {
  const singles = singlesOf(splits);
  if (!singles.length) return b.result;
  if (b.result !== 'won' && b.result !== 'lost' && b.result !== 'pending' && b.result !== 'void') return b.result;
  const known = knownLegResults(b, splits);
  const own = ownIndexes(b, singles).map((i) => known[i]!);
  if (own.some(isLost)) return 'lost';
  if (own.every(isVoid)) return 'void';
  if (own.every((r) => isWon(r) || isVoid(r))) return 'won';
  // marked lost with no leg to say why, and no single that lost it
  return b.result === 'lost' && !singles.some((l) => isLost(l.result)) ? 'lost' : 'pending';
}

/** A split as its row shows it: with the result of its own part, once that is known. For showing only, never for money. */
export function splitView(b: Bet, splits: Bet[]): Bet {
  const own = ownResult(b, splits);
  return own === b.result || own === 'pending' ? b : { ...b, result: own };
}

/** The dutch of the rung as the one leg it is: won when a split won, void when none did and one came back. */
export function dutchPart(splits: Bet[]): Result {
  const own = splits.map((b) => ownResult(b, splits));
  if (own.includes('pending')) return 'pending';
  if (own.some((r) => isWon(r) || r === 'cash-out')) return 'won';
  return own.includes('void') ? 'void' : 'lost';
}

/** The legs a dutch rung counts as: the dutch, then its singles. */
export const rungMarks = (splits: Bet[]): Result[] => [dutchPart(splits), ...singlesOf(splits).map((l) => l.result)];

/** How many of them. */
export const rungLegs = (splits: Bet[]) => 1 + singlesOf(splits).length;

/**
 * What a rung pays per unit staked once a split's own part is void: that split then pays with the singles alone, next to
 * whichever other one wins. Null when none is (the dutch's own formula holds). `sure`: own parts that count as paying.
 */
export function voidedOdds(splits: Bet[]): number | null {
  if (!singlesOf(splits).length) return null;
  const back = splits.filter((b) => b.result !== 'void' && ownResult(b, splits) === 'void');
  if (!back.length) return null;
  const k = splits[0]!.money === 'bonus' ? 1 : 0;
  const pays = (b: Bet) => b.stake * (b.odds - k);
  const stake = splits.reduce((s, b) => s + b.stake, 0);
  const others = splits.filter((b) => b.result !== 'void' && !back.includes(b)).map(pays);
  return stake > 0 ? (back.reduce((s, b) => s + pays(b), 0) + Math.max(0, ...others)) / stake + k : null;
}

/** The splits whose own part is still to settle, named without the singles: what the dutch's own buttons settle. Every split when there are no singles. */
export function dutchWaiting(splits: Bet[]): Bet[] {
  const singles = singlesOf(splits);
  if (!singles.length) return splits;
  return splits.filter((b) => b.result === 'pending' && ownResult(b, splits) === 'pending').map((b) => ({ ...b, betText: ownText(b.betText || b.legs.map((l) => l.selection).join(' + '), singles) }));
}

/** A split's own text, the singles taken out ("Celtics ML + Jokic 10+ ast" → "Jokic 10+ ast"); as it is when nothing else is left. */
export function ownText(text: string, singles: Pick<Leg, 'selection'>[]): string {
  if (!singles.length) return text;
  const out = new Set(singles.map((l) => normalize(l.selection)));
  return text.split(/\s+\+\s+/).filter((p) => !out.has(normalize(p))).join(' + ') || text;
}

/** The singles' odds multiplied (a void one left out); null when one has none. */
export const singlesOdds = (singles: Pick<Leg, 'odds' | 'result'>[]): number | null => singles.reduce<number | null>((p, l) => (l.result === 'void' ? p : p == null || l.odds == null ? null : p * l.odds), 1);
