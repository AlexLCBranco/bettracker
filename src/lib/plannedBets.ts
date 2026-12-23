// BT-142: planned bets: bets he means to make, written down before the book opens their odds. Kept in a table of their
// own (`planned_bets`), never among the bets, so they count nowhere until placed: a bet made from one is an ordinary bet.

import { readPickAngle } from './angle';
import { readPlanned } from './ladderPlan';
import { normalize } from './normalize';
import { pickWords, sharedWords } from './pickWords';
import type { PlannedBet, PlannedPick } from './types';

const ID = /^[A-Za-z0-9_-]{1,100}$/;

/** Reads one from a client, a file or the database; null when it cannot be read. */
export function readPlannedBet(raw: unknown): PlannedBet | null {
  const pick = readPlanned([raw])[0];
  if (!pick || !ID.test(pick.id)) return null;
  const at = (raw as { createdAt?: unknown }).createdAt;
  return { ...pick, ...readPickAngle(raw), createdAt: typeof at === 'string' && !Number.isNaN(Date.parse(at)) ? at : new Date().toISOString() };
}

/** BT-171: what a pick became when it left the plan: a bet, or a skipped bet (their id). */
export type PlanEnd = { bet: string } | { skip: string };
/** Such a pick, kept apart from the plan (table `planned_done`) only so a day can say what was planned and what became of it. */
export type LeftPlan = PlannedBet & { bet?: string; skip?: string };

export function readPlanEnd(raw: unknown): PlanEnd | null {
  const r = (raw ?? {}) as { bet?: unknown; skip?: unknown };
  const id = (v: unknown): v is string => typeof v === 'string' && ID.test(v);
  return id(r.bet) ? { bet: r.bet } : id(r.skip) ? { skip: r.skip } : null;
}
export function readLeftPlan(raw: unknown): LeftPlan | null {
  const p = readPlannedBet(raw);
  const end = readPlanEnd(raw);
  return p && end && { ...p, ...end };
}

/** BT-165: its day is over and it was neither placed nor skipped. `today`: the app's day (todayISO: until 5 a.m. it is still the day before). */
export const notPlaced = (p: PlannedPick, today: string) => !!p.date && p.date < today;

/** What a bet is called: its selections (a combination's legs), or its text when they say nothing. */
export interface Named {
  legs: { selection: string }[];
  betText: string;
}

/** BT-165: the planned picks for `day` that share a word with one of these bets (a dutch: its splits), as they were written. */
export function planMatches(all: PlannedBet[], bets: Named[], day: string): PlannedBet[] {
  const texts = bets.flatMap((b) => {
    const own = b.legs.map((l) => l.selection).filter((x) => pickWords(x).length);
    return own.length ? own : [b.betText];
  });
  const hits = all.filter((p) => p.date === day && texts.some((t) => sharedWords(p.selection, t))).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  // BT-183: the two picks of a "Both" are two bets: one selection takes off only the one it looks like most
  const twins = (p: PlannedBet) => hits.filter((x) => x.choice === 'Both' && x.game === p.game && x.board === p.board);
  return hits.filter((p) => p.choice !== 'Both' || texts.some((t) => sharedWords(p.selection, t) > 0 && twins(p).reduce((a, b) => (sharedWords(b.selection, t) > sharedWords(a.selection, t) ? b : a)) === p));
}

/** "'zion pts' off the plan", "'zion pts' and 'lakers ml' off the plan". */
export const offPlanText = (off: PlannedPick[]) => `${off.map((p) => `'${p.selection}'`).join(' and ')} off the plan`;

/** The Planned tab's (BT-164): newest game day first (none last), a day's in the order they were written; `text`: the page's search. */
export function plannedShown(all: PlannedBet[], text = ''): PlannedBet[] {
  const q = normalize(text);
  // '' sorts after every date this way round
  return all.filter((p) => !q || normalize(p.selection).includes(q)).sort((a, b) => b.date.localeCompare(a.date) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}
