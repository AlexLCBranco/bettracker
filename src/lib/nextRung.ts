// BT-241: what the rung being typed on the Ladders page would pay: the climb's dotted step and "pays" read this. The next
// rung has its own odds on all that rides; legs typed next to the rung being played (a dutch too, BT-197) are read as the
// save would leave them.

import { formatDate } from './dates';
import { emptyLeg, legsOdds, typedLegs, withLegs, type BetForm, type LegForm } from './form';
import { legsOnRung, rungAfter, type NewLeg } from './ladderLegs';
import { formatOdds, oddsFromText, profitMoney, winReturn } from './money';
import { normalize } from './normalize';
import { ridesOn } from './rollover';
import type { TypedLeg } from './rungDraw';
import type { Bet, Money, PlannedPick } from './types';

export interface RungPays {
  odds: number;
  amount: number;
  money: Money;
  /** BT-280: the legs typed, for the climb's drawing. */
  legs?: TypedLeg[];
}

/** The legs typed so far as one price: the only leg's own, or several multiplied; null while one has none. */
export function rungOdds(rows: LegForm[]): number | null {
  const legs = typedLegs(rows);
  return legs.length === 1 ? oddsFromText(legs[0]!.odds) : legsOdds(legs);
}

/** The form's legs as the climb draws them. */
export const drawnLegs = (rows: LegForm[]): TypedLeg[] => typedLegs(rows).map((l) => ({ selection: l.selection, odds: oddsFromText(l.odds) }));

/** The next rung: all of `stake` on these odds. */
export const nextPays = (stake: number, money: Money, odds: number | null): RungPays | null => (odds != null && odds > 1 && stake > 0 ? { odds, amount: winReturn({ stake, odds, money }), money: profitMoney(money) } : null);

/** The rung being played with these legs on it too (none: as it is), or why it takes no such leg. */
export function playingPays(chain: Bet[], legs: NewLeg[]): { ok: true; after: Bet; pays: RungPays } | { ok: false; error: string } {
  const on = legsOnRung(chain, legs);
  if (!on.ok) return on;
  const after = rungAfter(chain, on.patches);
  const end = ridesOn(after);
  return { ok: true, after, pays: { odds: after.odds, amount: after.result === 'lost' ? 0 : end.amount, money: end.money } };
}

/** The builder's form with its legs changed: the total follows them (one leg too) until the book's price is typed over it. */
export function withRungLegs(f: BetForm, legs: LegForm[], override: boolean): BetForm {
  // a text copied with a bet named its picks: other picks, no text (the bet is named by its legs)
  const said = (rows: LegForm[]) => typedLegs(rows).map((l) => normalize(l.selection)).join('+');
  const next = { ...withLegs(f, legs, true), ...(said(legs) === said(f.legs) ? {} : { betText: '' }) };
  if (override) return next;
  const now = rungOdds(legs);
  if (now != null) return { ...next, odds: String(now) };
  const was = rungOdds(f.legs);
  return { ...next, odds: was != null && oddsFromText(f.odds) === was ? '' : f.odds };
}

/** The builder has leg rows only: a solo copied into it is its first row, with everything it says of its pick. */
export const asRows = (f: BetForm): BetForm =>
  f.type !== 'solo' ? f : { ...f, type: 'combination', part: 'full', timeLeft: '', had: '', minIn: '', league: undefined, spot: undefined, actual: '', overtime: null, copied: undefined, legs: [{ ...emptyLeg(f.sport), game: f.game, market: f.market, selection: f.selection, odds: f.odds, actual: f.actual, part: f.part, timeLeft: f.timeLeft, had: f.had, minIn: f.minIn, league: f.league, spot: f.spot, overtime: f.overtime, copied: f.copied, partHeld: f.partHeld, ...(f.noBrainer ? { noBrainer: true } : {}) }] };

/** What the builder saves, or hands to the window: one leg typed is a solo, as the window would have it; several are the combination they are. */
export function asBetForm(f: BetForm): BetForm {
  const [l, more] = typedLegs(f.legs);
  if (!l || more) return f;
  return { ...f, type: 'solo', sport: l.sport, game: l.game, market: l.market, selection: l.selection, actual: l.actual, part: l.part ?? 'full', timeLeft: l.timeLeft ?? '', had: l.had ?? '', minIn: l.minIn ?? '', league: l.league, spot: l.spot, overtime: l.overtime ?? null, copied: l.copied, partHeld: l.partHeld, resultHeld: f.resultHeld || l.resultHeld, actualHeld: l.actualHeld, noBrainer: !!l.noBrainer, result: f.result === 'pending' ? l.result : f.result, legs: [] };
}

const isPick = (p: PlannedPick) => (l: LegForm) => normalize(l.selection) === normalize(p.selection);

/** The planned picks clicked whose leg is still in the form: they leave the plan with the save. */
export const picksOn = (f: BetForm, picks: PlannedPick[], clicked: readonly string[]) => picks.filter((p) => clicked.includes(p.id) && f.legs.some(isPick(p)));

/** A planned pick on the form as a leg (in the first empty row), or taken off it again. The rung is played when its last pick is. */
export function togglePick(f: BetForm, p: PlannedPick, on: boolean, override: boolean, sport = ''): BetForm {
  if (!on) return withRungLegs(f, f.legs.map((l) => (isPick(p)(l) ? emptyLeg(sport) : l)), override);
  const leg = { ...emptyLeg(sport), selection: p.selection, odds: p.odds == null ? '' : formatOdds(p.odds), ...(p.spot ? { spot: p.spot } : {}) };
  const at = f.legs.findIndex((l) => !typedLegs([l]).length);
  const legs = at < 0 ? [...f.legs, leg] : f.legs.with(at, leg);
  const first = !typedLegs(f.legs).length;
  const iso = (d: string) => d.split('/').reverse().join('-');
  const day = p.date && (first || p.date > iso(f.gameDate)) ? { gameDate: formatDate(p.date) } : {};
  return { ...withRungLegs(f, legs, override), ...day };
}
