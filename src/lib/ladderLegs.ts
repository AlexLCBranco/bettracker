// A ladder is a parlay built over time: ONE stake, every leg multiplies the odds, one miss ends it. Legs whose games run
// together share a rung, which is an ordinary combination bet (each leg settles on its own). Two ways in: bets already
// logged are put together (`joinPlan`), or a leg is typed onto the rung being played (`withLeg`). Once a rung is won,
// the next leg is the next rung with the whole payout (src/lib/rollover.ts).

import { wholePart } from './part';
import { betLabel, type BetRow } from './dutch';
import { hadMark } from './had';
import { leagueMark } from './league';
import { spotMark } from './spot';
import { planNote } from './ladderPlan';
import { everyLeg, nbMark } from './noBrainer';
import { legKey } from './actuals';
import { asRung, canBeRungOne, chainLegs, chainSummary, isLadder, dutchRungOf, ladderOf } from './rollover';
import { rungLegs } from './rungParts';
import type { Bet, BetInput, Leg, Money, Result } from './types';
import { legMark, readOvertime, type OvertimeMark } from './overtime';
import { isVoid } from './voidLegs';

type LegInput = Omit<Leg, 'id'>;

const round2 = (n: number) => Math.round(n * 100) / 100;
const bare = ({ id: _id, ...l }: Leg): LegInput => {
  void _id;
  return l;
};

/** A bet as legs of a combination: its own, or the one it is (a solo, or odds only). */
export function asLegs(b: Bet): LegInput[] {
  if (b.type === 'combination' && b.legs.length) return b.legs.map(bare);
  const l = b.legs[0];
  return [
    {
      sport: l?.sport ?? '',
      game: l?.game ?? '',
      market: l?.market ?? '',
      selection: l?.selection || b.betText || betLabel(b),
      odds: b.odds,
      result: b.result,
      actual: l?.actual ?? '',
      part: b.part ?? 'full',
      timeLeft: b.timeLeft ?? '',
      ...hadMark(b.had, l?.minIn, l?.scoreIn),
      ...leagueMark(l?.league),
      ...spotMark(l?.spot),
      ...(b.overtime ? { overtime: b.overtime } : {}),
      ...nbMark(b.noBrainer),
    },
  ];
}

/** How many legs a ladder has over all its rungs (a dutch: one, whichever side wins, and the single legs next to it). */
export const ladderLegCount = (chain: Bet[]) => chainLegs(chain).reduce((n, l) => n + (l.length > 1 ? rungLegs(l) : Math.max(1, l[0]!.type === 'combination' ? l[0]!.legs.length : 1)), 0);

/** The price of everything together: each bet's own odds (the book's price of a combination kept), at 2 decimals. */
export const joinedOdds = (bets: Pick<Bet, 'odds'>[]) => round2(bets.reduce((p, b) => p * b.odds, 1));

/** The full odds of bets put together when one has a void leg (src/lib/voidLegs.ts); else null. */
const joinedFull = (bets: (Pick<Bet, 'odds'> & Partial<Pick<Bet, 'fullOdds'>>)[]) => (bets.some((b) => b.fullOdds != null) ? joinedOdds(bets.map((b) => ({ odds: b.fullOdds ?? b.odds }))) : null);

const textOf = (b: Bet) => b.betText || betLabel(b);
/** The rung being played, when it is one bet; null when the ladder waits for its next rung or is over, or plays a dutch (`playingDutch`). */
export function playingRung(chain: Bet[]): Bet | null {
  const rung = playing(chain);
  return rung && (chain.find((b) => b.id === rung.id && !playingDutch(chain)) ?? null);
}
const playing = (chain: Bet[]): Bet | null => {
  if (!isLadder(chain)) return null;
  const s = chainSummary(chain);
  return s.outcome === 'pending' ? (s.rungs.findLast((b) => b.result === 'pending') ?? null) : null;
};
/** BT-186: the rung being played is a dutch: its splits. */
export function playingDutch(chain: Bet[]): Bet[] | null {
  const rung = playing(chain);
  return rung && dutchRungOf(chain, rung.id);
}
/** BT-197: single legs can go next to it, another dutch cannot. */
export const DUTCH_PLAYING = 'This rung has its dutch already: one dutch per rung';

