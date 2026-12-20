// BT-142: planned bets: bets he means to make, written down before the book opens their odds. Kept in a table of their
// own (`planned_bets`), never among the bets, so they count nowhere until placed: a bet made from one is an ordinary bet.

import { byGameDay, readPlanned } from './ladderPlan';
import { normalize } from './normalize';
import type { PlannedBet } from './types';

const ID = /^[A-Za-z0-9_-]{1,100}$/;

/** Reads one from a client, a file or the database; null when it cannot be read. */
export function readPlannedBet(raw: unknown): PlannedBet | null {
  const pick = readPlanned([raw])[0];
  if (!pick || !ID.test(pick.id)) return null;
  const at = (raw as { createdAt?: unknown }).createdAt;
  return { ...pick, createdAt: typeof at === 'string' && !Number.isNaN(Date.parse(at)) ? at : new Date().toISOString() };
}

/** The ones shown: by game day (none last), then in the order they were written; `text`: the page's search. */
export function plannedShown(all: PlannedBet[], text = ''): PlannedBet[] {
  const q = normalize(text);
  return byGameDay([...all].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))).filter((p) => !q || normalize(p.selection).includes(q));
}
