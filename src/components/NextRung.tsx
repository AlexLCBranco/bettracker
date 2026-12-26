'use client';

// BT-241: the right column of the Ladders page: the next rung of the ladder on the left, typed right there. The next rung
// (or the first bet of a ladder that waits) is the bet window's own form in fewer boxes (RungForm); a rung being played
// takes more legs through the ladder's "add a leg" box (AddLeg). With no ladder: what one can be started from.

import { useRef, useState, type ReactNode } from 'react';
import type { LadderItem } from '@/lib/ladderLog';
import { plannedOf } from '@/lib/ladderPlan';
import { playingDutch, playingRung } from '@/lib/ladderLegs';
import type { LadderSeed } from '@/lib/ladderSeed';
import type { RungPays } from '@/lib/nextRung';
import { asRung, chainOrder } from '@/lib/rollover';
import { formatOdds } from '@/lib/money';
import { AddLeg } from './AddLeg';
import { useApp } from './AppProvider';
import { RungForm, type RungDraft, type RungProps } from './BetFormModal';
import { LadderReady } from './LadderReady';
import { firstBetOf } from './NewLadder';
import type { Rollover } from './useRollover';

const Column = ({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) => (
  <section className="card min-w-0 space-y-3 p-4" aria-label="Next rung" data-testid="next-rung-column">
    <h2 className="text-lg font-semibold">
      {title}
      {sub && <span className="ml-2 text-sm font-normal text-zinc-400">{sub}</span>}
    </h2>
    {children}
  </section>
);

/** The rung being played: more legs on it, or a planned pick as one. */
function PlayingRung({ item, rollover, onPays }: { item: LadderItem; rollover: Rollover; onPays(p: RungPays | null): void }) {
  const chain = item.bets;
  const n = item.summary.rungs.length;
  const dutch = playingDutch(chain);
  const rung = dutch ? asRung(dutch) : playingRung(chain);
  const picks = plannedOf(chain);
  const pick = rollover.legFor === item.id ? rollover.legPick : null;
  return (
    <Column title={`Rung ${n}`} sub="being played">
      {!rung ? (
        <p className="text-sm text-zinc-400">Settle it on the left: the next rung comes when it has won.</p>
      ) : (
        <>
          <p className="text-sm text-zinc-400">Add a leg to it: same stake, the odds multiply. The next rung comes when it has won.</p>
          {picks.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5" data-testid="rung-picks">
              <span className="text-xs text-zinc-400">Planned:</span>
              {picks.map((p) => (
                <button key={p.id} type="button" className={`rounded border px-2 py-1 text-left text-xs [overflow-wrap:anywhere] ${pick?.id === p.id ? 'border-indigo-400 bg-indigo-600/40 text-white' : 'border-dashed border-zinc-600 text-zinc-200 hover:border-zinc-400'}`} aria-pressed={pick?.id === p.id} title="Fill it in as the next leg" onClick={() => (pick?.id === p.id ? rollover.closeLeg() : rollover.placePlanned(chain, p))}>
                  {p.selection}
                  {p.odds != null && <span className="ml-1.5 tabular-nums text-zinc-400">{formatOdds(p.odds)}</span>}
                </button>
              ))}
            </div>
          )}
          <AddLeg key={`${rung.id}:${pick?.id ?? ''}`} chain={chain} rung={rung} pick={pick} onAdd={(legs) => rollover.putLeg(chain, legs)} onClose={rollover.closeLeg} onPays={onPays} />
        </>
      )}
    </Column>
  );
}

/** `drafts`: what was typed for each ladder's next rung, kept while another one, or the window, is open. */
export function NextRung({ item, seed, rollover, onPays, onNew }: { item?: LadderItem; seed?: LadderSeed; rollover: Rollover; onPays(p: RungPays | null): void; onNew(): void }) {
  const { form, openNew, readyLadders } = useApp();
  const drafts = useRef(new Map<string, RungDraft>());
  // a rung placed or a box closed starts the form again
  const [round, setRound] = useState(0);
  if (!item && !seed)
    return (
      <Column title="Start a ladder">
        <p className="text-sm text-zinc-400">{readyLadders.length ? 'These wins can start one:' : 'No win is waiting for one. Start from any win, a pending bet or an amount.'}</p>
        <LadderReady />
        <button type="button" className="btn btn-primary w-full justify-center py-3 text-lg font-semibold" onClick={onNew} data-testid="start-new-ladder">
          New ladder
        </button>
      </Column>
    );
  if (item && item.summary.outcome !== 'open') return <PlayingRung item={item} rollover={rollover} onPays={onPays} />;
  const n = item ? item.summary.rungs.length + 1 : 1;
  const id = `${item?.id ?? seed!.id}:${n}`;
  const first = seed && firstBetOf(seed);
  const chain = item?.bets;
  const props: RungProps = {
    n,
    req: chain ? { mode: 'new', prefill: { book: chainOrder(chain).at(-1)!.book }, rollover: rollover.nextRung(chain), key: 0 } : { mode: 'new', prefill: first![0], ladder: first![2], from: first![3], key: 0 },
    picks: chain ? plannedOf(chain) : [],
    draft: undefined,
    keep: () => undefined,
    place: chain && ((used) => rollover.placeRung(chain, used)),
    more: (typed, used, carried) => (chain ? rollover.addLeg(chain, undefined, used, { form: typed, carried }) : openNew({ ...typed }, undefined, first![2], first![3], undefined, carried)),
    onPays,
  };
  return (
    <Column title={`Rung ${n}`} sub={item ? 'next' : 'its first bet'}>
      {/* one place to type at a time: under the window, the page's boxes wait */}
      {form ? <p className="text-sm text-zinc-400">Open in the window.</p> : <Kept key={`${id}:${item ? item.summary.banked : seed!.amount}:${round}`} id={id} drafts={drafts} again={() => setRound((r) => r + 1)} props={props} />}
    </Column>
  );
}

function Kept({ id, drafts, again, props }: { id: string; drafts: React.RefObject<Map<string, RungDraft>>; again(): void; props: RungProps }) {
  // read once, as the form opens
  const [draft] = useState(() => drafts.current.get(id));
  return (
    <RungForm
      {...props}
      draft={draft}
      keep={(d) => {
        if (d) return void drafts.current.set(id, d);
        drafts.current.delete(id);
        again();
      }}
    />
  );
}