/** Legs going on a rung together: what they pay (at 2 decimals; `full`: with a void leg's price in), their text and last game day. */
interface Added {
  legs: LegInput[];
  odds: number;
  full: number | null;
  text: string;
  gameDate: string;
}
export type RungPatches = { ok: true; patches: { id: string; patch: Partial<BetInput> }[] } | { ok: false; error: string };

/**
 * BT-197: single legs next to a dutch: they go on every split, so each multiplies whatever the dutch pays and one lost
 * loses the rung. A split that is won already waits for them; a lost one stays lost.
 */
function onDutch(splits: Bet[], add: Added): RungPatches {
  if (splits.some((b) => !['pending', 'won', 'lost', 'void'].includes(b.result))) return { ok: false, error: 'A split of this dutch is cashed out or half settled: no more legs go on it' };
  const have = new Set(splits.flatMap(asLegs).map(legKey));
  for (const l of add.legs) {
    if (have.has(legKey(l))) return { ok: false, error: `${l.selection} is on this rung already` };
    have.add(legKey(l));
  }
  const patches = splits.map((b) => {
    const legs = [...asLegs(b), ...add.legs];
    const result: Result = b.result === 'lost' || add.legs.some((l) => l.result === 'lost') ? 'lost' : legs.every((l) => l.result === 'won' || isVoid(l)) ? 'won' : 'pending';
    const patch: Partial<BetInput> = {
      type: 'combination',
      legs,
      noBrainer: everyLeg(legs),
      // a split that is void whole has its odds as placed: only the new legs pay on it
      odds: b.result === 'void' ? add.odds : round2(b.odds * add.odds),
      fullOdds: legs.some(isVoid) ? round2((b.fullOdds ?? b.odds) * (add.full ?? add.odds)) : null,
      betText: [textOf(b), add.text].filter(Boolean).join(' + '),
      ...wholePart(legs),
      overtime: null,
      gameDate: [b.gameDate, add.gameDate].sort().at(-1)!,
      ...(result !== b.result ? { result } : {}),
    };
    return { id: b.id, patch };
  });
  return { ok: true, patches };
}

export interface NewLeg {
  selection: string;
  odds: number;
  sport?: string;
  game?: string;
  market?: string;
  part?: Leg['part'];
  timeLeft?: string;
  had?: number | null;
  minIn?: number | null;
  scoreIn?: string | null;
  league?: string;
  spot?: string;
  noBrainer?: boolean;
  date?: string;
  /** BT-198: a leg copied from a settled bet: how it went (won, lost or void); missing = pending. */
  result?: Result;
  actual?: string;
  overtime?: OvertimeMark | null;
  /** BT-291: a planned pick's why: the rung's Pre note when it has none. */
  why?: string;
}

/** What a new leg does to the price: a void one pays nothing, its odds are in the full price only. */
const priceOf = (l: NewLeg): { odds: number; fullOdds?: number } => (l.result === 'void' ? { odds: 1, fullOdds: l.odds } : l);

/** The rung with one more leg: the odds multiply, the stake stays. */
export const withLeg = (rung: Bet, leg: NewLeg) => withNewLegs(rung, [leg]);

const typedLeg = (leg: NewLeg): LegInput => ({ sport: leg.sport ?? '', game: leg.game ?? '', market: leg.market ?? '', selection: leg.selection.trim(), odds: leg.odds, result: leg.result ?? 'pending', actual: leg.actual ?? '', part: leg.part ?? 'full', timeLeft: leg.timeLeft ?? '', ...hadMark(leg.had, leg.minIn, leg.scoreIn), ...leagueMark(leg.league), ...spotMark(leg.spot), ...legMark(readOvertime(leg.overtime, leg.result ?? 'pending')), ...nbMark(leg.noBrainer) });

/** These legs on the rung being played, whether it is one bet or a dutch (BT-197): what each of its bets becomes. */
export function legsOnRung(chain: Bet[], added: NewLeg[]): RungPatches {
  const splits = playingDutch(chain);
  if (splits) return onDutch(splits, { legs: added.map(typedLeg), odds: joinedOdds(added.map(priceOf)), full: joinedFull(added.map(priceOf)), text: added.map((l) => l.selection.trim()).join(' + '), gameDate: added.map((l) => l.date ?? '').sort().at(-1) ?? '' });
  const rung = playingRung(chain);
  return rung ? { ok: true, patches: [{ id: rung.id, patch: withNewLegs(rung, added) }] } : { ok: false, error: 'That ladder has no rung being played' };
}

