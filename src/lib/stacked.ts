// BT-339: more than one no brainer on the same player or team, stat, game and part of the game. Same number too, on
// `DOUBLE_FROM` bets or more (BT-363): a "DOUBLE NO BRAINER"; another number, both still open: "STACKED". What is asked before
// one more is saved, and the words on the rows, both worked out from the bets each time, never saved. What a pick is on:
// `readPick` (src/lib/samePick.ts).
//
// What counts as a bet there (`holderOf`): a dutch, a rollover or a ladder is one however many of its bets hold the pick; the
// two of a "×2" (BT-212) are two. A "More" bet from another moment is another pick, by `readPick`'s own rule.

import { sidesOf } from './bigSwings';
import { formatMoney } from './money';
import { normalize } from './normalize';
import { partTag } from './part';
import { readPick, resultOf, sameNight, type PickBet, type ReadPick } from './samePick';
import type { SameNames } from './sameNames';
import { tidyText, type NameCasing } from './tidy';
import type { Bet } from './types';
import { asUnitBets, formatUnits } from './units';

export const DOUBLE = 'Double no brainer';
export const STACKED = 'Stacked';
/** BT-363: on this many bets a pick is a double no brainer (owner, 2027-01-01). */
export const DOUBLE_FROM = 4;

/** The bets logged with one save as one idea: a dutch, two identical bets (or dutches), or the bet alone. By bet id. */
export function loggedAs(bets: Bet[]): (b: Bet) => string {
  const dutch = new Map<string, string>();
  for (const b of bets) if (b.dutchId && b.pair && !(dutch.get(b.dutchId)! <= b.pair.id)) dutch.set(b.dutchId, b.pair.id);
  return (b) => (b.dutchId ? (dutch.get(b.dutchId) ?? b.dutchId) : (b.pair?.id ?? b.id));
}

interface Found {
  bet: Bet;
  leg: string;
  pick: ReadPick;
  open: boolean;
  /** The bet it is in, a dutch as one. */
  own: string;
}

const ownOf = (b: { id?: string; dutchId: string | null }) => b.dutchId ?? b.id ?? '';

/** BT-363: the bet a pick is counted in: a rollover or a dutch as one. */
const holderOf = (b: { id?: string; dutchId: string | null; rolloverId?: string | null }) => b.rolloverId ?? ownOf(b);
/** BT-340: one saved when the other had won already is a pick of its own (AGAIN). */
const apart = (a: Bet, b: Bet) => !!a.again?.includes(b.id) || !!b.again?.includes(a.id);

/** Every no brainer pick of these bets that says what it is on. */
function noBrainers(bets: Bet[], teams: Map<string, string>, same: SameNames): Found[] {
  const dutches = new Set(bets.flatMap((b) => (b.dutchId && b.noBrainer ? [b.dutchId] : [])));
  let sides: Set<string> | null = null;
  return bets.flatMap((bet) => {
    const whole = bet.noBrainer || (!!bet.dutchId && dutches.has(bet.dutchId));
    if (!whole && !bet.legs.some((l) => l.noBrainer)) return [];
    sides ??= sidesOf(bets);
    return bet.legs.flatMap((l) => {
      const pick = whole || l.noBrainer ? readPick(bet, l, teams, sides!, same) : null;
      return pick ? [{ bet, leg: l.id, pick, open: bet.result === 'pending' && resultOf(bet, l) === 'pending', own: ownOf(bet) }] : [];
    });
  });
}

/** The words beside NO BRAINER, by the leg each is about. */
export function stackMarks(bets: Bet[], teams: Map<string, string>, same: SameNames = {}): Map<string, string[]> {
  const on = new Map<string, Found[]>();
  for (const f of noBrainers(bets, teams, same)) on.set(f.pick.on, [...(on.get(f.pick.on) ?? []), f]);
  const out = new Map<string, string[]>();
  for (const group of on.values()) {
    if (group.length < 2) continue;
    for (const f of group) {
      const near = group.filter((o) => sameNight(o.pick, f.pick) && !apart(o.bet, f.bet));
      const marks = [
        ...(new Set(near.flatMap((o) => (o.pick.key === f.pick.key ? [holderOf(o.bet)] : []))).size >= DOUBLE_FROM ? [DOUBLE] : []),
        ...(f.open && near.some((o) => o.open && o.own !== f.own && o.pick.key !== f.pick.key) ? [STACKED] : []),
      ];
      if (marks.length) out.set(f.leg, marks);
    }
  }
  return out;
}

