// BT-322: Minnesota is written "Wolves" in the app. Saved texts that say "Timberwolves" stay as they are until the owner has
// them renamed ("Fix old bets"): `findWolves` lists them, `toWolves` is the one place for the new words. What is compared by
// its text reads both names as one (`toWolves` on both sides), so nothing hangs on whether a bet was renamed.

import type { SkippedBet } from './skippedBets';
import type { Bet, BetInput, Leg, PlannedBet } from './types';

const OLD = /\btimberwolves\b/gi;

export const toWolves = (text: string) => text.replace(OLD, 'Wolves');

type Texts = Pick<Leg, 'game' | 'selection'>;
/** The same list when nothing in it changes. */
const mapped = <T,>(list: T[], fix: (x: T) => T): T[] => {
  const out = list.map(fix);
  return out.some((x, i) => x !== list[i]) ? out : list;
};
const legOf = <L extends Texts>(l: L): L => {
  const [game, selection] = [toWolves(l.game), toWolves(l.selection)];
  return game === l.game && selection === l.selection ? l : { ...l, game, selection };
};

/** What changes on a bet: its text, its legs (whole), and the picks planned on its ladder; null for nothing. */
export function wolvesPatch(b: Pick<Bet, 'betText' | 'legs' | 'ladder'>): Partial<BetInput> | null {
  const betText = toWolves(b.betText);
  const legs = mapped(b.legs, legOf);
  const planned = b.ladder?.planned && mapped(b.ladder.planned, (p) => (toWolves(p.selection) === p.selection ? p : { ...p, selection: toWolves(p.selection) }));
  const patch: Partial<BetInput> = {
    ...(betText === b.betText ? {} : { betText }),
    ...(legs === b.legs ? {} : { legs: legs.map(({ id: _id, ...l }) => (void _id, l)) }),
    ...(planned === b.ladder?.planned ? {} : { ladder: { ...b.ladder!, planned } }),
  };
  return Object.keys(patch).length ? patch : null;
}

/** A planned pick renamed; itself when it does not say the old name. */
export function wolvesPick(p: PlannedBet): PlannedBet {
  const [selection, game] = [toWolves(p.selection), p.game && toWolves(p.game)];
  return selection === p.selection && game === p.game ? p : { ...p, selection, ...(game ? { game } : {}) };
}

/** A skipped bet renamed; itself when it does not say the old name. */
export function wolvesSkip(x: SkippedBet): SkippedBet {
  const betText = toWolves(x.bet.betText);
  const legs = mapped(x.bet.legs, legOf);
  return betText === x.bet.betText && legs === x.bet.legs ? x : { ...x, bet: { ...x.bet, betText, legs } };
}

export interface WolvesFix {
  bets: { bet: Bet; patch: Partial<BetInput> }[];
  planned: { was: PlannedBet; now: PlannedBet }[];
  skipped: { was: SkippedBet; now: SkippedBet }[];
}

const changed = <T,>(list: T[], fix: (x: T) => T) => list.flatMap((was) => (fix(was) === was ? [] : [{ was, now: fix(was) }]));

/** Everything that says "Timberwolves", and what it would say. */
export const findWolves = (bets: Bet[], planned: PlannedBet[], skipped: SkippedBet[]): WolvesFix => ({
  bets: bets.flatMap((bet) => {
    const patch = wolvesPatch(bet);
    return patch ? [{ bet, patch }] : [];
  }),
  planned: changed(planned, wolvesPick),
  skipped: changed(skipped, wolvesSkip),
});

export const wolvesCount = (f: WolvesFix) => f.bets.length + f.planned.length + f.skipped.length;
