'use client';

// BT-238: what becomes of a double dutch's extra win when no ladder starts from it: banked, added to another ladder, or
// kept as a plain win. Closing this is no answer: the "Ladder ready" line stays.
import { useEffect, useRef, useState } from 'react';
import { betLabel } from '@/lib/dutch';
import { isPlaying, ladderItems } from '@/lib/ladderLog';
import { bankExtra, type ReadyWin } from '@/lib/ladderReady';
import { joinSeeds, seedParts, startingSeeds, takesMoney } from '@/lib/ladderSeed';
import { seedFrom } from '@/lib/ladderStart';
import { formatMoney } from '@/lib/money';
import { ladderNext, newRolloverId } from '@/lib/rollover';
import { tidyText } from '@/lib/tidy';
import { useApp } from './AppProvider';
import { useNamesApart } from './LadderMoney';

export function ExtraAnswers({ win, onClose }: { win: ReadyWin; onClose(): void }) {
  const { bets, names, waitingLadders, changeLadderSeeds, setLadderDismissed, update, undoGroup, notify } = useApp();
  const namesOf = useNamesApart();
  const [picking, setPicking] = useState(false);
  const first = useRef<HTMLDivElement>(null);
  useEffect(() => first.current?.querySelector('button')?.focus(), []);
  const { source, prefill } = win.from;
  const money = prefill.money!;
  const said = formatMoney(win.amount, money);
  const bank = source.kind === 'dutch-win' ? bankExtra(bets.filter((b) => b.dutchId === source.dutch)) : null;
  const running = ladderItems(bets).filter((x) => isPlaying(x) && takesMoney(x.bets) === money);
  const waiting = startingSeeds(waitingLadders, bets).filter((s) => s.money === money);
  const fromNames = namesOf(waiting.map(seedParts));
  const none = !running.length && !waiting.length;
  const doBank = () => {
    onClose();
    void undoGroup(`Banked: the extra ${said}`, undefined, () => Promise.all(bank!.map((c) => update(c.id, c.patch, {})))).then(
      () => notify(`Banked: the extra ${said}, ready for its next leg`),
      () => undefined,
    );
  };
  const choice = 'flex w-full flex-wrap items-baseline gap-x-3 px-3 py-1.5 text-left text-sm hover:bg-zinc-900';
  return (
    <div
      ref={first}
      role="group"
      aria-label={`What to do with the extra ${said}`}
      className="w-full space-y-1.5 pb-1"
      data-testid="extra-answers"
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
    >
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-zinc-400">No ladder from it. What happens to the {said}?</span>
        <button type="button" className="btn py-0.5 text-xs" disabled={!bank} title={bank ? 'It waits for a next bet, like any banked win' : 'Bonus money, or a win already used, cannot be banked'} onClick={doBank}>
          Bank it
        </button>
        <button type="button" className="btn py-0.5 text-xs" disabled={none} aria-expanded={picking} title={none ? 'No ladder in this money is playing or waiting' : 'A ladder that is playing, or one waiting for its first bet'} onClick={() => setPicking((p) => !p)}>
          Add it to a ladder
        </button>
        <button type="button" className="btn py-0.5 text-xs" title="Nothing moves: it stays in the dutch's profit" onClick={() => setLadderDismissed(win, true)}>
          Keep it as a plain win
        </button>
      </div>
      {picking && !none && (
        <div role="group" aria-label="Add to:" className="max-h-64 divide-y divide-zinc-800 overflow-y-auto rounded-md border border-zinc-800">
          {running.map((x) => (
            <button key={x.id} type="button" className={choice} data-testid="extra-ladder" onClick={() => changeLadderSeeds(`Added to the ladder: ${said}`, [{ ...seedFrom(win.from), into: x.id }], [])}>
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{x.bets.map((b) => tidyText(b.betText || betLabel(b), names)).join(' → ')}</span>
              <span className="shrink-0 text-xs text-zinc-400">{ladderNext(x.bets, formatMoney)}</span>
            </button>
          ))}
          {waiting.map((s, i) => {
            const one = joinSeeds(s, seedFrom(win.from), newRolloverId());
            return (
              one && (
                <button key={s.id} type="button" className={choice} data-testid="extra-waiting" onClick={() => changeLadderSeeds(`Added to the ladder: ${said}, now ${formatMoney(one.amount, one.money)}`, [one], [s])}>
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    Waiting for its first bet: {formatMoney(s.amount, s.money)} from {fromNames[i]}
                  </span>
                  <span className="shrink-0 text-xs text-zinc-400">→ makes {formatMoney(one.amount, one.money)}</span>
                </button>
              )
            );
          })}
        </div>
      )}
    </div>
  );
}
