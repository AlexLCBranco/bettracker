// BT-138: the wins a ladder can start from and has not yet ("Ladder ready"): a double dutch win, or a won, placed PP.
// The list is worked out from the bets and the batches, so a win that is gone leaves it, and one whose ladder is deleted
// comes back. Only dismissals are saved (table `ladder_dismissed`, by `winKey`), so they hold on every device.

import type { WinSource } from './betSource';
import { dutchName } from './dutchName';
import type { DutchNotes } from './dutchNotes';
import { dutchLadders, wonSplits } from './ladderMoney';
import { ladderFromDutch, ladderFromPP, laddersFrom, type LadderFrom } from './ladderStart';
import { ticketView, type PPBatch } from './pp';
import { chainOrder } from './rollover';
import type { NameCasing } from './tidy';
import type { Bet } from './types';

/** A win's name in the dismissals. */
export const winKey = (s: WinSource): string => (s.kind === 'pp-win' ? `pp:${s.batch}:${s.ticket}` : `dutch:${s.dutch}`);

const KEY = /^(dutch:[A-Za-z0-9_-]{1,100}|pp:[A-Za-z0-9_-]{1,100}:[A-Za-z0-9_-]{1,100})$/;
export const isWinKey = (v: unknown): v is string => typeof v === 'string' && KEY.test(v);

/** A list of dismissals from a file or a client: the readable ones, each once. */
export const readWinKeys = (raw: unknown): string[] => (Array.isArray(raw) ? [...new Set(raw.filter(isWinKey))] : []);

export interface ReadyWin {
  key: string;
  /** What "Start ladder" opens the bet form with (the form's `openNew`). */
  from: LadderFrom;
  amount: number;
  /** "PP 7, Batch 18/12", or the dutch's name. */
  name: string;
  /** The win's day: the dutch's last game, or the batch's date. */
  date: string;
  createdAt: string;
}

const groupDutches = (bets: Bet[]) => {
  const m = new Map<string, Bet[]>();
  // in the order they were logged, as its row (and so its name) has them
  for (const b of chainOrder(bets)) if (b.dutchId) m.set(b.dutchId, [...(m.get(b.dutchId) ?? []), b]);
  return m;
};

/** Every won, placed PP. `unit`: the H$ unit size now (kept with a hypothetical ladder, BT-137). */
export function ppWins(batches: PPBatch[], unit: number | null = null): ReadyWin[] {
  return batches.flatMap((batch) =>
    batch.tickets.flatMap((t) => {
      const from = t.placed ? ladderFromPP(ticketView(t, batch), batch, unit) : null;
      return from ? [{ key: winKey(from.source), from, amount: Number(from.prefill.stake), name: `PP ${t.number}, ${batch.name}`, date: batch.placedDate, createdAt: batch.createdAt }] : [];
    }),
  );
}

/** Every dutch with an extra win free to start a ladder. */
export function dutchWins(bets: Bet[], notes: DutchNotes = {}, names?: NameCasing): ReadyWin[] {
  return [...groupDutches(bets)].flatMap(([id, dutch]) => {
    const from = ladderFromDutch(dutch);
    if (!from) return [];
    return [{ key: winKey(from.source), from, amount: Number(from.prefill.stake), name: dutchName(notes[id], dutch, names), date: dutch.map((b) => b.gameDate || b.placedDate).sort().at(-1)!, createdAt: dutch.map((b) => b.createdAt).sort().at(-1)! }];
  });
}

/** The lines to show, newest first: no ladder started from the win, and not dismissed. */
export function readyWins(wins: ReadyWin[], bets: Bet[], dismissed: readonly string[]): ReadyWin[] {
  const gone = new Set(dismissed);
  const dutches = dutchLadders(bets);
  const started = new Map<string, Map<string, string>>();
  const hasLadder = (s: WinSource) => {
    if (s.kind === 'dutch-win') return dutches.has(s.dutch);
    if (!started.has(s.batch)) started.set(s.batch, laddersFrom(bets, s.batch));
    return started.get(s.batch)!.has(s.ticket);
  };
  return wins
    .filter((w) => !gone.has(w.key) && !hasLadder(w.from.source))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt) || b.name.localeCompare(a.name, undefined, { numeric: true }));
}

/**
 * Every win there is at a moment, whatever is done with it: what a database had before reminders, or an export file from
 * before them, brings no line. A PP counts before it is ticked as placed, a dutch also when it is in a rollover.
 */
export const pastWins = (bets: Bet[], batches: PPBatch[]): string[] => [
  ...[...groupDutches(bets)].filter(([, dutch]) => wonSplits(dutch).length).map(([dutch]) => winKey({ kind: 'dutch-win', dutch })),
  ...batches.flatMap((b) => b.tickets.filter((t) => ticketView(t, b).result === 'won').map((t) => winKey({ kind: 'pp-win', batch: b.id, ticket: t.id }))),
];
