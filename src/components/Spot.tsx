'use client';

// BT-333: picking a spot: the box of every form, the window of "Set spot…", and the list with its names (Settings).

import { useState } from 'react';
import { SPOT, spotCounts, spotKey, spotOfBets, spotText } from '@/lib/spot';
import { samePicks, spotChanges } from '@/lib/spotEdit';
import type { Bet, Leg } from '@/lib/types';
import { useApp } from './AppProvider';
import { Autocomplete } from './Autocomplete';
import type { MenuItem } from './RowMenu';

/** The box, and the spots he uses most as chips while it is empty (no list then, which would cover them). `chips` 0: the list in their place. */
export function SpotBox({ value, onChange, label = SPOT, small, chips = 6, placeholder, autoFocus }: { value: string; onChange(v: string): void; label?: string; small?: boolean; chips?: number; placeholder?: string; autoFocus?: boolean }) {
  const { suggestFor, listFor } = useApp();
  const most = value.trim() ? [] : listFor('spot').slice(0, chips);
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-1" data-testid="spot-box">
      <span className={small ? 'w-52' : 'w-72 max-w-full'}>
        <Autocomplete autoFocus={autoFocus} className={small ? 'field py-0.5 text-xs' : 'field'} value={value} onChange={onChange} openList={chips ? undefined : () => listFor('spot')} getSuggestions={(q) => (chips && !q.trim() ? [] : suggestFor('spot', q))} aria-label={label} placeholder={placeholder} title="The kind of situation it is, in a few words: not the market. A new one joins your list." />
      </span>
      {most.map((s) => (
        <button key={s} type="button" className="rounded border border-zinc-700 px-1.5 text-left text-[11px] leading-5 text-zinc-300 [overflow-wrap:anywhere] hover:border-zinc-500 hover:text-white" onClick={() => onChange(s)} data-testid="spot-pick">
          {s}
        </button>
      ))}
    </span>
  );
}

/** Puts a spot ('' takes it off) on every pick of these bets, or on these legs of them, as one undo step; the other half of a split shot has the same picks. */
export function useSetSpot() {
  const { allBets, update, undoGroup, notify } = useApp();
  return (bets: Pick<Bet, 'id'>[], spot: string, legs?: Leg[]) => {
    const ids = new Set(bets.map((b) => b.id));
    const mine = allBets.filter((b) => ids.has(b.id));
    const halves = new Set(mine.flatMap((b) => (b.splitFrom ? [b.splitFrom.id] : [])));
    const all = [...mine, ...allBets.filter((b) => !ids.has(b.id) && b.splitFrom && halves.has(b.splitFrom.id))];
    const picks = legs ?? mine.flatMap((b) => b.legs);
    const changes = spotChanges(all, spot, samePicks(picks));
    const name = spotText(spot);
    if (!picks.length) return notify(`No pick to put a ${SPOT.toLowerCase()} on: enter its legs first`, 'error');
    if (!changes.length) return;
    const said = name ? `${SPOT}: ${name}` : `${SPOT} taken off`;
    void undoGroup(said, undefined, () => Promise.all(changes.map((c) => update(c.id, c.patch, {}).catch(() => undefined)))).then(() => notify(said));
  };
}

/** The menu's "Set spot…", for a row's bets or some legs of them. */
export function useSpotItem(): (bets: Bet[], legs?: Leg[]) => MenuItem[] {
  const { askSpot } = useApp();
  return (bets, legs) => (bets.some((b) => b.legs.length) ? [{ label: `Set ${SPOT.toLowerCase()}…`, icon: '◉', onClick: () => askSpot({ bets, legs }) }] : []);
}

export function SpotWindow() {
  const { spotAsk } = useApp();
  return spotAsk && <Asking key={(spotAsk.legs ?? spotAsk.bets).map((x) => x.id).join()} ask={spotAsk} />;
}