/** "Maxey 2 4q pts", with its part of the game when the words do not say it. */
export function pickName(b: PickBet, l: PickBet['legs'][number], names?: NameCasing): string {
  const solo = b.type === 'solo';
  const text = tidyText((solo && !l.selection.trim() ? b.betText : l.selection).trim(), names);
  const tag = partTag(solo ? b.part : l.part, solo ? b.timeLeft : l.timeLeft);
  return tag && !normalize(text).includes(normalize(tag)) ? `${text} · ${tag}` : text;
}

/** "2u", or in money when a bet has no unit size; each kind of money apart. */
function stakes(bets: Bet[]): string {
  const kinds = [...new Set(bets.map((b) => b.money))];
  return kinds
    .map((money) => {
      const mine = bets.filter((b) => b.money === money);
      const u = asUnitBets(mine);
      const sum = (g: Bet[]) => g.reduce((s, b) => s + b.stake, 0);
      return u ? formatUnits(sum(u.bets) / u.per) : formatMoney(sum(mine), money);
    })
    .join(' + ');
}

/**
 * What to say before these are saved: a line per no brainer already open on another number of the same thing, and one when
 * the save takes a pick to `DOUBLE_FROM` bets or more; none when there is nothing to ask. `without`: bets that are not there
 * any more after the save, or that it is an edit of. `times`: how many of each the save makes (a "×2", a copy on each shot).
 */
export function stackWarnings(inputs: (PickBet & { noBrainer: boolean; dutchId: string | null })[], bets: Bet[], teams: Map<string, string>, same: SameNames = {}, names?: NameCasing, without: ReadonlySet<string> = new Set(), times = 1): string[] {
  if (!inputs.some((b) => b.noBrainer || b.legs.some((l) => l.noBrainer))) return [];
  // one cashed out is a bet on the pick too, while the others are open
  const there = noBrainers(bets, teams, same).filter((f) => (f.open || f.bet.result === 'cash-out') && !without.has(f.bet.id));
  const sides = sidesOf([...bets, ...inputs]);
  const out = new Map<string, string>();
  const made = inputs.flatMap((b, i) => b.legs.flatMap((l) => (b.noBrainer || l.noBrainer ? [{ b, l, own: b.dutchId ?? String(i), pick: readPick(b, l, teams, sides, same) }] : [])));
  for (const { b, l, pick } of made) {
    if (!pick) continue;
    const lines = new Map<string, Found[]>();
    for (const f of there) if (f.pick.on === pick.on && (f.open || f.pick.key === pick.key) && sameNight(f.pick, pick)) lines.set(f.pick.key, [...(lines.get(f.pick.key) ?? []), f]);
    const more = new Set(made.flatMap((m) => (m.pick?.key === pick.key ? [m.own] : []))).size * times;
    if (more >= DOUBLE_FROM && !lines.has(pick.key)) out.set(pick.key, `This puts ${more} no brainers on ${pickName(b, l, names)}.`);
    for (const [key, on] of lines) {
      const same = key === pick.key;
      const n = new Set(on.map((f) => (same ? holderOf(f.bet) : f.own))).size;
      const first = on[0]!;
      const have = `You already have ${n} no ${n === 1 ? 'brainer' : 'brainers'} on ${pickName(first.bet, first.bet.legs.find((x) => x.id === first.leg)!, names)}`;
      if (same) {
        if (n + more < DOUBLE_FROM) continue;
        const whole = bets.filter((x) => on.some((f) => f.own === ownOf(x)));
        out.set(key, `${have} (${stakes(whole)}).`);
        continue;
      }
      // the easier of the two: when it misses, so does the other
      const [a, z] = [pick.line ?? 0, first.pick.line ?? 0];
      const mine = pick.under ? a >= z : a <= z;
      const easy = mine ? pickName(b, l, names) : pickName(first.bet, first.bet.legs.find((x) => x.id === first.leg)!, names);
      const number = !pick.under && !pick.on.includes('"result"') ? `${tidyText(pick.who, names)} misses ${mine ? a : z}` : `${easy} misses`;
      out.set(`${key}|${pick.key}`, `${have}. If ${number}, both lose.`);
    }
  }
  return [...out.values()];
}
