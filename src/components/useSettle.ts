'use client';

import { useEffect, useState } from 'react';
import { betLabel } from '@/lib/dutch';
import { beforeOf, betResultChanges, legResultChanges, SETTLE_KEYS, settleDutchRow, settlePatch, type DutchRowAction, type SettleChange, type SettleStep } from '@/lib/settle';
import { onlyBet } from '@/lib/shotRow';
import { RESULT_LABEL, type Bet, type Result, type WouldHave } from '@/lib/types';
import { nextWouldHave } from '@/lib/woulda';
import { useApp } from './AppProvider';

export interface Settler {
  /** Settles a plain bet (or one split of a dutch); cash-out without an amount opens the amount box. */
  settleBet(b: Bet, r: Result, cashout?: number | null, group?: Bet[]): void;
  /** BT-28: a leg's result; the same leg on the other splits and every touched bet follow, in one undo step. */
  settleLeg(group: Bet[], b: Bet, index: number, r: Result): void;
  settleDutch(dutchId: string, bets: Bet[], action: DutchRowAction): void;
  undo(): void;
  /** BT-29: adds a change made elsewhere (bank, add leg, close) to the undo history and selects its row. */
  record(key: string, label: string, revert: () => void): void;
  canUndo: boolean;
  /** The dutch whose "Undo" button shows (8 s after it was settled). */
  undoShown: string | null;
  /** BT-37: W / L on a cash-out: sets what would have happened, or clears it when pressed again (one undo step). */
  wouldHave(b: Bet, pressed: WouldHave): void;
  /** The bet whose cash-out amount box is open. */
  cashoutFor: string | null;
  startCashout(betId: string): void;
  cancelCashout(): void;
  /** The splits toggled as won (1-9) on a dutch, before Enter. */
  winners(dutchId: string): number[];
  toggleWinner(dutchId: string, n: number): void;
}

type Notify = (text: string, kind?: 'error') => void;

/** A settle key (SETTLE_KEYS) on a bet's own row. */
export function settleBetKey(settle: Settler, notify: Notify, b: Bet, key: string, group: Bet[] = [b]): void {
  // BT-37: on a cash-out, W / L record what would have happened (again: cleared)
  if (b.result === 'cash-out' && (key === 'w' || key === 'l')) return settle.wouldHave(b, key === 'w' ? 'won' : 'lost');
  if (b.result !== 'pending') return notify(`Already settled (${RESULT_LABEL[b.result]}): change it on its result pill`, 'error');
  if (key === 'c') settle.startCashout(b.id);
  else settle.settleBet(b, SETTLE_KEYS[key]!, null, group);
}

/** The same on a shot's or ladder's row: it settles the bet being played. */
export function settleChainKey(settle: Settler, notify: Notify, chain: Bet[], key: string): void {
  // BT-148: a rollover's only bet has no row of its own, so its row takes the bet's keys (a cash-out's W / L)
  const p = chain.find((b) => b.result === 'pending') ?? onlyBet(chain);
  if (!p) return notify('Nothing pending in this shot: settle its bets on their own rows', 'error');
  settleBetKey(settle, notify, p, key);
}

const ACTION_LABEL = (a: DutchRowAction, bets: Bet[]) =>
  a === 'none' ? 'None won' : a === 'all' ? 'All won' : a === 'void' ? 'Void' : a === 'shared' ? 'Shared leg lost' : a.length ? `Won: ${a.map((i) => betLabel(bets.filter((b) => b.result === 'pending')[i]!)).join(', ')}` : 'None won';

/**
 * BT-26: settling on the Bets page, by key or button: the old Settle queue's functions with one undo history for the
 * page (Z undoes the last, several steps back). `settled(key)` runs after a settle (to move the selection on),
 * `restored(key)` after an undo (to select that row again).
 */
