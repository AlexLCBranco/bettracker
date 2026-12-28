// BT-171: a day's planned picks as one small answer, for the gauntlet whiteboard: each with what became of it. Every text
// and address is decided here (pure); the betkit (src/betkit/Planned.tsx) only draws them. It counts nowhere, like the
// plan itself (src/lib/plannedBets.ts).

import { PLANNED_API } from '../betkit/api';
import { withBase } from './base';
import { pickWhy } from './angle';
import type { CardPill } from './cards';
import { rowPath } from './ladderFrom';
import { betLabel } from './dutch';
import { formatOdds, ownProfit } from './money';
import { notPlaced, type LeftPlan } from './plannedBets';
import type { SkippedBet } from './skippedBets';
import { stampOf } from './stamp';
import { tidyText, type NameCasing } from './tidy';
import type { Bet, Money, PlannedBet, Result } from './types';

/** `waiting`: still to place; `not-placed`: its day is over and nothing was done with it. */
export type PlannedState = 'waiting' | 'placed' | 'skipped' | 'not-placed';

export interface PlannedLine {
  id: string;
  text: string;
  state: PlannedState;
  pill: CardPill;
  /** "1.80"; '' = none yet. */
  odds: string;
  /** Why it was skipped; '' on the others. */
  why: string;
  /** BT-291: why he likes it; '' = not said. */
  reason: string;
  /** A placed one: its bet on the Bets page (a path on this site). */
  url?: string;
  /** One still waiting: opens bettracker's bet window for it. */
  place?: string;
}

export interface PlannedDay {
  api: number;
  /** The picks' game day, "YYYY-MM-DD". */
  date: string;
  picks: PlannedLine[];
  /** Changes only when something above changed. */
  stamp: string;
}

export interface PlannedDayInput {
  /** The picks on the plan. */
  planned: PlannedBet[];
  /** The ones that left it by being placed or skipped. */
  left: LeftPlan[];
  /** Of the bets those became, the ids that are still there. */
  bets: ReadonlySet<string>;
  skipped: SkippedBet[];
  names?: NameCasing;
}

/** Where "Place" goes: the Bets page opens the bet window with that pick. */
export const placePath = (id: string) => `/?place=${encodeURIComponent(id)}`;

const LABEL: Record<PlannedState, string> = { waiting: 'Planned', placed: 'Placed', skipped: 'Skipped', 'not-placed': 'Not placed' };

/** The picks for `date`, in the order they were written. One whose bet or skipped bet was deleted since is not listed. */
export function plannedDay(date: string, today: string, o: PlannedDayInput): PlannedDay {
  const line = (p: PlannedBet, state: PlannedState, more: Partial<PlannedLine> = {}) => ({
    at: p.createdAt,
    line: { id: p.id, text: tidyText(p.selection, o.names), state, pill: { label: LABEL[state], tone: state === 'waiting' ? 'pending' : 'neutral' } as CardPill, odds: formatOdds(p.odds), why: '', reason: pickWhy(p), ...more },
  });
  const onPlan = new Set(o.planned.map((p) => p.id));
  const picks = [
    ...o.planned.filter((p) => p.date === date).map((p) => (notPlaced(p, today) ? line(p, 'not-placed') : line(p, 'waiting', { place: withBase(placePath(p.id)) }))),
    ...o.left.filter((p) => p.date === date && !onPlan.has(p.id)).flatMap((p) => {
      if (p.bet) return o.bets.has(p.bet) ? [line(p, 'placed', { url: withBase(rowPath(`bet:${p.bet}`)) })] : [];
      const skip = o.skipped.find((x) => x.id === p.skip);
      return skip ? [line(p, 'skipped', { why: skip.why })] : [];
    }),
  ]
    .sort((a, b) => a.at.localeCompare(b.at) || a.line.id.localeCompare(b.line.id))
    .map((x) => x.line);
  const body = { api: PLANNED_API, date, picks };
  return { ...body, stamp: stampOf(JSON.stringify(body)) };
}

/** BT-183: a bet placed from a pick. */
export interface PickBet {
  id: string;
  text: string;
  odds: number;
  stake: number;
  money: Money;
  result: Result;
  /** What it made; null while pending. */
  profit: number | null;
  /** The bet on the Bets page (a path on this site). */
  url: string;
  /** BT-184: did the reason hold; null = not answered. */
  held: boolean | null;
}

/** BT-183: GET /bets/api/planned?pick=<id>: what became of one pick. */
export interface PickAnswer {
  api: number;
  id: string;
  state: PlannedState;
  bets: PickBet[];
}

/** Null when nothing is left of it: removed from the plan, or its bet or skipped bet deleted. */
export function pickAnswer(id: string, today: string, o: { planned: PlannedBet | null; left: LeftPlan | null; bets: Bet[]; skipped: boolean }): PickAnswer | null {
  const state: PlannedState | null = o.bets.length ? 'placed' : o.planned ? (notPlaced(o.planned, today) ? 'not-placed' : 'waiting') : o.left?.skip && o.skipped ? 'skipped' : null;
  return (
    state && {
      api: PLANNED_API,
      id,
      state,
      bets: o.bets.map((b) => ({ id: b.id, text: betLabel(b), odds: b.odds, stake: b.stake, money: b.money, result: b.result, profit: b.result === 'pending' ? null : ownProfit(b), url: withBase(rowPath(`bet:${b.id}`)), held: b.angle?.held ?? null })),
    }
  );
}
