'use client';

import { useEffect, useState } from 'react';
import { betLabel } from '@/lib/dutch';
import { beforeOf, betResultChanges, leadChanges, legResultChanges, rungSettleChanges, SETTLE_KEYS, settleDutchRow, settlePatch, type DutchRowAction, type SettleChange, type SettleStep } from '@/lib/settle';
import { earlyRule } from '@/lib/earlyLead';
import { dutchRungOf, isLadder } from '@/lib/rollover';
import { dutchWaiting, singlesOf } from '@/lib/rungParts';
import { onlyBet } from '@/lib/shotRow';
import { RESULT_LABEL, type Bet, type Result, type WouldHave } from '@/lib/types';
import { nextWouldHave } from '@/lib/woulda';
import { useApp } from './AppProvider';
import { useTwice } from './useTwice';

export interface Settler {
  /** Settles a plain bet (or one split of a dutch); cash-out without an amount opens the amount box. */
  settleBet(b: Bet, r: Result, cashout?: number | null, group?: Bet[]): void;
  /** BT-28: a leg's result; the same leg on the other splits and every touched bet follow, in one undo step. */
  settleLeg(group: Bet[], b: Bet, index: number, r: Result): void;
  /** BT-256: a pick won by an early lead (src/lib/earlyLead.ts). */
  settleLead(group: Bet[], b: Bet, index: number): void;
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
  // BT-186: which split won is for him to say
  if (isLadder(chain) && dutchRungOf(chain, p.id)) return notify('The rung being played is a dutch: settle its splits on their own rows', 'error');
  settleBetKey(settle, notify, p, key);
}

const ACTION_LABEL = (a: DutchRowAction, bets: Bet[]) =>
  a === 'none' ? 'None won' : a === 'all' ? 'All won' : a === 'void' ? 'Void' : a === 'shared' ? 'Shared leg lost' : a.length ? `Won: ${a.map((i) => betLabel(bets.filter((b) => b.result === 'pending')[i]!)).join(', ')}` : 'None won';

/**
 * BT-26: settling on the Bets page: the old Settle queue's functions with one undo history for the
 * page (Ctrl+Z undoes the last, several steps back). `settled(key)` runs after a settle (to move the selection on),
 * `restored(key)` after an undo (to select that row again).
 */
