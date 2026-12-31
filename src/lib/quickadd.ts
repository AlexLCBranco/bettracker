// Quick-add line: "150 @2.10 lakers ml". First standalone number = stake, "@number" = odds, the rest = bet text.
// Rule-based only. Comma or dot decimals. Odds in any format (BT-16): "@-114", "@+220", "@5/2", "@1,3", always stored as decimal.

import { oddsFromText } from './money';
import type { BetType, Money } from './types';
import { hadMark } from './had';
import { cutPartEnding, type GamePart } from './part';

/** BT-35: a ladder asked for on the quick-add line, with its optional goal. */
export interface QuickLadder {
  goalRungs: number | null;
  goalAmount: number | null;
}

/** `units`: the stake was typed in units ("1,5u", BT-38): `stake` is that number of units, not money yet. */
export type QuickAdd =
  | { ok: true; stake: number; odds: number; betText: string; money?: Money; ladder?: QuickLadder; units?: true; noBrainer?: true; bankOnWin?: true; tvGame?: true; special?: true; part?: GamePart; timeLeft?: string; had?: number; scoreIn?: string; minIn?: number }
  | { ok: false; stake: number | null; odds: number | null; betText: string; reason: string; money?: Money; ladder?: QuickLadder; units?: true; noBrainer?: true; bankOnWin?: true; tvGame?: true; special?: true; part?: GamePart; timeLeft?: string; had?: number; scoreIn?: string; minIn?: number };

const NUM = String.raw`\d+(?:[.,]\d+)?`;
/** An odds token after "@": decimal, signed (American / Indonesian / Malay), fractional or a percentage. */
const ODDS = String.raw`[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:\/\d+(?:[.,]\d+)?)?%?`;

