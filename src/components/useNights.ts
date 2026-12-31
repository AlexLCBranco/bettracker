'use client';

// BT-331: which picks were on a second night of a back-to-back (src/lib/backToBack.ts), for Analytics and the Bets page opened
// from it. Who played for whom is asked for only while that is shown, and once: a finished game never changes.

import { useEffect, useMemo, useState } from 'react';
import type { NightOf } from '@/lib/analytics';
import { nightsOf, type PlayerSides } from '@/lib/backToBack';
import { withBase } from '@/lib/base';
import { BOX_VERSION } from '@/lib/playerBox';
import { MAX_BOXES } from '@/lib/results';
import type { Bet } from '@/lib/types';
import { useApp } from './AppProvider';

let kept: PlayerSides = {};

/** `bets`: the ones shown. `reading`: some of their players' teams are still being asked for. */
export function useNights(on: boolean, bets: Bet[]): { nightOf?: NightOf; reading: boolean } {
  const { bets: all, nba, sameNames } = useApp();
  const [sides, setSides] = useState(kept);
  const nights = useMemo(() => (on ? nightsOf(all, nba, sameNames, sides) : null), [on, all, nba, sameNames, sides]);
  const ids = useMemo(() => nights?.needed(bets).slice(0, MAX_BOXES).join(',') ?? '', [nights, bets]);
  useEffect(() => {
    if (!ids) return;
    let live = true;
    fetch(withBase(`/api/player-sides?ids=${ids}&v=${BOX_VERSION}`))
      .then((r) => (r.ok ? (r.json() as Promise<PlayerSides>) : {}))
      .catch((): PlayerSides => ({}))
      .then((got) => {
        kept = { ...kept, ...got };
        // one that could not be read has nobody in it, and is not asked for again until the page is opened anew
        if (live) setSides((was) => ({ ...was, ...Object.fromEntries(ids.split(',').map((id) => [id, []])), ...got }));
      });
    return () => {
      live = false;
    };
  }, [ids]);
  return { nightOf: nights?.nightOf, reading: !!ids };
}