export function useSettle({ settled, restored }: { settled(key: string): void; restored(key: string): void }): Settler {
  const { update, notify, recordUndo, undo: undoLast, lastUndo } = useApp();
  const [undoShown, setUndoShown] = useState<string | null>(null);
  const [cashoutFor, setCashoutFor] = useState<string | null>(null);
  const [picked, setPicked] = useState<{ dutchId: string; winners: number[] }>({ dutchId: '', winners: [] });

  useEffect(() => {
    if (!undoShown) return;
    const t = setTimeout(() => setUndoShown(null), 8000);
    return () => clearTimeout(t);
  }, [undoShown, lastUndo]);

  const apply = (changes: SettleChange[]) => {
    for (const c of changes) void update(c.id, settlePatch(c)).catch(() => undefined);
  };
  const push = (step: SettleStep, key: string, label: string) => {
    apply(step.changes);
    const before = step.state.undo.at(-1)!.before;
    recordUndo({ label, key, revert: () => apply(before) });
    notify(label);
    settled(key);
  };

  /** Saves changes made outside the settle queue functions, with their undo. */
  const pushChanges = (bets: Bet[], changes: SettleChange[], key: string, label: string) => {
    const before = beforeOf(bets, changes);
    apply(changes);
    recordUndo({ label, key, revert: () => apply(before) });
    notify(label);
    settled(key);
  };

  return {
    settleBet(b, r, cashout = null, group = [b]) {
      if (r === 'cash-out' && cashout == null) return setCashoutFor(b.id);
      setCashoutFor(null);
      const changes = betResultChanges(group, b, r, cashout);
      if (changes.length) pushChanges(group, changes, `bet:${b.id}`, `${RESULT_LABEL[r]}: ${b.betText || betLabel(b) || 'bet'}`);
    },
    settleLeg(group, b, index, r) {
      const changes = legResultChanges(group, b.id, index, r);
      const leg = b.legs[index];
      // every leg is in, but a void one has no price to take off: what it pays is his to say
      const own = changes.find((c) => c.id === b.id);
      const unpriced = b.type === 'combination' && own?.result === 'pending' && !!own.legs?.every((l) => l.result === 'won' || l.result === 'void');
      const moved = changes.filter((c) => c.id !== b.id || c.result !== b.result).length;
      if (changes.length) pushChanges(group, changes, `bet:${b.id}`, `Leg ${RESULT_LABEL[r]}: ${leg?.selection || 'leg'}${moved > 1 ? ` · ${changes.length} bets` : ''}`);
      if (unpriced) notify('The void leg has no odds to take off: type what the bet pays now in its odds, then press W', 'error');
    },
    settleDutch(dutchId, bets, action) {
      const step = settleDutchRow(dutchId, bets, action);
      if (!step) return;
      setPicked({ dutchId: '', winners: [] });
      setUndoShown(dutchId);
      push(step, `dutch:${dutchId}`, `${ACTION_LABEL(action, bets)} · dutch (${bets.length} bets)`);
    },
    undo() {
      const last = undoLast();
      setUndoShown(null);
      if (last?.key) restored(last.key);
    },
    record(key, label, revert) {
      recordUndo({ label, key, revert });
      notify(label);
      restored(key);
    },
    wouldHave(b, pressed) {
      if (b.result !== 'cash-out') return;
      const next = nextWouldHave(b.wouldHave, pressed);
      const name = b.betText || betLabel(b) || 'bet';
      void update(b.id, { wouldHave: next }, { label: next ? `Woulda ${next}: ${name}` : `Would-have cleared: ${name}`, key: `bet:${b.id}` }).catch(() => undefined);
      notify(next ? `Woulda ${next}: ${name}` : `Would-have cleared: ${name}`);
    },
    canUndo: !!lastUndo,
    undoShown,
    cashoutFor,
    startCashout: setCashoutFor,
    cancelCashout: () => setCashoutFor(null),
    winners: (dutchId) => (picked.dutchId === dutchId ? picked.winners : []),
    toggleWinner(dutchId, n) {
      setPicked((p) => {
        const w = p.dutchId === dutchId ? p.winners : [];
        return { dutchId, winners: w.includes(n) ? w.filter((x) => x !== n) : [...w, n].sort((a, b) => a - b) };
      });
    },
  };
}
