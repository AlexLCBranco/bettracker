'use client';

// BT-340: "You already won Sengun 2 pts tonight" in the bet windows, the AGAIN chip on a row, and the "Going back" line of
// Analytics. What they say is src/lib/goingBack.ts.

import { useMemo } from 'react';
import { badMarks } from '@/lib/badInfo';
import { todayISO } from '@/lib/dates';
import { behindGoing, goingBack, goingNote, type GoingFigure } from '@/lib/goingBack';
import { formatMoney } from '@/lib/money';
import { pickMarks } from '@/lib/pickMarks';
import type { PickBet } from '@/lib/samePick';
import { byMoney } from '@/lib/scope';
import type { Bet } from '@/lib/types';
import { formatUnits } from '@/lib/units';
import { useApp } from './AppProvider';
import { BetsPopup } from './BetsPopup';
import { MarkChips } from './MarkChip';
import { useMoneyScope } from './Money';
import { OnlyTag } from './OnlySituation';
import { WARNING } from './SpotWarning';
import { useView } from './useView';

const useMarks = () => {
  const { bets, nba, sameNames } = useApp();
  return pickMarks(bets, nba.teams, sameNames);
};

/** BT-342, BT-343: and WRONG INFO or STAT CHANGED before it. */
export function AgainChip({ bets }: { bets: Bet[] }) {
  return <MarkChips marks={[...badMarks(bets), ...useMarks().again(bets)]} />;
}

/** Stops nothing. `of`: the bet as typed, one leg of it or whole. */
export function GoingBackNote({ of, className = '' }: { of: PickBet | null; className?: string }) {
  const { bets, nba, sameNames, names } = useApp();
  const [scope] = useMoneyScope();
  const { gone } = useMarks();
  // as text: the form makes a new one at every key typed
  const asked = JSON.stringify(of);
  const note = useMemo(() => {
    const typed = JSON.parse(asked) as PickBet | null;
    return typed && goingNote(typed, bets, byMoney(bets, scope), gone, nba.teams, sameNames, names);
  }, [asked, bets, scope, gone, nba.teams, sameNames, names]);
  if (!note || !of) return null;
  const r = note.record;
  return (
    <p className={`${note.bad ? WARNING : 'text-xs text-amber-300 [overflow-wrap:anywhere]'} ${className}`} role="status" data-testid="going-back-note" data-bad={note.bad || undefined}>
      You already won {note.won} {(of.gameDate || of.placedDate) === todayISO() ? 'tonight' : 'in this game'}. Going back:{' '}
      {r ? [`${r.won} won`, `${r.lost} lost`, ...r.nets.map((n) => (n.units != null ? formatUnits(n.units, true) : formatMoney(n.profit, n.paid, true)))].join(', ') : 'no record yet'}.
    </p>
  );
}

/** `bets`: on the page's scale, as `fmt` is; `money`: the same bets as they are saved. */
export function GoingBackLine({ bets, money, fmt }: { bets: Bet[]; money: Bet[]; fmt(n: number, signed?: boolean): string }) {
  const { names } = useApp();
  const { gone } = useMarks();
  const g = useMemo(() => goingBack(gone, bets), [gone, bets]);
  const [picked, setPicked] = useView<GoingFigure | null>('going-figure', null);
  const behind = useMemo(() => (picked ? behindGoing(picked, gone, money, names) : null), [picked, gone, money, names]);
  const button = (figure: GoingFigure, text: string) => (
    <button type="button" className="tabular-nums underline decoration-zinc-600 underline-offset-2 hover:text-white" title="Show the bets behind it" aria-haspopup="dialog" aria-expanded={picked === figure} data-figure={`going|${figure}`} onClick={() => setPicked(picked === figure ? null : figure)}>
      {text}
    </button>
  );
  const net = (n: number) => <span className={`tabular-nums ${n > 0 ? 'text-emerald-400' : n < 0 ? 'text-red-400' : ''}`}>{fmt(n, true)}</span>;
  return (
    <>
      <p data-testid="going-back-line">
        <span className="font-semibold text-zinc-200">Going back</span>
        <OnlyTag />{' '}
        {g.back.units.length ? (
          <>
            · first {button('first', `${g.first.won}–${g.first.lost}`)} {net(g.first.net)} · went back {button('back', `${g.back.won}–${g.back.lost}`)}
            {g.back.pending > 0 && ` (${g.back.pending} pending)`} {net(g.back.net)} · gave it back {button('gave', `${g.gave.length} of ${g.over.length}`)}
          </>
        ) : (
          <span className="text-zinc-500">no bet yet on a player and stat you had already won on in the same game (marked AGAIN when you save one)</span>
        )}
      </p>
      {picked && behind && <BetsPopup key={picked} figure={`going|${picked}`} of={behind} close={() => setPicked(null)} />}
    </>
  );
}
