// Where a bet came from inside the app (`Bet.source`), kept on the bet's side only: what it came from never changes and
// never knows. One JSON column (`bets.source`), one `kind` per origin, so a new one is one more
// shape here. Nothing is cleaned up when the origin is deleted: a source that finds nothing simply shows no link, and
// one put back by undo finds it again.

import { isSystem, type System } from './missionBuild';

/** BT-136: one bet leg and the PP leg (or the part of a combo) it was picked from. */
export interface PPLegRef {
  /** The PP leg's id in its batch. */
  leg: string;
  /** A combo's part: its place and its selection when picked (parts have no id of their own). Absent = the whole leg. */
  part?: number;
  of?: string;
  /** The bet's leg: its place and its selection when the bet was saved. */
  at: number;
  text: string;
}

/** BT-136: a bet logged from legs of a PP batch. `count`: how many legs the bet had then. */
export interface PPLegsSource {
  kind: 'pp-legs';
  batch: string;
  count: number;
  refs: PPLegRef[];
}

/** BT-137: a ladder started with what a won PP paid; every rung of the ladder carries it (src/lib/ladderStart.ts). */
export interface PPWinSource {
  kind: 'pp-win';
  batch: string;
  /** The PP's id in its batch. */
  ticket: string;
  /** A hypothetical ladder only: the H$ unit size when it started. */
  unit?: number;
}

/** BT-138: a ladder started with what a dutch won on top of its normal win; every rung carries it (src/lib/ladderMoney.ts). */
export interface DutchWinSource {
  kind: 'dutch-win';
  dutch: string;
}

/**
 * A ladder started with what a won rollover, or a dutch won on one side, paid (src/lib/ladderWins.ts); every rung carries it.
 * It only links: no money is moved. BT-250: `bet`, with only what a won bet won: that is moved, as a dutch's extra win is.
 */
export interface BetWinSource {
  kind: 'bet-win';
  of: 'rollover' | 'dutch' | 'bet';
  id: string;
}

/**
 * BT-306: a bet logged by a mission's system builder (src/lib/missionSystem.ts); BT-312: or made for one by hand, with no
 * `system`. It only links, but for an H$ bet of a hypothetical mission: that one is out of the log (src/lib/missionLog.ts).
 */
export interface MissionSource {
  kind: 'mission';
  mission: string;
  system?: System;
}

/** The wins a ladder can start from. */
export type WinSource = PPWinSource | DutchWinSource | BetWinSource;
export const isWinSource = (s: BetSource | null | undefined): s is WinSource => s?.kind === 'pp-win' || s?.kind === 'dutch-win' || s?.kind === 'bet-win';

/** The wins whose money leaves where it was won for the ladder (src/lib/ladderMoney.ts); the others only link. */
export const movesMoney = (s: BetSource | null | undefined): s is WinSource => s?.kind === 'dutch-win' || (s?.kind === 'bet-win' && s.of === 'bet');

/** A win's name: in the dismissals, and to find the ladder started from it. */
export const winKey = (s: WinSource): string => (s.kind === 'pp-win' ? `pp:${s.batch}:${s.ticket}` : s.kind === 'dutch-win' ? `dutch:${s.dutch}` : `${s.of}-win:${s.id}`);

export type BetSource = PPLegsSource | MissionSource | WinSource;

const ID = /^[A-Za-z0-9_-]{1,100}$/;
const isId = (v: unknown): v is string => typeof v === 'string' && ID.test(v);
const place = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 200;
const text = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 200) : '');

/** Reads a source from a client, a file or the database (an object or its JSON). Anything unreadable is no source, never an error. */
export function readSource(raw: unknown): BetSource | null {
  let r = raw as Record<string, unknown> | null;
  if (typeof raw === 'string') {
    try {
      r = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  if (!r || typeof r !== 'object') return null;
  if (r.kind === 'pp-win') {
    if (!isId(r.batch) || !isId(r.ticket)) return null;
    const unit = typeof r.unit === 'number' && Number.isFinite(r.unit) && r.unit > 0 ? r.unit : null;
    return { kind: 'pp-win', batch: r.batch, ticket: r.ticket, ...(unit ? { unit } : {}) };
  }
  if (r.kind === 'dutch-win') return isId(r.dutch) ? { kind: 'dutch-win', dutch: r.dutch } : null;
  if (r.kind === 'bet-win') return isId(r.id) && (r.of === 'rollover' || r.of === 'dutch' || r.of === 'bet') ? { kind: 'bet-win', of: r.of, id: r.id } : null;
  if (r.kind === 'mission') return isId(r.mission) && (r.system === undefined || isSystem(r.system)) ? { kind: 'mission', mission: r.mission, ...(r.system === undefined ? {} : { system: r.system }) } : null;
  if (r.kind !== 'pp-legs' || !isId(r.batch) || !place(r.count) || !Array.isArray(r.refs)) return null;
  const refs: PPLegRef[] = [];
  for (const x of r.refs.slice(0, 200) as (Record<string, unknown> | null)[]) {
    if (!x || !isId(x.leg) || !place(x.at)) continue;
    refs.push({ leg: x.leg, ...(place(x.part) ? { part: x.part, of: text(x.of) } : {}), at: x.at, text: text(x.text) });
  }
  return refs.length ? { kind: 'pp-legs', batch: r.batch, count: r.count, refs } : null;
}

/** BT-170: a ladder's `from` as stored or sent by a client: the ids of the plain bets it was started from. The field is left out when there are none. */
export const readFrom = (raw: unknown): { from?: string[] } => {
  const from = Array.isArray(raw) ? raw.filter(isId).slice(0, 30) : [];
  return from.length ? { from } : {};
};

/** BT-249: what a stored or sent ladder says of its start: those bets, or a typed amount. */
export const readStart = (l: { from?: unknown; anyAmount?: unknown }): { from?: string[]; anyAmount?: true } => ({ ...readFrom(l.from), ...(l.anyAmount === true ? { anyAmount: true } : {}) });

/** As stored; null = none. */
export const sourceJSON = (s: BetSource | null | undefined): string | null => (s ? JSON.stringify(s) : null);
