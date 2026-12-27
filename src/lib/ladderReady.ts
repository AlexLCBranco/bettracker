// BT-138: the wins a ladder can start from and has not yet ("Ladder ready"): a double dutch win, or a won, placed PP.
// The list is worked out from the bets and the batches, so a win that is gone leaves it, and one whose ladder is deleted
// comes back. Only dismissals are saved (table `ladder_dismissed`, by `winKey`), so they hold on every device.

import { winKey, type WinSource } from './betSource';
import { dutchName, rolloverName } from './dutchName';
import type { DutchNotes } from './dutchNotes';
import { dutchWin, wonSplits } from './ladderMoney';
import { ladderFromDutch, ladderFromPP, laddersByWin, type LadderFrom } from './ladderStart';
import { dutchOneWin, rolloverWin, type BetWin } from './ladderWins';
import { ticketView, type PPBatch } from './pp';
import { canBank, canStartLadder, chainOrder, chainsOf, newRolloverId, ridesOn } from './rollover';
import { betLabel } from './dutch';
import { tidyText, type NameCasing } from './tidy';
import type { Bet, Money } from './types';

export { winKey };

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

const lastDay = (bets: Bet[]) => bets.map((b) => b.gameDate || b.placedDate).sort().at(-1)!;
const lastLogged = (bets: Bet[]) => bets.map((b) => b.createdAt).sort().at(-1)!;

/**
 * BT-238: what "Bank it" changes: each split of the extra win goes to Banked, an entry each (more than one only when three
 * or more won). Null when there is no extra free, or one of them cannot be banked.
 */
export function bankExtra(dutch: Bet[]): { id: string; patch: Pick<Bet, 'rolloverId' | 'banked'> }[] | null {
  const extra = dutchWin(dutch);
  if (!extra || !extra.riding.every((x) => canBank(x.bet, [x.bet], dutch))) return null;
  return extra.riding.map((x) => ({ id: x.bet.id, patch: { rolloverId: newRolloverId(), banked: true } }));
}

/** Every finished rollover that won, and every dutch won on one side. Never reminded of: a ladder starts from their row or from "New ladder". */
export function betWins(bets: Bet[], notes: DutchNotes = {}, names?: NameCasing): ReadyWin[] {
  const line = (of: 'rollover' | 'dutch', id: string, group: Bet[], win: BetWin | null, name: () => string): ReadyWin[] => {
    if (!win) return [];
    const source: WinSource = { kind: 'bet-win', of, id };
    return [{ key: winKey(source), from: { prefill: { stake: String(win.amount), money: win.money, book: win.book }, source }, amount: win.amount, name: name(), date: lastDay(group), createdAt: lastLogged(group) }];
  };
  return [
    ...[...chainsOf(bets)].flatMap(([id, chain]) => line('rollover', id, chain, rolloverWin(chain), () => rolloverName(notes[id], chain, notes, names))),
    ...[...groupDutches(bets)].flatMap(([id, dutch]) => line('dutch', id, dutch, dutchOneWin(dutch), () => dutchName(notes[id], dutch, names))),
  ];
}

/** A win in the New ladder window: `bet`, a won single bet or combination, which becomes rung 1; else `win`, whose payout is the first stake. */
export interface PickWin extends Pick<ReadyWin, 'key' | 'amount' | 'name' | 'date' | 'createdAt'> {
  money: Money;
  what: string;
  win?: ReadyWin;
  bet?: Bet;
}

const whatOf = (s: WinSource) => (s.kind === 'pp-win' ? 'PP' : s.kind === 'dutch-win' ? 'Double dutch' : s.of === 'rollover' ? 'Rollover' : s.of === 'dutch' ? 'Dutch' : 'Bet');

/** Every win a ladder can start from now, newest first. `wins`: the ones `readyWins` keeps. */
export function pickWins(wins: ReadyWin[], bets: Bet[], names?: NameCasing): PickWin[] {
  return [
    ...wins.map((win) => ({ key: win.key, amount: win.amount, name: win.name, date: win.date, createdAt: win.createdAt, money: win.from.prefill.money!, what: whatOf(win.from.source), win })),
    ...bets.filter(canStartLadder).map((bet) => ({
      key: `bet:${bet.id}`,
      ...ridesOn(bet),
      name: tidyText(bet.betText || betLabel(bet), names) || 'Bet',
      date: bet.gameDate || bet.placedDate,
      createdAt: bet.createdAt,
      what: bet.result === 'cash-out' ? 'Cash-out' : bet.type === 'combination' ? 'Combination' : 'Single',
      bet,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt) || a.key.localeCompare(b.key));
}

/** The lines to show, newest first: no ladder started from the win, and not dismissed. */
export function readyWins(wins: ReadyWin[], bets: Bet[], dismissed: readonly string[]): ReadyWin[] {
  const gone = new Set(dismissed);
  const started = laddersByWin(bets);
  return wins
    .filter((w) => !gone.has(w.key) && !started.has(w.key))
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
