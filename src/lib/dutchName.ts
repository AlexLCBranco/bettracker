// BT-84: a dutch's name, written from its splits' own text ("Jenkins 30 pts or 6 ast"), unless one was typed for it.
// BT-85 reads the same player rule for the dutch's type.

import { betLabel } from './dutch';
import { chainLegs } from './rollover';
import { DUTCH_TYPE_LABEL, type DutchNote, type DutchNotes, type DutchType } from './dutchNotes';
import { tidyText, type NameCasing } from './tidy';
import type { Bet } from './types';

/** The parts of one split: a combination's legs, else its text cut at " + ". */
function partsOf(b: Bet): string[] {
  const legs = b.type === 'combination' ? b.legs.map((l) => l.selection.trim()).filter(Boolean) : [];
  const parts = legs.length >= 2 ? legs : (b.betText || betLabel(b)).split(/\s+\+\s+/);
  return parts.map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

const key = (s: string) => s.toLowerCase();

/** Words that end a player's name: a line ("over", "o25.5"), a number, a stat unit. */
const STOP = /^(over|under|o|u|o\/u|ou|pts|reb|rebs|ast|asts|stl|stls|blk|blks|tov|pra|3pm|sog|ml|to|and|or|[+-]?\d.*|[ou]\d.*)$/i;
const MAX_NAME_WORDS = 4;

/**
 * The player a split's text is about, and the rest of it: "Jenkins 30 pts" → ["Jenkins", "30 pts"]. Null when the
 * text does not start with a name followed by something else ("Celtics W", "30 pts Jenkins").
 */
export function playerOf(text: string): { player: string; rest: string } | null {
  const words = text.trim().split(/\s+/).filter(Boolean);
  let i = 0;
  while (i < words.length && !STOP.test(words[i]!) && /^[\p{L}][\p{L}'.-]*$/u.test(words[i]!)) i++;
  if (i === 0 || i > MAX_NAME_WORDS || i === words.length) return null;
  // a name stops at a word that is neither a name nor a line ("Jenkins (inj) 30") : not a player text
  if (!STOP.test(words[i]!)) return null;
  return { player: words.slice(0, i).join(' '), rest: words.slice(i).join(' ') };
}

export interface DutchSplitTexts {
  /** Each split's own text, without the legs every split shares. */
  own: string[];
  /** The legs every split shares, said once. */
  shared: string[];
  /** The one player every split is about; null when they differ or one is not about a player. */
  player: string | null;
  /** Each split's text after the player's name (when `player` is set). */
  rests: string[];
}

/** What the splits say, taken apart for the name (BT-84) and the type (BT-85). */
export function splitTexts(bets: Bet[], names: NameCasing = new Map()): DutchSplitTexts {
  const parts = bets.map((b) => partsOf(b).map((p) => tidyText(p, names)));
  const sets = parts.map((p) => new Set(p.map(key)));
  const shared = bets.length >= 2 ? (parts[0] ?? []).filter((p, i, a) => a.findIndex((q) => key(q) === key(p)) === i && sets.every((s) => s.has(key(p)))) : [];
  const sharedKeys = new Set(shared.map(key));
  let own = parts.map((p) => p.filter((x) => !sharedKeys.has(key(x))).join(' + '));
  let sharedOut = shared;
  // a split that is only the shared legs: no part to tell it apart, so nothing is taken out
  if (own.some((o) => !o)) {
    own = parts.map((p) => p.join(' + '));
    sharedOut = [];
  }
  const players = own.map(playerOf);
  const first = players[0];
  const same = bets.length >= 2 && !!first && players.every((p) => p && key(p.player) === key(first.player));
  return { own, shared: sharedOut, player: same ? first!.player : null, rests: same ? players.map((p) => p!.rest) : [] };
}

/** The name written from the splits: "Jenkins 30 pts or 6 ast", "Jenkins 30 pts / Cunningham 8 ast", "... + Celtics W". */
export function autoDutchName(bets: Bet[], names: NameCasing = new Map()): string {
  if (!bets.length) return 'Dutch';
  const t = splitTexts(bets, names);
  const body = t.player ? `${t.player} ${t.rests.join(' or ')}` : t.own.join(' / ');
  return (t.shared.length ? `${body} + ${t.shared.join(' + ')}` : body) || `Dutch ×${bets.length}`;
}

/** The dutch's title wherever it is shown: the name typed for it, else the one written from its splits. */
export const dutchName = (note: DutchNote | undefined, bets: Bet[], names: NameCasing = new Map()): string => note?.name?.trim() || autoDutchName(bets, names);

/** What to save when a name is typed on the row: null (back to the automatic name) when it is empty or the same. */
export function typedDutchName(typed: string, bets: Bet[], names: NameCasing = new Map()): string | null {
  const t = typed.replace(/\s+/g, ' ').trim();
  return !t || t === autoDutchName(bets, names) ? null : t;
}

/** BT-85: the type its splits give: "single" when every split is about the same player (the name's rule), else "multi". */
export const autoDutchType = (bets: Bet[]): DutchType => (splitTexts(bets).player ? 'single' : 'multi');

/** BT-85: the dutch's type: the one set by hand, else the one its splits give. Never none. */
export const dutchType = (note: DutchNote | undefined, bets: Bet[]): DutchType => note?.type ?? autoDutchType(bets);

/** BT-85: the type of each dutch among the bets, by dutch id. */
export function dutchTypes(bets: Bet[], notes: DutchNotes = {}): Map<string, DutchType> {
  const groups = new Map<string, Bet[]>();
  for (const b of bets) if (b.dutchId) groups.set(b.dutchId, [...(groups.get(b.dutchId) ?? []), b]);
  return new Map([...groups].map(([id, g]) => [id, dutchType(notes[id], g)]));
}

/**
 * Dutch-ish: its splits do not pay the same (stake × odds). An exact dutch's returns differ only by rounding: at most
 * one money unit of stake at the highest odds, or 1% of the smallest return, whichever is more. Trae 1000 @ 3.40 and
 * Davis 1000 @ 3.50 pay 3400 and 3500: dutch-ish.
 */
export function isDutchIsh(bets: Pick<Bet, 'stake' | 'odds'>[]): boolean {
  if (bets.length < 2) return false;
  const pays = bets.map((b) => b.stake * b.odds);
  const lo = Math.min(...pays);
  const room = Math.max(Math.max(...bets.map((b) => b.odds)), lo * 0.01);
  return Math.max(...pays) - lo > room + 1e-9;
}

/** The word a dutch's tag starts with: "Dutch", or "Dutch-ish" when its splits do not pay the same. */
export const dutchWord = (ish: boolean) => (ish ? 'Dutch-ish' : 'Dutch');

/** BT-88: the tag at the start of a dutch's row and card: "Dutch · Single player", "Dutch · Multi player", or "Dutch" with no type ("Dutch-ish" when `ish`). */
export const dutchTag = (type: DutchType | null | undefined, ish = false): string => (type ? `${dutchWord(ish)} · ${DUTCH_TYPE_LABEL[type]}` : dutchWord(ish));

/**
 * BT-89: a rollover's name: its bets in order joined by " + " ("Celtics W + Jokic 10 ast"), a dutch placed as a leg
 * said by its name; a name typed for the rollover wins. Never cut: the row wraps it.
 */
export function rolloverName(note: DutchNote | undefined, bets: Bet[], dutchNotes: DutchNotes = {}, names: NameCasing = new Map()): string {
  const typed = note?.name?.trim();
  if (typed) return typed;
  return rungNames(bets, dutchNotes, names).join(' + ');
}

/** A chain's legs (a ladder's rungs) by name: a dutch by its own, a bet by its text. */
export const rungNames = (bets: Bet[], dutchNotes: DutchNotes = {}, names: NameCasing = new Map()): string[] =>
  chainLegs(bets).map((leg) => (leg.length > 1 && leg[0]!.dutchId ? dutchName(dutchNotes[leg[0]!.dutchId], leg, names) : tidyText(leg[0]!.betText || betLabel(leg[0]!), names)));
