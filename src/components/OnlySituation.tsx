'use client';

// BT-204: Analytics' switch All · Pregame · Live, and the words every section's title gets while it is on, so a filtered
// number is never read as the whole. The rule is src/lib/situation.ts.

import { createContext, useContext } from 'react';
import type { GroupFilter } from '@/lib/groupFilter';
import { SITUATION_VIEW_LABEL, SITUATION_VIEWS, type SituationView } from '@/lib/situation';

const View = createContext<SituationView>('all');
export const SituationProvider = View.Provider;

/** What a link to the Bets page needs, so it opens the bets the number counted. */
export const situationGroups = (view: SituationView): GroupFilter[] => (view === 'all' ? [] : [{ kind: 'situation', key: view }]);
export const useSituationGroups = () => situationGroups(useContext(View));

/** "Live bets only" next to a title (`short`: "Live only", in a small tile); nothing on All. */
export function OnlyTag({ short, what = 'bets' }: { short?: boolean; what?: string }) {
  const view = useContext(View);
  if (view === 'all') return null;
  return (
    <span className="ml-2 whitespace-nowrap text-xs font-medium normal-case tracking-normal text-sky-300" data-no-picture data-testid="only-situation">
      {SITUATION_VIEW_LABEL[view]} {short ? 'only' : `${what} only`}
    </span>
  );
}

export function SituationSwitch({ view, onChange, label = 'Pregame or live' }: { view: SituationView; onChange(v: SituationView): void; label?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex h-fit rounded-md border border-zinc-700 p-0.5 text-xs" title="A dutch is live when any of its splits is; a rollover or ladder goes by its first bet">
      {SITUATION_VIEWS.map((v) => (
        <button key={v} role="radio" aria-checked={view === v} className={`rounded px-2.5 py-1 ${view === v ? (v === 'all' ? 'bg-zinc-700 font-semibold text-white' : 'bg-sky-500/20 font-semibold text-sky-200') : 'text-zinc-400 hover:text-white'}`} onClick={() => onChange(v)}>
          {SITUATION_VIEW_LABEL[v]}
        </button>
      ))}
    </div>
  );
}
