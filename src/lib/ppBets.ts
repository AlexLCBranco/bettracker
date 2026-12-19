// BT-136: real bets logged from a PP batch's legs. The form is filled from what is ticked; the bet keeps a link to the
// legs (`Bet.source`, src/lib/betSource.ts) and the batch is never changed by it. Results stay separate: a result set on
// one side is only ever OFFERED to the other, worked out here from how the two are now.

import type { BetSource, PPLegRef, PPLegsSource } from './betSource';
import { formatDate } from './dates';
import { legsOdds, type BetForm } from './form';
import { formatOdds } from './money';
import { normalize } from './normalize';
import { withVoidParts, type PPBatch, type PPLeg, type PPLegResult } from './pp';
import { beforeOf, betResultChanges, legResultChanges, type SettleChange } from './settle';
import type { Bet, Leg, Result } from './types';

/** What can be ticked: a leg, or one part of a combo. A whole combo is every part that still counts. */
export interface Pick1 {
  leg: string;
  part?: number;
}

export const pickKey = (p: Pick1) => (p.part == null ? p.leg : `${p.leg}#${p.part}`);

/** What ticking a whole leg ticks; nothing once it is settled (or every part is void). */
export function legPicks(l: Pick<PPLeg, 'id' | 'result' | 'parts'>): Pick1[] {
  if (l.result !== 'pending') return [];
  if (!l.parts.length) return [{ leg: l.id }];
  return l.parts.flatMap((x, i) => (x.void ? [] : [{ leg: l.id, part: i }]));
}

interface Chosen {
  sport: string;
  date: string;
  game: string;
  market: string;
  selection: string;
  odds: number;
  from: Pick1[];
  of: string[];
}

const either = (a: string, b: string) => !a.trim() || !b.trim() || normalize(a) === normalize(b);
const sel = (l: { game: string; selection: string }) => `${normalize(l.game).replace(/\s+/g, ' ')}|${normalize(l.selection)}`;
/** The same bet picked twice (Barcelona 3G is in three combos): same game and selection, and nothing that tells the two apart. */
const same = (a: Omit<Chosen, 'from' | 'of' | 'odds'>, b: Omit<Chosen, 'from' | 'of' | 'odds'>) =>
  sel(a) === sel(b) && either(a.market, b.market) && either(a.sport, b.sport) && either(a.date, b.date);

/** The bet's text on the Bets page: "Kane 2+", "Kane 2+ + LeBron 30+". */
export const legsText = (legs: { selection: string }[]) => legs.map((l) => l.selection.trim()).filter(Boolean).join(' + ');

export interface FilledBet {
  prefill: Partial<BetForm>;
  source: PPLegsSource;
  /** The bet's legs (the same selection twice is one). */
  legs: number;
  odds: number;
  /** The legs' odds multiplied: no price of the book's for it. */
  estimated: boolean;
}

/**
 * The bet form filled from the picks, in the legs' order as given (`legs`: the batch's, or one PP's at its own prices).
 * Null when nothing pending is picked. Stake and money are left to the form: never the batch's.
 */
