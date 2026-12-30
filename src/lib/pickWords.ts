// The words two picks are compared by (BT-165), apart from plannedBets.ts so src/lib/angle.ts can read them too.

import { normalize } from './normalize';
import { toWolves } from './wolves';

/** Words that say what kind of bet it is, not which one. */
const COMMON = new Set(['pts', 'ass', 'reb', 'ml', 'the', 'more', 'over', 'under']);
/** 3 letters or more, no case or accents. */
export const pickWords = (s: string) => normalize(toWolves(s)).split(/[^\p{L}]+/u).filter((w) => w.length >= 3 && !COMMON.has(w));

const allWords = (s: string) => new Set(normalize(toWolves(s)).split(/[^\p{L}\d.]+/u).filter(Boolean));
/** How alike two picks are: 0 unless they share a word that says which bet it is, else every word and number they share. */
export function sharedWords(a: string, b: string): number {
  const mine = new Set(pickWords(a));
  if (!pickWords(b).some((w) => mine.has(w))) return 0;
  const other = allWords(b);
  return [...allWords(a)].filter((w) => other.has(w)).length;
}
