// BT-168: a row with lines under it (a dutch's splits, a rollover's bets, a ladder's rungs, a combination's legs) can be
// folded to its main line. Data only: src/components/useFolds.ts keeps it, BetTable draws it.

import { rowKey, type BetRow } from './dutch';
import { chainLegs, isLadder } from './rollover';
import { earlierKey, inEarlier } from './rungsShown';
import { onlyBet } from './shotRow';
import type { Bet } from './types';

export interface Folds {
  /** The "Hide legs" box: every row is folded, `opened` are the ones opened by their own arrow since. */
  hide: boolean;
  opened: string[];
  /** With the box off: the rows whose arrow was clicked away from how they start. */
  flipped: string[];
  /** BT-200: the Ladders page's own box, "Hide splits". */
  ladders: { hide: boolean; opened: string[] };
}

/** The box a page has: "Hide legs" (true), the Ladders page's "Hide splits", or none. */
export type FoldBox = boolean | 'ladders';

export const NO_FOLDS: Folds = { hide: false, opened: [], flipped: [], ladders: { hide: false, opened: [] } };

const boxOf = (f: Folds, box: FoldBox) => (box === 'ladders' ? f.ladders : box ? f : null);
export const isHidden = (f: Folds, box: FoldBox = true) => !!boxOf(f, box)?.hide;

/** Older clicks are forgotten past this many rows. */
const KEPT = 500;

/** The key a row folds by; null for one with nothing under it. A rollover with one bet is that bet's row (BT-148). */
export function foldKey(r: BetRow): string | null {
  if (r.kind === 'bet') return r.bet.type === 'combination' ? rowKey(r) : null;
  const only = r.kind === 'rollover' ? onlyBet(r.bets) : null;
  return only ? foldKey({ kind: 'bet', bet: only }) : rowKey(r);
}

/** Whether a row shows its lines. `starts`: how it is before any click (a dutch or rollover open, a combination closed). `box`: the page's; false for a row no box folds (a ladder itself: its rungs stay in view, BT-200). */
export const isUnfolded = (f: Folds, key: string, starts: boolean, box: FoldBox = true) => (isHidden(f, box) ? boxOf(f, box)!.opened.includes(key) : f.flipped.includes(key) !== starts);

const flip = (keys: string[], key: string) => (keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key].slice(-KEPT));

/** A click on a row's arrow. */
export const flipFold = (f: Folds, key: string, box: FoldBox = true): Folds =>
  !isHidden(f, box) ? { ...f, flipped: flip(f.flipped, key) } : box === 'ladders' ? { ...f, ladders: { hide: true, opened: flip(f.ladders.opened, key) } } : { ...f, opened: flip(f.opened, key) };

/** BT-269: a link lands on this bet of a ladder: whatever hides its row is opened. */
export function openTo(f: Folds, chain: Bet[], betId: string, box: FoldBox = true): Folds {
  const b = chain.find((x) => x.id === betId);
  if (!b?.rolloverId || !isLadder(chain)) return f;
  const open = (x: Folds, key: string, starts: boolean, by: FoldBox) => (isUnfolded(x, key, starts, by) ? x : flipFold(x, key, by));
  let out = open(f, `rollover:${b.rolloverId}`, true, false);
  if (inEarlier(chain, betId)) out = open(out, earlierKey(b.rolloverId), false, false);
  return chainLegs(chain).some((l) => l.length > 1 && l.includes(b)) ? open(out, `dutch:${b.dutchId}`, true, box) : out;
}

/** The box ticked folds every row; unticked, each row is as its own arrow left it. */
export const hideAll = (f: Folds, hide: boolean, box: FoldBox = true): Folds => (box === 'ladders' ? { ...f, ladders: { hide, opened: [] } } : { ...f, hide, opened: [] });

/** What the browser kept; anything unreadable is no folds. */
export function readFolds(text: string | null | undefined): Folds {
  try {
    const x = JSON.parse(text ?? 'null') as Partial<Folds> | null;
    const list = (v: unknown) => (Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string') : []);
    return x ? { hide: x.hide === true, opened: list(x.opened), flipped: list(x.flipped), ladders: { hide: x.ladders?.hide === true, opened: list(x.ladders?.opened) } } : NO_FOLDS;
  } catch {
    return NO_FOLDS;
  }
}