export function betFromLegs(batch: Pick<PPBatch, 'id' | 'book'>, legs: PPLeg[], picks: Pick1[]): FilledBet | null {
  const want = new Set(picks.map(pickKey));
  const chosen: Chosen[] = [];
  const used: PPLeg[] = [];
  for (const l of legs) {
    const mine = legPicks(l).filter((p) => want.has(pickKey(p)));
    if (mine.length) used.push(l);
    for (const p of mine) {
      const x = p.part == null ? { ...l, date: '' } : l.parts[p.part]!;
      const c: Chosen = { sport: x.sport, date: x.date, game: x.game, market: x.market, selection: x.selection, odds: x.odds, from: [p], of: [x.selection] };
      const twin = c.selection.trim() ? chosen.find((y) => same(y, c)) : undefined;
      if (!twin) {
        chosen.push(c);
        continue;
      }
      twin.from.push(p);
      twin.of.push(x.selection);
      for (const k of ['sport', 'date', 'market'] as const) twin[k] ||= c[k];
    }
  }
  if (!chosen.length) return null;

  const one = used.length === 1 ? used[0]! : null;
  // one whole combo (what still counts of it): the book's price for it, not its parts multiplied
  const combo = one && one.parts.length && legPicks(one).every((p) => want.has(pickKey(p))) ? one : null;
  const betLegs = chosen.map((c) => ({ sport: c.sport, game: c.game, market: c.market, selection: c.selection, odds: formatOdds(c.odds), result: 'pending' as const, actual: '' }));
  const odds = combo?.odds ?? (chosen.length === 1 ? chosen[0]!.odds : legsOdds(betLegs)!);
  const dates = chosen.map((c) => c.date).filter(Boolean).sort();
  const notes = used.filter((l) => l.note.trim());
  const solo = chosen.length === 1 ? chosen[0]! : null;
  return {
    prefill: {
      type: solo ? 'solo' : 'combination',
      ...(solo ? { sport: solo.sport, game: solo.game, market: solo.market, selection: solo.selection, legs: [] } : { sport: '', game: '', market: '', selection: '', legs: betLegs }),
      odds: formatOdds(odds),
      betText: legsText(chosen),
      book: batch.book,
      preAnalysis: used.length === 1 ? (notes[0]?.note ?? '') : notes.map((l) => `${l.selection}: ${l.note}`).join('\n'),
      ...(dates.length ? { gameDate: formatDate(dates[0]!) } : {}),
    },
    source: {
      kind: 'pp-legs',
      batch: batch.id,
      count: chosen.length,
      refs: chosen.flatMap((c, at) => c.from.map((p, i): PPLegRef => ({ leg: p.leg, ...(p.part != null ? { part: p.part, of: c.of[i]! } : {}), at, text: c.selection }))),
    },
    legs: chosen.length,
    odds,
    estimated: !combo && chosen.length > 1,
  };
}

/** Two legs of one bet from the same game: the book prices them together, so the odds multiplied are only a guess. */
export const sharesGame = (games: string[]) => {
  const g = games.map((x) => normalize(x).replace(/\s+/g, ' ')).filter(Boolean);
  return new Set(g).size < g.length;
};

// ---- the link ----

type BetLeg = Pick<Leg, 'selection'>;

/**
 * The bet's leg each ref is on now (its index, or null: taken off the bet). By its selection, where it was first; a leg
 * whose text was changed is the one in the same place while the bet still has as many legs and no other ref has it.
 */
export function refLegs(source: PPLegsSource, legs: BetLeg[]): (number | null)[] {
  const is = (i: number, r: PPLegRef) => !!legs[i] && normalize(legs[i]!.selection) === normalize(r.text);
  const named = source.refs.map((r) => {
    if (is(r.at, r)) return r.at;
    const i = legs.findIndex((_, j) => is(j, r));
    return i < 0 ? null : i;
  });
  const taken = new Set(named);
  return source.refs.map((r, i) => named[i] ?? (legs.length === source.count && legs[r.at] && !taken.has(r.at) ? r.at : null));
}

/** The link a bet is saved with: its legs as they left the form. Null when none of the picked legs is on it any more. */
export function settleSource(source: BetSource, legs: BetLeg[]): BetSource | null {
  const at = refLegs(source, legs);
  const refs = source.refs.flatMap((r, i) => (at[i] == null ? [] : [{ ...r, at: at[i]!, text: legs[at[i]!]!.selection }]));
  return refs.length ? { ...source, count: legs.length, refs } : null;
}

/** The part of the leg a ref is on: 'leg' = the whole leg, null = that part is gone. */
function refPart(r: PPLegRef, l: Pick<PPLeg, 'parts'>): number | 'leg' | null {
  if (r.part == null) return 'leg';
  const is = (x: PPLeg['parts'][number] | undefined) => !!x && normalize(x.selection) === normalize(r.of ?? '');
  if (is(l.parts[r.part])) return r.part;
  const i = l.parts.findIndex(is);
  return i < 0 ? null : i;
}

