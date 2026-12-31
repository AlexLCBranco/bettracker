'use client';

// BT-335, BT-350: in the bet and dutch windows and in the rail: how he does on the spot just picked, as loud when it pays or
// is level as when he keeps losing on it. It stops nothing.

import { useMemo } from 'react';
import { todayISO } from '@/lib/dates';
import { byMoney } from '@/lib/scope';
import { spotPicks } from '@/lib/spotRecord';
import { recordText, SPOT_SAYS, spotBasis, spotsNow, type SpotNow, type SpotState } from '@/lib/spotWarning';
import { useApp } from './AppProvider';
import { useJudged } from './BadInfo';
import { useMoneyScope } from './Money';

export const WARNING = 'text-xs font-semibold text-red-400 [overflow-wrap:anywhere]';

export const SPOT_TEXT: Record<SpotState, string> = { bad: 'text-red-400', good: 'text-emerald-400', level: 'text-amber-300' };
const BOX: Record<SpotState, string> = { bad: 'border-red-500 bg-red-500/10', good: 'border-emerald-500 bg-emerald-500/10', level: 'border-amber-400 bg-amber-400/10' };

/** The note itself; nothing while the spot has no state. `named`: with the spot's name over it. */
export function SpotNote({ of: { state, label, record }, named = false, className = '' }: { of: SpotNow; named?: boolean; className?: string }) {
  if (!state) return null;
  return (
    <div className={`rounded border-l-4 px-2 py-1 [overflow-wrap:anywhere] ${BOX[state]} ${className}`} role="status" data-testid="spot-warning" data-state={state}>
      {named && <p className="text-xs font-semibold text-zinc-300">{label}</p>}
      <p className={`text-sm font-bold leading-6 ${SPOT_TEXT[state]}`} data-testid="spot-says">
        <span className="text-xl tabular-nums" title="Won – lost">{recordText(record)}</span>
        {` · ${SPOT_SAYS[state]}`}
      </p>
      <p className="text-[11px] leading-4 text-zinc-400">{spotBasis(record)}</p>
    </div>
  );
}

/** Of the bets the money switch shows, as in the panel and on Analytics. */
export function SpotWarning({ of, className = '' }: { of: { spot?: string; market?: string }[]; className?: string }) {
  const { bets: every, names } = useApp();
  const bets = useJudged(every);
  const [scope] = useMoneyScope();
  const some = of.some((x) => x.spot?.trim());
  const picks = useMemo(() => (some ? spotPicks(byMoney(bets, scope)) : []), [some, bets, scope]);
  return some ? spotsNow(picks, of, todayISO(), names).map((x) => <SpotNote key={x.key} of={x} named className={className} />) : null;
}
