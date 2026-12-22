// Planned bets and skipped ones a test makes: both live outside the bets, so a test clears its own.
import type { APIRequestContext } from '@playwright/test';
import type { SkippedBet } from '../src/lib/skippedBets';
import type { PlannedBet } from '../src/lib/types';
import { expect } from './helpers';

type Units = { plannedBets: PlannedBet[]; skippedBets: SkippedBet[] };
const read = async (request: APIRequestContext) => (await (await request.get('/api/units')).json()) as Units;

/** A planned bet for a game day, "YYYY-MM-DD" ('' = none). `tag`: when the selection itself has none (BT-165 matches bets by its words). */
export async function plan(request: APIRequestContext, selection: string, date: string, tag = 'p') {
  const res = await request.put('/api/planned-bets', { data: { id: `${tag}-${crypto.randomUUID()}`, selection, odds: null, date, createdAt: new Date().toISOString() } });
  expect(res.ok(), await res.text()).toBe(true);
}

export const plansOf = async (request: APIRequestContext, tag: string) => (await read(request)).plannedBets.filter((p) => p.selection.includes(tag) || p.id.startsWith(tag));

/** Deletes the test's planned and skipped bets. */
export async function clearPlans(request: APIRequestContext, tag: string) {
  for (const p of await plansOf(request, tag)) await request.delete('/api/planned-bets', { data: { id: p.id } });
  for (const s of (await read(request)).skippedBets.filter((x) => JSON.stringify(x).includes(tag))) await request.delete('/api/skipped-bets', { data: { id: s.id } });
}