/** A rung as these patches leave it, as one bet. */
export function rungAfter(chain: Bet[], patches: { id: string; patch: Partial<BetInput> }[]): Bet {
  return asRung(patches.map(({ id, patch }) => {
    const b = chain.find((x) => x.id === id)!;
    return { ...b, ...patch, legs: (patch.legs ?? b.legs).map((l, i) => ({ ...l, id: String(i) })) } as Bet;
  }));
}

/** The rung with these legs on it too (BT-141: a whole plan at once). */
export function withNewLegs(rung: Bet, added: NewLeg[]): Pick<BetInput, 'type' | 'legs' | 'noBrainer' | 'odds' | 'fullOdds' | 'betText' | 'part' | 'timeLeft' | 'overtime' | 'gameDate'> & { result?: Result; preAnalysis?: string } {
  const legs: LegInput[] = [
    ...asLegs(rung),
    ...added.map(typedLeg),
  ];
  const note = rung.preAnalysis.trim() ? '' : planNote(added, true);
  return {
    type: 'combination',
    legs,
    noBrainer: everyLeg(legs),
    odds: joinedOdds([rung, ...added.map(priceOf)]),
    fullOdds: joinedFull([rung, ...added.map(priceOf)]),
    ...(added.some((l) => l.result === 'lost') ? { result: 'lost' as const } : {}),
    ...(note ? { preAnalysis: note } : {}),
    betText: [textOf(rung), ...added.map((l) => l.selection.trim())].filter(Boolean).join(' + '),
    ...wholePart(legs),
    overtime: null,
    // the rung is over when its last game is
    gameDate: [rung.gameDate, ...added.map((l) => l.date ?? '')].sort().at(-1)!,
  };
}

export type JoinPlan =
  | { ok: false; error: string }
  | {
      ok: true;
      /** `start`: a new ladder; `rung`: more legs on the rung being played; `next`: the next rung of a ladder that waits for one. */
      kind: 'start' | 'rung' | 'next';
      /** The bet that becomes (or is) the rung; null for `next`, which is a new bet. */
      into: Bet | null;
      /** The ladder added to; null for `start`. */
      chain: Bet[] | null;
      /** The bets stay in the log: the ladder is a copy of their picks. */
      keep: boolean;
      /** The bets that become legs; without `keep` they leave the log. */
      gone: Bet[];
      legs: number;
      odds: number;
      stake: number;
      money: Money;
      /** The stake is for him to say (a new ladder); else it is the ladder's. */
      stakeFree: boolean;
      patch: Partial<BetInput>;
      /** BT-197: the rung is a dutch: what each of its splits becomes, instead of `into` and `patch`. */
      patches?: { id: string; patch: Partial<BetInput> }[];
    };

/** The pending bets a ladder can start from, newest first. */
export const pendingStarts = (bets: Bet[]): Bet[] =>
  bets.filter((b) => b.result === 'pending' && canBeRungOne(b)).sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));

const joinText = (parts: string[]) => [...new Set(parts.map((p) => p.trim()).filter(Boolean))].join('\n\n');
const hasPictures = (b: Bet) => Object.values(b.pictures ?? {}).some((n) => (n ?? 0) > 0);

/**
 * What the ticked rows make: a new ladder, or (with one ladder among them) more legs for it. `keep`: only the picks are
 * copied (no notes, label or pictures) and the bets stay in the log as they are; without it they become the ladder.
 */