/** One PP leg on one bet: which of its parts ('leg' = all of it) is on which of the bet's legs. */
interface OnBet {
  part: number | 'leg';
  at: number;
}
function onBet(bet: Pick<Bet, 'source' | 'legs'>, batchId: string, leg: Pick<PPLeg, 'id' | 'parts'>): OnBet[] {
  const s = bet.source;
  if (s?.kind !== 'pp-legs' || s.batch !== batchId || !s.refs.some((r) => r.leg === leg.id)) return [];
  const at = refLegs(s, bet.legs);
  return s.refs.flatMap((r, i) => {
    const part = r.leg === leg.id ? refPart(r, leg) : null;
    return part == null || at[i] == null ? [] : [{ part, at: at[i]! }];
  });
}

export interface LegBet {
  bet: Bet;
  /** The combo's parts on it, when not all that count are. */
  parts: string[];
}

/** The bets logged from a leg, oldest first. */
export function betsOnLeg(bets: Bet[], batchId: string, leg: PPLeg): LegBet[] {
  return bets
    .flatMap((bet) => {
      const on = onBet(bet, batchId, leg);
      if (!on.length) return [];
      const has = new Set(on.map((x) => x.part));
      const all = has.has('leg') || leg.parts.every((x, i) => x.void || has.has(i));
      return [{ bet, parts: all ? [] : leg.parts.filter((_, i) => has.has(i)).map((x) => x.selection) }];
    })
    .sort((a, b) => (a.bet.createdAt < b.bet.createdAt ? -1 : 1));
}

/** Open bets already logged from the same legs of that batch, or from another leg of it with the same selection. `legs`: the new bet's, as the form has them. */
export function openBetsFrom(bets: Bet[], source: BetSource, legs: Pick<Leg, 'game' | 'selection'>[]): Bet[] {
  const mine = refLegs(source, legs);
  const keys = new Set(source.refs.flatMap((r, i) => (mine[i] == null ? [] : [pickKey(r), `=${sel(legs[mine[i]!]!)}`])));
  return bets.filter((b) => {
    if (b.result !== 'pending' || b.source?.kind !== source.kind || b.source.batch !== source.batch) return false;
    const at = refLegs(b.source, b.legs);
    return b.source.refs.some((r, i) => at[i] != null && (keys.has(pickKey(r)) || keys.has(`=${sel(b.legs[at[i]!]!)}`)));
  });
}

// ---- results: offered to the other side, never copied ----

const PLAIN: Result[] = ['won', 'lost', 'void'];
const plain = (r: Result): r is PPLegResult => r === 'pending' || PLAIN.includes(r);

/** What a bet's leg is now (a solo bet's is the bet's own). */
const legNow = (b: Bet, at: number): Result => (b.type === 'solo' ? b.result : b.legs[at]!.result);

/**
 * What marking a leg of the batch would do to the bets logged from it, as both are now: that leg only in a combination
 * (the bet then follows its legs as anywhere else in the app). Nothing for a pending leg, a bet cashed out or half
 * settled, or one that already agrees. A lost combo does not say which part lost: only a bet holding all of it is
 * offered, as lost.
 */
