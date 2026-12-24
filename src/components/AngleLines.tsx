'use client';

import { anglesOf, angleText, boardLinkMark, heldChanges } from '@/lib/angle';
import type { Bet, BetAngle } from '@/lib/types';
import { useApp } from './AppProvider';
import { GameLinkMarks } from './GameLinkMarks';

/**
 * BT-183: "Angle · Both · why he liked it · BOARD" in a bet's detail, once per pick; nothing on a bet placed from no such
 * pick. BT-184: under it "Reason held: Yes No"; the answer goes on every bet of the card, a click on the lit one clears it.
 */
export function AngleLines({ bets }: { bets: Bet[] }) {
  const { bets: all, update, undoGroup } = useApp();
  const answer = (a: BetAngle, held: boolean | null) =>
    void undoGroup(held == null ? 'Reason held: cleared' : `Reason held: ${held ? 'yes' : 'no'}`, `bet:${bets[0]!.id}`, () =>
      Promise.all(heldChanges(all, a, held).map((c) => update(c.id, { angle: c.angle }, {}).catch(() => undefined))),
    );
  return anglesOf(bets).map((a) => (
    <div key={a.pick} className="space-y-1 text-xs text-zinc-300">
      <p className="[overflow-wrap:anywhere]" data-testid="bet-angle">
        <span className="font-semibold text-zinc-500">Angle</span>
        {angleText(a) && ` · ${angleText(a)}`}
        {a.board && <GameLinkMarks links={[boardLinkMark(a.board)]} />}
      </p>
      <p className="flex items-center gap-1" role="group" aria-label="Reason held" data-testid="reason-held">
        <span className="font-semibold text-zinc-500">Reason held:</span>
        {[true, false].map((v) => {
          const on = a.held === v;
          return (
            <button
              key={String(v)}
              type="button"
              className={`rounded px-1.5 font-semibold ${on ? (v ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300') : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'}`}
              aria-pressed={on}
              title={on ? 'Clear the answer' : v ? 'The reason held' : 'The reason did not hold'}
              onClick={() => answer(a, on ? null : v)}
            >
              {v ? 'Yes' : 'No'}
            </button>
          );
        })}
      </p>
    </div>
  ));
}
