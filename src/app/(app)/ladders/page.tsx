'use client';

// BT-139: the Ladders page. Log: every ladder, playing and finished, with the Bets log's own rows and actions, and
// their record. Sim: the simulator (BT-36). It stores nothing of its own: these are the bets the Bets log shows.

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { LadderLog } from '@/components/LadderLog';
import { LadderSim } from '@/components/LadderSim';
import { useRailRoom } from '@/components/railRoom';
import { views } from '@/lib/viewHistory';

const TABS = { log: 'Log', sim: 'Sim' } as const;
type Tab = keyof typeof TABS;

export default function LaddersPage() {
  // the tab is in the address (/ladders?tab=sim), read on the client
  return (
    <Suspense fallback={<p className="py-10 text-center text-sm text-zinc-500">Loading…</p>}>
      <Ladders />
    </Suspense>
  );
}

function Ladders() {
  const tab: Tab = useSearchParams().get('tab') === 'sim' ? 'sim' : 'log';
  const setTab = (t: Tab) => t !== tab && views.go(t === 'sim' ? '/ladders?tab=sim' : '/ladders');
  // BT-219: with room for it, the Log's panel stands at the right from the page's top down, beside the title too
  const wide = useRailRoom() && tab === 'log';
  return (
    <div className={wide ? 'grid grid-cols-[1434px_minmax(0,1fr)] grid-rows-[auto_auto_1fr] gap-x-3 gap-y-4' : 'space-y-4'}>
      <h1 className="text-2xl font-bold">Ladders</h1>
      <div role="tablist" aria-label="Ladders" className="flex items-center gap-1 border-b border-zinc-800">
        {(Object.keys(TABS) as Tab[]).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            className={`-mb-px border-b-2 px-3 py-1.5 text-sm ${tab === t ? 'border-emerald-500 font-semibold text-white' : 'border-transparent text-zinc-400 hover:text-white'}`}
            onClick={() => setTab(t)}
          >
            {TABS[t]}
          </button>
        ))}
      </div>
      {tab === 'sim' ? <LadderSim /> : <LadderLog openSim={() => setTab('sim')} />}
    </div>
  );
}
