'use client';

// BT-335: in the bet and dutch windows: he keeps losing on the spot just picked. It says so and stops nothing.

import { useMemo } from 'react';
import { todayISO } from '@/lib/dates';
import { byMoney } from '@/lib/scope';
import { spotPicks } from '@/lib/spotRecord';
import { spotsNow, warningText } from '@/lib/spotWarning';
import { useApp } from './AppProvider';
import { useJudged } from './BadInfo';
import { useMoneyScope } from './Money';

export const WARNING = 'text-xs font-semibold text-red-400 [overflow-wrap:anywhere]';

/** Of the bets the money switch shows, as in the panel and on Analytics. */
export function SpotWarning({ of, className = '' }: { of: { spot?: string; market?: string }[]; className?: string }) {
  const { bets: every, names } = useApp();
  const bets = useJudged(every);
  const [scope] = useMoneyScope();
  const some = of.some((x) => x.spot?.trim());
  const picks = useMemo(() => (some ? spotPicks(byMoney(bets, scope)) : []), [some, bets, scope]);
  const bad = some ? spotsNow(picks, of, todayISO(), names).filter((x) => x.bad) : [];
  return bad.map((x) => (
    <p key={x.key} className={`${WARNING} ${className}`} role="status" data-testid="spot-warning">
      {x.label}: {warningText(x.record)}
    </p>
  ));
}
