// BT-280: a ladder's rung as the climb draws it: one line per pick with its odds, and the rung's own odds once. A combination is
// a box ending in "Combined", a dutch plain lines with "and/or" between its splits and "Dutch odds" under them (BT-248: a pick
// is in the tone of its own result). Only words here: how it looks is src/components/RungDrawing.tsx.

import { knownLegResults } from './actuals';
import { betLabel, dutchSummary } from './dutch';
import { playerOf } from './dutchName';
import { formatOdds } from './money';
import { ownIndexes, ownResult, ownText, singlesOdds, singlesOf, voidedOdds } from './rungParts';
import { tidyText, type NameCasing } from './tidy';
import type { Bet, Leg, Result } from './types';

/** BT-248: a part of a rung's name; `tone` null: still to play, void, cashed out or half, or only a word between two picks. */
export interface NamePiece {
  text: string;
  tone: 'won' | 'lost' | null;
}

const toneOf = (r: Result): NamePiece['tone'] => (r === 'won' || r === 'lost' ? r : null);

/** Where `text` stands in `name` as whole words, off the places taken; -1 when it does not. */
function findPick(name: string, text: string, taken: [number, number][]): number {
  const [all, one] = [name.toLowerCase(), text.toLowerCase()];
  const inWord = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);
  for (let i = one ? all.indexOf(one) : -1; i >= 0; i = all.indexOf(one, i + 1)) {
    const end = i + one.length;
    if (!(inWord(all[i - 1]) && inWord(one[0])) && !(inWord(all[end]) && inWord(one.at(-1))) && taken.every(([a, b]) => end <= a || i >= b)) return i;
  }
  return -1;
}

interface Pick {
  text: string;
  tone: NamePiece['tone'];
}

/** A rung's name with each of its picks in the tone of its own result; one that names none of them (a typed name) has the rung's. */
export const namePieces = (name: string, bets: Bet[], rung: Bet, names?: NameCasing): NamePiece[] =>
  inPieces(
    name,
    bets.flatMap((b): Pick[] => {
      const known = knownLegResults(b, bets);
      if (b.type === 'combination' && b.legs.length > 1) return b.legs.map((l, i) => ({ text: l.selection, tone: toneOf(known[i]!) }));
      return bets.length > 1 ? [{ text: b.betText || betLabel(b), tone: toneOf(ownResult(b, bets)) }] : [];
    }),
    toneOf(rung.result),
    names,
  );

/** `name` cut where the picks are; one that says none of them is all in `tone`. */
function inPieces(name: string, picks: Pick[], tone: NamePiece['tone'], names?: NameCasing): NamePiece[] {
  const taken: [number, number][] = [];
  const at: { from: number; to: number; tone: NamePiece['tone'] }[] = [];
  let missed = false;
  const seen = new Set<string>();
  for (const { text, tone } of picks) {
    const said = tidyText(text.replace(/\s+/g, ' ').trim(), names);
    // a dutch on one player says the player once: "Acuff 30 pts or 10 ass"
    const found = [said, playerOf(said)?.rest ?? ''].map((t) => ({ t, i: findPick(name, t, taken) })).find((x) => x.i >= 0);
    if (!found) {
      // a leg every split shares is said once
      if (!seen.has(said.toLowerCase())) missed = true;
      continue;
    }
    seen.add(said.toLowerCase());
    const to = found.i + found.t.length;
    taken.push([found.i, to]);
    at.push({ from: found.i, to, tone });
  }
  if (!at.length) return [{ text: name, tone }];
  // all of them the same: the words between them too
  if (!missed && at.every((x) => x.tone === at[0]!.tone)) return [{ text: name, tone: at[0]!.tone }];
  const out: NamePiece[] = [];
  let end = 0;
  for (const x of at.sort((a, b) => a.from - b.from)) {
    if (x.from > end) out.push({ text: name.slice(end, x.from), tone: null });
    out.push({ text: name.slice(x.from, x.to), tone: x.tone });
    end = x.to;
  }
  if (end < name.length) out.push({ text: name.slice(end), tone: null });
  return out;
}