export function useSettle({ settled, restored }: { settled(key: string): void; restored(key: string): void }): Settler {
  const { bets: allBets, update, notify, recordUndo, undoGroup, settleAlso, undo: undoLast, lastUndo } = useApp();
  const twice = useTwice();
  // BT-197: the splits of the ladder's dutch a bet is in, as they are saved
  const rungOf = (b: Bet) => (b.rolloverId && b.dutchId && b.ladder ? (dutchRungOf(allBets.filter((x) => x.rolloverId === b.rolloverId), b.id) ?? []) : []);
  const [undoShown, setUndoShown] = useState<string | null>(null);
  const [cashoutFor, setCashoutFor] = useState<string | null>(null);

  useEffect(() => {
    if (!undoShown) return;
    const t = setTimeout(() => setUndoShown(null), 8000);
    return () => clearTimeout(t);
  }, [undoShown, lastUndo]);

  const apply = (changes: SettleChange[]) => {
    for (const c of changes) void update(c.id, settlePatch(c)).catch(() => undefined);
  };
  /** Saves them, and the same result on the other bets on the pick (BT-336): one undo step. */
  const settle = (changes: SettleChange[], before: SettleChange[], key: string, said: string) => {
    const also = settleAlso(() => apply(changes));
    const label = also ? `${said} · ${also.said}` : said;
    recordUndo({
      label,
      key,
      revert: () => {
        also?.revert();
        apply(before);
      },
    });
    notify(label);
    settled(key);
  };
  const push = (step: SettleStep, key: string, label: string) => settle(step.changes, step.state.undo.at(-1)!.before, key, label);

  /** Saves changes made outside the settle queue functions, with their undo. */
  const pushChanges = (bets: Bet[], changes: SettleChange[], key: string, label: string) => settle(changes, beforeOf(bets, changes), key, label);

  return {
    settleBet(b, r, cashout = null, group = [b]) {
      if (r === 'cash-out' && cashout == null) return setCashoutFor(b.id);
      setCashoutFor(null);
      const splits = rungOf(b);
      const own = splits.length ? rungSettleChanges(splits, [{ bet: splits.find((x) => x.id === b.id)!, result: r }]) : null;
      const changes = own ?? betResultChanges(group, b, r, cashout);
      const save = () => pushChanges(own ? splits : group, changes, `bet:${b.id}`, `${RESULT_LABEL[r]}: ${b.betText || betLabel(b) || 'bet'}`);
      if (!changes.length) return;
      // BT-212: only one of the two may have been cashed out; both: the edit reaches the twin by itself
      if (r !== 'cash-out') return save();
      void twice.ask('Cash out', [b]).then((to) => {
        if (!to) return;
        if (!to.one) return save();
        void undoGroup('Cashed out one of two', `bet:${b.id}`, async () => {
          void twice.apart([b]);
          save();
        });
      });
    },
    settleLeg(group, b, index, r) {
      const changes = legResultChanges(group, b.id, index, r);
      const leg = b.legs[index];
      // every leg is in, but a void one has no price to take off: what it pays is his to say
      const own = changes.find((c) => c.id === b.id);
      const unpriced = b.type === 'combination' && own?.result === 'pending' && !!own.legs?.every((l) => l.result === 'won' || l.result === 'void');
      const moved = changes.filter((c) => c.id !== b.id || c.result !== b.result).length;
      if (changes.length) pushChanges(group, changes, `bet:${b.id}`, `Leg ${RESULT_LABEL[r]}: ${leg?.selection || 'leg'}${moved > 1 ? ` · ${changes.length} bets` : ''}`);
      if (unpriced) notify('The void leg has no odds to take off: type what the bet pays now in its odds, then mark it won', 'error');
    },
    settleLead(group, b, index) {
      const rule = earlyRule(b, index);
      if (rule) pushChanges(group.some((x) => x.id === b.id) ? group : [...group, b], leadChanges(group, b, index), `bet:${b.id}`, `${rule.menu}: ${b.legs[index]?.selection || b.betText || 'bet'}`);
    },
    settleDutch(dutchId, bets, action) {
      // BT-197: with single legs next to it, the buttons settle the dutch only, the splits it still waits for
      const splits = bets[0] ? rungOf(bets[0]) : [];
      const mixed = singlesOf(splits).length > 0;
      const waiting = mixed ? dutchWaiting(splits) : [];
      const own = !mixed || action === 'shared' ? null : rungSettleChanges(splits, waiting.map((w, i) => ({ bet: splits.find((b) => b.id === w.id)!, result: action === 'void' ? 'void' : action === 'all' || (Array.isArray(action) && action.includes(i)) ? 'won' : 'lost' })));
      if (own) {
        if (!own.length) return;
        pushChanges(splits, own, `dutch:${dutchId}`, `${ACTION_LABEL(action, waiting)} · dutch (${splits.length} bets)`);
        return setUndoShown(dutchId);
      }
      const step = settleDutchRow(dutchId, mixed ? splits : bets, action);
      if (!step) return;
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
      void update(b.id, { wouldHave: next }, { label: next ? `Woulda ${next}: ${name}` : `Woulda cleared: ${name}`, key: `bet:${b.id}` }).catch(() => undefined);
      notify(next ? `Woulda ${next}: ${name}` : `Woulda cleared: ${name}`);
    },
    canUndo: !!lastUndo,
    undoShown,
    cashoutFor,
    startCashout: setCashoutFor,
    cancelCashout: () => setCashoutFor(null),
  };
}