export function parseQuickAdd(line: string): QuickAdd {
  let rest = line.trim();
  let odds: number | null = null;
  const oddsMatch = new RegExp(String.raw`(^|\s)@\s*(${ODDS})(?=\s|$)`).exec(rest);
  if (oddsMatch) {
    odds = oddsFromText(oddsMatch[2]!) ?? 0;
    rest = (rest.slice(0, oddsMatch.index) + ' ' + rest.slice(oddsMatch.index + oddsMatch[0].length)).trim();
  }
  // BT-94: an ending "@2h" / "@4q" / "@more 5 min left in 3q" sets the part of the game (cut before the stake is read:
  // the time left has numbers in it)
  let part: { part: GamePart; timeLeft: string; had?: number; scoreIn?: string; minIn?: number } | undefined;
  const cut = cutPartEnding(rest);
  if (cut) {
    part = { part: cut.part, timeLeft: cut.timeLeft, ...hadMark(cut.had, cut.minIn, cut.scoreIn) };
    rest = cut.text;
  }
  // BT-35: "ladder" makes the bet rung 1 of a new ladder; "ladder:1600" or "ladder:R$1600" with that amount as its goal
  let ladder: QuickLadder | undefined;
  const lad = /(^|\s)ladder(?::(R\$|\$)?(\d+(?:[.,]\d+)?))?(?=\s|$)/i.exec(rest);
  if (lad) {
    const v = lad[3] ? Number(lad[3].replace(',', '.')) : null;
    ladder = { goalRungs: null, goalAmount: v || null };
    rest = (rest.slice(0, lad.index) + ' ' + rest.slice(lad.index + lad[0].length)).trim();
  }
  // BT-44: "#nb" (at the end of the line) marks the bet as a no brainer
  let noBrainer = false;
  const nb = /(^|\s)#nb(?=\s|$)/i.exec(rest);
  if (nb) {
    noBrainer = true;
    rest = (rest.slice(0, nb.index) + ' ' + rest.slice(nb.index + nb[0].length)).trim();
  }
  // BT-120: "#tv" ticks "TV game", "#special" ticks "Special game" (its occasions are picked in the list or the form)
  let tvGame = false;
  const tv = /(^|\s)#tv(?=\s|$)/i.exec(rest);
  if (tv) {
    tvGame = true;
    rest = (rest.slice(0, tv.index) + ' ' + rest.slice(tv.index + tv[0].length)).trim();
  }
  let special = false;
  const sp = /(^|\s)#special(?=\s|$)/i.exec(rest);
  if (sp) {
    special = true;
    rest = (rest.slice(0, sp.index) + ' ' + rest.slice(sp.index + sp[0].length)).trim();
  }
  // BT-87: "#bank" sets "Bank it if it wins"
  let bankOnWin = false;
  const bk = /(^|\s)#bank(?=\s|$)/i.exec(rest);
  if (bk) {
    bankOnWin = true;
    rest = (rest.slice(0, bk.index) + ' ' + rest.slice(bk.index + bk[0].length)).trim();
  }
  const tokens = rest.split(/\s+/).filter(Boolean);
  let stake: number | null = null;
  // "H$150" = hypothetical money (BT-14), "B$150" = bonus (BT-33), "R$150" = real; no prefix = the last-used money
  let money: Money | undefined;
  // BT-38: "1u", "0,5u", "H$2u": a stake in units
  let units = false;
  const stakeIdx = tokens.findIndex((t) => new RegExp(String.raw`^(?:[RHB]\$)?${NUM}u?$`, 'i').test(t));
  if (stakeIdx >= 0) {
    let t = tokens[stakeIdx]!;
    if (/u$/i.test(t)) {
      units = true;
      t = t.slice(0, -1);
    }
    if (/^H\$/i.test(t)) money = 'hypothetical';
    else if (/^B\$/i.test(t)) money = 'bonus';
    else if (/^R\$/i.test(t)) money = 'real';
    stake = Number(t.replace(/^[RHB]\$/i, '').replace(',', '.'));
    tokens.splice(stakeIdx, 1);
  }
  const betText = tokens.join(' ');
  const m = {
    // BT-120
    ...(tvGame ? { tvGame: true as const } : {}),
    ...(special ? { special: true as const } : {}), ...(money ? { money } : {}), ...(ladder ? { ladder } : {}), ...(units ? { units: true as const } : {}), ...(noBrainer ? { noBrainer: true as const } : {}), ...(bankOnWin ? { bankOnWin: true as const } : {}), ...(part ? part : {}) };
  if (stake == null || !(stake > 0)) return { ok: false, stake: stake && stake > 0 ? stake : null, odds, betText, reason: 'No stake found', ...m };
  if (odds == null) return { ok: false, stake, odds: null, betText, reason: 'No @odds found', ...m };
  if (!(odds > 1)) return { ok: false, stake, odds: null, betText, reason: 'Odds must be above 1', ...m };
  return { ok: true, stake, odds, betText, ...m };
}

/** Splits a line into its leading numbers part ("150 @2.10 ") and the text being typed, for autocomplete. */
export function splitQuickAddText(line: string): { prefix: string; text: string } {
  const tokens = line.match(/\S+\s*/g) ?? [];
  let i = 0;
  while (i < tokens.length && new RegExp(String.raw`^(?:[RHB]\$)?${NUM}u?\s*$|^@\s*(?:${ODDS})?\s*$`, 'i').test(tokens[i]!)) i++;
  return { prefix: tokens.slice(0, i).join(''), text: tokens.slice(i).join('') };
}

/**
 * BT-17: a quick-add line is a solo bet, unless its text joins two or more selections with " + " ("lakers ml +
 * celtics -5"): then a combination with those legs. Never a combination without legs.
 */
export function quickAddLegs(betText: string): string[] | null {
  const parts = betText.split(/\s+\+\s+/).map((s) => s.trim()).filter(Boolean);
  return parts.length >= 2 ? parts : null;
}

/**
 * A "combination" with fewer than 2 legs is really a solo bet (owner, 2026-11-23: "Jokic 6 4Q pts" saved as a
 * Combo with no legs). The one exception: no legs but a bet text joining 2+ selections with " + ", a combination
 * whose legs were not entered.
 */
export const isReallySolo = (type: BetType, legs: unknown[], betText: string) => type === 'combination' && legs.length < 2 && (legs.length === 1 || !quickAddLegs(betText));