/** One pick on its line; `odds` '' when it has none. */
export interface DrawnLine {
  pieces: NamePiece[];
  odds: string;
}

export interface RungDraw {
  kind: 'solo' | 'combination' | 'dutch';
  /** The pick, the legs, or the dutch's splits. */
  lines: DrawnLine[];
  /** BT-197: the single legs next to a dutch. */
  singles: DrawnLine[];
  /** The rung's own odds: what the book pays, never the legs multiplied; '' for one pick, whose line says them. */
  total: string;
}

/** A leg only typed so far (BT-241). */
export interface TypedLeg {
  selection: string;
  odds: number | null;
}

const line = (text: string, odds: number | null | undefined, tone: NamePiece['tone']): DrawnLine => ({ pieces: [{ text, tone }], odds: formatOdds(odds) });
const total = (odds: number) => formatOdds(odds, 2);
type Named = { selection: string };
const legText = (l: Named, i: number, names?: NameCasing) => tidyText(l.selection.trim(), names) || `Leg ${i + 1}`;

/** A rung that is there, by its bets: one, or a dutch's splits. */
export function rungDraw(bets: Bet[], names?: NameCasing): RungDraw {
  const b = bets[0]!;
  const text = (x: Bet) => x.betText || betLabel(x);
  if (bets.length > 1) {
    const singles = singlesOf(bets);
    const times = singlesOdds(singles);
    return {
      kind: 'dutch',
      lines: bets.map((x) => {
        const known = knownLegResults(x, bets);
        const own = x.type === 'combination' ? ownIndexes(x, singles) : [];
        const picks = own.length > 1 ? own.map((i) => ({ text: x.legs[i]!.selection, tone: toneOf(known[i]!) })) : [];
        return { pieces: inPieces(tidyText(ownText(text(x), singles), names), picks, toneOf(ownResult(x, bets)), names), odds: times ? formatOdds(x.odds / times, singles.length ? 2 : undefined) : '' };
      }),
      singles: singles.map((l, i) => line(legText(l, i, names), l.odds, toneOf(l.result))),
      total: total(voidedOdds(bets) ?? dutchSummary(bets).combinedOdds),
    };
  }
  if (b.type === 'combination' && b.legs.length > 1) {
    const known = knownLegResults(b, bets);
    return { kind: 'combination', lines: b.legs.map((l: Leg, i) => line(legText(l, i, names), l.odds, toneOf(known[i]!))), singles: [], total: total(b.odds) };
  }
  return { kind: 'solo', lines: [line(tidyText(text(b), names), b.odds, toneOf(b.result))], singles: [], total: '' };
}

/** The rung being typed: `legs` alone, or next to what is on the rung being played already (`on`); `odds`: the whole rung's. */
export function typedDraw(legs: TypedLeg[], odds: number, on: RungDraw | null = null, names?: NameCasing): RungDraw | null {
  if (!legs.length) return on;
  const typed = legs.map((l, i) => line(legText(l, i, names), l.odds, null));
  if (on?.kind === 'dutch') return { ...on, singles: [...on.singles, ...typed], total: total(odds) };
  const lines = [...(on?.lines ?? []), ...typed];
  return lines.length > 1 ? { kind: 'combination', lines, singles: [], total: total(odds) } : { kind: 'solo', lines: [{ ...lines[0]!, odds: formatOdds(odds) }], singles: [], total: '' };
}

/** The app's smallest text. */
export const SMALLEST = 9;

/** The sizes to try for a ladder's words in the chart, largest first: fewer rungs, wider steps, bigger type. `times`: how much larger than on the page the chart is drawn (BT-285). */
export function climbSizes(rungs: number, times = 1): number[] {
  const most = Math.max(SMALLEST, Math.floor(times * Math.min(20, 24 - 2 * rungs)));
  return Array.from({ length: most - SMALLEST + 1 }, (_, i) => most - i);
}