function Asking({ ask: { bets, legs } }: { ask: { bets: Bet[]; legs?: Leg[] } }) {
  const { askSpot } = useApp();
  const set = useSetSpot();
  const was = spotOfBets(legs ? [{ legs }] : bets);
  const [text, setText] = useState(was);
  const close = () => askSpot(null);
  const put = (v: string) => {
    close();
    set(bets, v, legs);
  };
  const names = [...new Set((legs ?? bets.flatMap((b) => b.legs)).map((l) => l.selection.trim()).filter(Boolean))];
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/70 p-4 pt-40" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <form
        role="dialog"
        aria-modal="true"
        aria-label={`Set ${SPOT.toLowerCase()}`}
        className="card w-full max-w-lg space-y-3 p-5"
        data-testid="spot-window"
        onKeyDown={(e) => {
          if (e.key !== 'Escape' || e.defaultPrevented) return;
          e.stopPropagation();
          close();
        }}
        onSubmit={(e) => {
          e.preventDefault();
          put(text);
        }}
      >
        <h2 className="text-base font-semibold text-zinc-100">{SPOT}</h2>
        <p className="text-sm text-zinc-400 [overflow-wrap:anywhere]">{names.join(' · ')}</p>
        <SpotBox autoFocus value={text} onChange={setText} chips={8} placeholder="opponent missing key players" />
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn btn-primary" disabled={!text.trim()}>
            Save
          </button>
          {was && (
            <button type="button" className="btn" onClick={() => put('')}>
              Take it off
            </button>
          )}
          <button type="button" className="btn ml-auto" onClick={close}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

/** Every spot with its name to change: the name of another one joins the two. */
export function SpotNames() {
  const { allBets, listFor } = useApp();
  const rows = spotCounts(allBets, listFor('spot', 'all'));
  if (!rows.length) return <p className="text-xs text-zinc-500">No spots yet: pick or type one on a bet.</p>;
  return (
    <ul className="max-h-96 space-y-1 overflow-y-auto pr-2" data-testid="spot-names">
      {rows.map((r) => (
        <SpotName key={r.spot} {...r} all={rows.map((x) => x.spot)} />
      ))}
    </ul>
  );
}

function SpotName({ spot, picks, all }: { spot: string; picks: number; all: string[] }) {
  const { renameSpot } = useApp();
  const [text, setText] = useState<string | null>(null);
  const to = spotText(text ?? '');
  const joins = all.find((s) => s !== spot && spotKey(s) === spotKey(to));
  return (
    <li className="flex flex-wrap items-center gap-2 text-sm" data-testid="spot-name">
      {text == null ? (
        <>
          <span className="min-w-0 flex-1 text-zinc-200 [overflow-wrap:anywhere]">{spot}</span>
          <span className="text-xs tabular-nums text-zinc-500">
            {picks} {picks === 1 ? 'pick' : 'picks'}
          </span>
          <button type="button" className="text-xs text-sky-300 hover:underline" onClick={() => setText(spot)} aria-label={`Rename ${spot}`}>
            Rename or join
          </button>
        </>
      ) : (
        <form
          className="flex w-full flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setText(null);
            if (to && to !== spot) renameSpot(spot, joins ?? to);
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Escape' || e.defaultPrevented) return;
            e.stopPropagation();
            setText(null);
          }}
        >
          <span className="w-72">
            <Autocomplete autoFocus className="field py-0.5 text-sm" value={text} onChange={setText} getSuggestions={(q) => all.filter((s) => s !== spot && spotKey(s).includes(spotKey(q)))} aria-label={`New name for ${spot}`} />
          </span>
          <button type="submit" className="btn py-0.5 text-xs" disabled={!to || to === spot}>
            {joins ? 'Join' : 'Rename'}
          </button>
          <button type="button" className="text-xs text-zinc-400 hover:text-white" onClick={() => setText(null)}>
            Cancel
          </button>
          {joins && <span className="text-xs text-amber-300">Joins “{joins}”: one spot from then on</span>}
        </form>
      )}
    </li>
  );
}
