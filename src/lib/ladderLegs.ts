// A ladder is a parlay built over time: ONE stake, every leg multiplies the odds, one miss ends it. Legs whose games run
// together share a rung, which is an ordinary combination bet (each leg settles on its own). Two ways in: bets already
// logged are put together (`joinPlan`), or a leg is typed onto the rung being played (`withLeg`). Once a rung is won,
// the next leg is the next rung with the whole payout (src/lib/rollover.ts).

import { betLabel, type BetRow } from './dutch';
import { everyLeg, nbMark } from './noBrainer';
import { canBeRungOne, chainSummary, isLadder, dutchRungOf, ladderOf, rungsOf } from './rollover';
import type { Bet, BetInput, Leg, Money } from './types';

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
      ...(b.overtime ? { overtime: b.overtime } : {}),
      ...nbMark(b.noBrainer),
    },
  ];
}

/** How many legs a ladder has over all its rungs (a dutch: one, whichever side wins). */
export const ladderLegCount = (chain: Bet[]) => rungsOf(chain).reduce((n, b) => n + Math.max(1, b.type === 'combination' ? b.legs.length : 1), 0);

/** The price of everything together: each bet's own odds (the book's price of a combination kept), at 2 decimals. */
export const joinedOdds = (bets: Pick<Bet, 'odds'>[]) => round2(bets.reduce((p, b) => p * b.odds, 1));

/** The full odds of bets put together when one has a void leg (src/lib/voidLegs.ts); else null. */
const joinedFull = (bets: (Pick<Bet, 'odds'> & Partial<Pick<Bet, 'fullOdds'>>)[]) => (bets.some((b) => b.fullOdds != null) ? joinedOdds(bets.map((b) => ({ odds: b.fullOdds ?? b.odds }))) : null);

const textOf = (b: Bet) => b.betText || betLabel(b);
/** The rung being played: where a new leg goes; null when the ladder waits for its next rung or is over, or plays a dutch (`playingDutch`). */
export function playingRung(chain: Bet[]): Bet | null {
  const rung = playing(chain);
  return rung && (chain.find((b) => b.id === rung.id && !playingDutch(chain)) ?? null);
}
const playing = (chain: Bet[]): Bet | null => {
  if (!isLadder(chain)) return null;
  const s = chainSummary(chain);
  return s.outcome === 'pending' ? (s.rungs.findLast((b) => b.result === 'pending') ?? null) : null;
};
/** BT-186: the rung being played is a dutch, its splits: it takes no more legs. */
export function playingDutch(chain: Bet[]): Bet[] | null {
  const rung = playing(chain);
  return rung && dutchRungOf(chain, rung.id);
}
export const DUTCH_PLAYING = 'The rung being played is a dutch: it takes no more legs';

export interface NewLeg {
  selection: string;
  odds: number;
  sport?: string;
  game?: string;
  market?: string;
  part?: Leg['part'];
  timeLeft?: string;
  noBrainer?: boolean;
  date?: string;
}

/** The rung with one more leg: the odds multiply, the stake stays. */
export const withLeg = (rung: Bet, leg: NewLeg) => withNewLegs(rung, [leg]);

/** The rung with these legs on it too (BT-141: a whole plan at once). */
export function withNewLegs(rung: Bet, added: NewLeg[]): Pick<BetInput, 'type' | 'legs' | 'noBrainer' | 'odds' | 'fullOdds' | 'betText' | 'part' | 'timeLeft' | 'overtime' | 'gameDate'> {
  const legs: LegInput[] = [
    ...asLegs(rung),
    ...added.map((leg): LegInput => ({ sport: leg.sport ?? '', game: leg.game ?? '', market: leg.market ?? '', selection: leg.selection.trim(), odds: leg.odds, result: 'pending', actual: '', part: leg.part ?? 'full', timeLeft: leg.timeLeft ?? '', ...nbMark(leg.noBrainer) })),
  ];
  return {
    type: 'combination',
    legs,
    noBrainer: everyLeg(legs),
    odds: joinedOdds([rung, ...added]),
    fullOdds: joinedFull([rung, ...added]),
    betText: [textOf(rung), ...added.map((l) => l.selection.trim())].filter(Boolean).join(' + '),
    part: 'full',
    timeLeft: '',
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
  const chain = ladders[0] ?? null;
  const s = chain && chainSummary(chain);
  if (s && s.outcome !== 'pending' && s.outcome !== 'open') return { ok: false, error: 'That ladder is over' };
  if (chain && playingDutch(chain)) return { ok: false, error: DUTCH_PLAYING };
  const rung = chain && playingRung(chain);
  const kind = !chain ? 'start' : rung ? 'rung' : 'next';
  const placed = [...bets].sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
  if (!placed.length) return { ok: false, error: 'Pick the bets to put on it' };
  const money = s ? (rung ? rung.money : s.bankedMoney) : placed[0]!.money;
  if (bets.some((b) => b.money !== money)) return { ok: false, error: chain ? 'The bets are not in the ladder’s money' : 'The bets are not in the same money' };
  // pictures stay with the bet that is kept
  const pictured = keep ? [] : placed.filter(hasPictures);
  if (pictured.length > (kind === 'start' ? 1 : 0)) return { ok: false, error: `${textOf(pictured.at(-1)!)} has pictures, which would be lost: remove them first` };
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
    ...(legs.length > 1 && !alone ? { part: 'full' as const, timeLeft: '', overtime: null } : {}),
    bankOnWin: false,
    ...(chain ? { ladder } : { ladder, banked: false }),
  };
  return { ok: true, kind, into, chain, keep, gone: placed.filter((b) => b.id !== into?.id), legs: Math.max(1, legs.length), odds, stake, money, stakeFree: kind === 'start', patch };
}