export function betChanges(bets: Bet[], batchId: string, leg: PPLeg): { bets: Bet[]; changes: SettleChange[] } {
  const touched: Bet[] = [];
  const changes = new Map<string, SettleChange>();
  let now = bets;
  const apply = (cs: SettleChange[]) => {
    for (const c of cs) {
      changes.set(c.id, { ...changes.get(c.id), ...c });
      now = now.map((b) => (b.id === c.id ? { ...b, result: c.result, cashout: c.cashout, legs: c.legs ? c.legs.map((l, i) => ({ ...l, id: b.legs[i]?.id ?? String(i) })) : b.legs } : b));
    }
  };
  for (const bet of bets) {
    const on = onBet(bet, batchId, leg);
    if (!on.length || !plain(bet.result)) continue;
    const groupOf = () => {
      const b = now.find((x) => x.id === bet.id)!;
      return { b, group: b.dutchId ? now.filter((x) => x.dutchId === b.dutchId) : [b] };
    };
    const before = changes.size;
    const has = new Set(on.map((x) => x.part));
    const whole = has.has('leg') || leg.parts.every((x, i) => x.void || has.has(i));
    for (const { part, at } of on) {
      const voided = part !== 'leg' && !!leg.parts[part]!.void;
      const to: Result = voided ? 'void' : part !== 'leg' && leg.result === 'lost' ? 'pending' : leg.result;
      const { b, group } = groupOf();
      if (to === 'pending' || legNow(b, at) === to) continue;
      apply(b.type === 'solo' ? betResultChanges(group, b, to) : legResultChanges(group, b.id, at, to));
    }
    const { b, group } = groupOf();
    if (leg.result === 'lost' && leg.parts.length && whole && b.result !== 'lost') apply(betResultChanges(group, b, 'lost'));
    if (b.type === 'combination' && b.result === 'pending' && b.legs.length && b.legs.every((l) => l.result === 'void')) apply(betResultChanges(group, b, 'void'));
    if (changes.size > before) touched.push(bet);
  }
  return { bets: touched, changes: [...changes.values()] };
}

export const undoChanges = (bets: Bet[], changes: SettleChange[]) => beforeOf(bets, changes);

/** The batch's legs a bet is on, each with the bet's legs holding it. */
export const ppLegsOf = (bet: Bet, batch: Pick<PPBatch, 'id' | 'legs'>): PPLeg[] => batch.legs.filter((l) => onBet(bet, batch.id, l).length > 0);

/**
 * The other way round: the leg as the bet says it, or null when the bet says nothing new. A combo is lost with any part
 * lost, won once every part that counts won, and has a part void when the bet's is.
 */
export function legFromBet(bet: Bet, batchId: string, leg: PPLeg): PPLeg | null {
  const on = onBet(bet, batchId, leg);
  if (!on.length) return null;
  const says = new Map(on.map((x) => [x.part, legNow(bet, x.at)]));
  const set = (l: PPLeg, result: PPLegResult) => (l.result === result ? (l === leg ? null : l) : { ...l, result });
  const direct = says.get('leg');
  if (direct) return plain(direct) && direct !== 'pending' ? set(leg, direct) : null;
  const of = (i: number) => says.get(i);
  // the bet is this combo and nothing else: lost is lost, whichever part it was
  const whole = leg.parts.every((x, i) => x.void || says.has(i)) && bet.legs.length === new Set(on.map((x) => x.at)).size;
  if (leg.parts.some((_, i) => of(i) === 'lost') || (whole && bet.result === 'lost')) return set(leg, 'lost');
  const flags = leg.parts.map((x, i) => !!x.void || of(i) === 'void');
  const l = flags.some((v, i) => v !== !!leg.parts[i]!.void) ? withVoidParts(leg, flags) : leg;
  if (flags.every(Boolean)) return set(l, 'void');
  if (l.parts.every((_, i) => flags[i] || of(i) === 'won')) return set(l, 'won');
  return l === leg ? null : l;
}

/** The PP legs whose bet leg a change to the bet settles (the legs to offer the batch). */
export function legsTouched(bet: Bet, patch: { result?: Result; legs?: Pick<Leg, 'result'>[] }): string[] {
  const s = bet.source;
  if (s?.kind !== 'pp-legs') return [];
  const at = refLegs(s, bet.legs);
  const all = patch.result != null && patch.result !== bet.result;
  return [...new Set(s.refs.flatMap((r, i) => (at[i] != null && (all || (patch.legs && patch.legs[at[i]!]?.result !== bet.legs[at[i]!]!.result)) ? [r.leg] : [])))];
}
