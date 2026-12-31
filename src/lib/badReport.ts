// BT-342: Analytics' "Bad information": the bets placed on a number that was not true (src/lib/badInfo.ts), how they ended and at which
// books. A bet is one, a dutch with all its splits; how it ended is read from the results, never typed. Drawn by src/components/BadInfo.tsx.

import { BAD_LABEL, badLegs, changedWords, type BadKind } from './badInfo';
import { behindUnits, outcomeOf } from './goingBack';
import { settledProfit } from './labelTally';
import { profit } from './money';
import type { NameCasing } from './tidy';
import type { Bet } from './types';
import type { Behind } from './who';

export const ENDINGS = ['cashed', 'won', 'lost', 'other', 'pending'] as const;
export type Ending = (typeof ENDINGS)[number];
export const ENDING_TEXT: Record<Ending, string> = { cashed: 'cashed out', won: 'rode it and won', lost: 'rode it and lost', other: 'came back even', pending: 'pending' };

/** How a bet, or a dutch as one, ended. */
export function endingOf(unit: Bet[]): Ending {
  if (unit.some((b) => b.result === 'pending')) return 'pending';
  if (unit.some((b) => b.result === 'cash-out') && !unit.some((b) => b.result === 'won')) return 'cashed';
  const how = outcomeOf(unit);
  if (how === 'won' || how === 'lost') return how;
  const made = unit.reduce((s, b) => s + profit(b), 0);
  return made > 0 ? 'won' : made < 0 ? 'lost' : 'other';
}

export interface BadReport {
  units: Bet[][];
  net: number;
  ends: { ending: Ending; units: Bet[][] }[];
  /** Of the cashed-out ones: what they would have been. */
  woulda: { won: number; lost: number };
  books: { book: string; units: Bet[][]; net: number }[];
}

const newest = (u: Bet[]) => u.map((b) => b.createdAt).sort().at(-1)!;

export function badReport(kind: BadKind, bets: Bet[]): BadReport {
  const units = new Map<string, Bet[]>();
  for (const b of bets) if (badLegs(b).includes(kind)) units.set(b.dutchId ?? b.id, b.dutchId ? bets.filter((x) => x.dutchId === b.dutchId) : [b]);
  const all = [...units.values()].sort((a, b) => newest(b).localeCompare(newest(a)));
  const books = new Map<string, Bet[][]>();
  for (const u of all) {
    const book = [...new Set(u.map((b) => b.book.trim() || 'No book'))].join(' / ');
    books.set(book, [...(books.get(book) ?? []), u]);
  }
  const cashed = all.filter((u) => endingOf(u) === 'cashed');
  const would = (r: string) => cashed.filter((u) => u.some((b) => b.wouldHave === r)).length;
  return {
    units: all,
    net: settledProfit(all.flat()),
    ends: ENDINGS.map((ending) => ({ ending, units: all.filter((u) => endingOf(u) === ending) })).filter((e) => e.units.length),
    woulda: { won: would('won'), lost: would('lost') },
    books: [...books].map(([book, of]) => ({ book, units: of, net: settledProfit(of.flat()) })).sort((a, b) => b.units.length - a.units.length || a.book.localeCompare(b.book)),
  };
}

/** What a number of the section opens: all of a line, one ending, or one book. */
export interface BadFigure {
  kind: BadKind;
  end?: Ending;
  book?: string;
}

/** `bets`: as saved. */
export function behindBad(f: BadFigure, bets: Bet[], names: NameCasing): Behind {
  const r = badReport(f.kind, bets);
  const units = f.end ? (r.ends.find((e) => e.ending === f.end)?.units ?? []) : f.book != null ? (r.books.find((b) => b.book === f.book)?.units ?? []) : r.units;
  const what = f.end ? ENDING_TEXT[f.end] : (f.book ?? '');
  return behindUnits([BAD_LABEL[f.kind], what, `${units.length} ${units.length === 1 ? 'bet' : 'bets'}`].filter(Boolean).join(' · '), units, names, (u) => f.kind === 'changed' ? changedWords(u).join(' · ') : [...new Set(u.flatMap((b) => b.legs.flatMap((l) => l.facts?.wrong || [])))].join(' · '));
}