export function joinPlan(rows: BetRow[], keep = false): JoinPlan {
  const ladders = rows.flatMap((r) => (r.kind === 'rollover' && isLadder(r.bets) ? [r.bets] : []));
  const bets = rows.flatMap((r) => (r.kind === 'bet' ? [r.bet] : []));
  if (ladders.length > 1) return { ok: false, error: 'Pick one ladder at a time' };
  if (ladders.length + bets.length !== rows.length) return { ok: false, error: 'Dutches and rollovers cannot be legs of a ladder' };
  const bad = bets.find((b) => b.result !== 'pending' && b.result !== 'won');
  if (bad) return { ok: false, error: `${textOf(bad) || 'A bet'} is settled: only pending or won bets can be legs` };
  if (!keep && bets.some((b) => b.hypoBonus)) return { ok: false, error: 'A bet on hypothetical bonus cannot be in a ladder: copy its picks instead' };
  const chain = ladders[0] ?? null;
  const s = chain && chainSummary(chain);
  if (s && s.outcome !== 'pending' && s.outcome !== 'open') return { ok: false, error: 'That ladder is over' };
  const splits = chain && playingDutch(chain);
  const rung = splits ? asRung(splits) : chain && playingRung(chain);
  const kind = !chain ? 'start' : rung ? 'rung' : 'next';
  const placed = [...bets].sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
  if (!placed.length) return { ok: false, error: 'Pick the bets to put on it' };
  const money = s ? (rung ? rung.money : s.bankedMoney) : placed[0]!.money;
  if (bets.some((b) => b.money !== money)) return { ok: false, error: chain ? 'The bets are not in the ladder’s money' : 'The bets are not in the same money' };
  // pictures stay with the bet that is kept
  const pictured = keep ? [] : placed.filter(hasPictures);
  if (pictured.length > (kind === 'start' ? 1 : 0)) return { ok: false, error: `${textOf(pictured.at(-1)!)} has pictures, which would be lost: remove them first` };
  if (splits) {
    const legs = placed.flatMap(asLegs);
    const p = onDutch(splits, { legs, odds: joinedOdds(placed), full: joinedFull(placed), text: placed.map(textOf).filter(Boolean).join(' + '), gameDate: placed.map((b) => b.gameDate).sort().at(-1)! });
    if (!p.ok) return p;
    const whole = rungAfter(chain!, p.patches);
    return { ok: true, kind, into: null, chain, keep, gone: placed, legs: rungLegs(splits) + legs.length, odds: whole.odds, stake: whole.stake, money, stakeFree: false, patch: {}, patches: p.patches };
  }
  const into = kind === 'start' ? (keep ? null : (pictured[0] ?? placed[0]!)) : rung;
  const all = rung ? [rung, ...placed] : placed;
  const first = all[0]!;
  const same = <T,>(f: (b: Bet) => T, other: T) => (all.every((b) => f(b) === f(first)) ? f(first) : other);
  // one bet on its own stays what it is (a combination logged as odds only too)
  const alone = all.length === 1 ? first : null;
  const legs = alone ? alone.legs.map(bare) : all.flatMap(asLegs);
  const noted = keep ? (rung ? [rung] : []) : all;
  const specials = all.flatMap((b) => (b.special ? [b.special] : []));
  const won = all.every((b) => b.result === 'won');
  const stake = s ? (rung ? rung.stake : s.banked) : first.stake;
  const odds = joinedOdds(all);
  const ladder = chain ? { ...ladderOf(chain), taken: false } : { goalRungs: null, goalAmount: null, taken: false };
  const patch: Partial<BetInput> = {
    type: alone ? alone.type : legs.length > 1 ? 'combination' : 'solo',
    legs,
    odds,
    fullOdds: joinedFull(all),
    ...(rung ? {} : { stake }),
    result: won ? 'won' : 'pending',
    cashout: null,
    betText: all.map(textOf).filter(Boolean).join(' + '),
    book: rung ? rung.book : same((b) => b.book, first.book),
    placedDate: all.map((b) => b.placedDate).sort()[0]!,
    // it is settled when its last game is
    gameDate: all.map((b) => b.gameDate).sort().at(-1)!,
    preAnalysis: joinText(noted.map((b) => b.preAnalysis)),
    liveAnalysis: joinText(noted.map((b) => b.liveAnalysis)),
    postAnalysis: joinText(noted.map((b) => b.postAnalysis)),
    label: rung?.label || (keep ? '' : same((b) => b.label, '')),
    // each leg keeps its own mark; the rung is a no brainer when all are
    noBrainer: all.every((b) => b.noBrainer),
    // BT-157: the rung keeps its own; bets made into a ladder keep the one they share
    confidence: rung ? (rung.confidence ?? null) : keep ? null : same((b) => b.confidence ?? null, null),
    confidenceAt: rung ? (rung.confidenceAt ?? null) : keep ? null : (first.confidenceAt ?? null),
    tvGame: all.some((b) => b.tvGame),
    special: specials.length ? [...new Set(specials.flat())] : null,
    // each leg has its own
    ...(legs.length > 1 && !alone ? { ...wholePart(legs), overtime: null } : {}),
    bankOnWin: false,
    ...(chain ? { ladder } : { ladder, banked: false }),
  };
  return { ok: true, kind, into, chain, keep, gone: placed.filter((b) => b.id !== into?.id), legs: Math.max(1, legs.length), odds, stake, money, stakeFree: kind === 'start', patch };
}
