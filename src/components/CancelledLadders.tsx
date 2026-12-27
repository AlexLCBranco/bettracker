'use client';

// BT-264: what is left of a cancelled ladder: the chip on the bets that were in it, their story in the panel at the right,
// and the list under the Ladders page's record. The words are src/lib/ladderCancel.ts.

import Link from 'next/link';
import { useMemo } from 'react';
import { formatDate } from '@/lib/dates';
import { dutchTexts } from '@/lib/dutchNotes';
import { cancelledEnd, cancelledLadders, cancelledStory, placedKey, type CancelledItem, type StoryPart } from '@/lib/ladderCancel';
import { formatMoney, type MoneyScope } from '@/lib/money';
import type { Bet } from '@/lib/types';
import { useApp } from './AppProvider';
import { MONEY_TEXT } from './moneyStyle';
import { useOpenRow } from './useOpenLadder';
import { useView } from './useView';

export const CANCEL_TITLE = 'Undo the ladder: its bets stay as plain bets, and its money goes back where it came from';

/** The cancelled ladders these bets were in, the last one first. */
function useCancelledOf(bets: Bet[]): CancelledItem[] {
  const { bets: all, batches, dutchNotes, names } = useApp();
  const ids = [...new Set(bets.flatMap((b) => (b.cancelled ?? []).map((c) => c.ladder)))].join(' ');
  return useMemo(() => (ids ? cancelledLadders({ bets: all, batches, dutchNotes, names }).filter((x) => ids.split(' ').includes(x.id)) : []), [ids, all, batches, dutchNotes, names]);
}

const plain = (parts: StoryPart[]) => parts.map((p) => p.text).join('');

export function CancelledChip({ bets }: { bets: Bet[] }) {
  return bets.some((b) => b.cancelled?.length) ? <Chip bets={bets} /> : null;
}

function Chip({ bets }: { bets: Bet[] }) {
  const items = useCancelledOf(bets);
  return (
    <span className="ml-1 inline-block whitespace-nowrap rounded border border-zinc-600 px-1 text-[10px] font-bold leading-4 text-zinc-300" title={items.map((x) => plain(cancelledStory(x))).join('\n')} data-testid="cancelled-chip">
      Cancelled ladder
    </span>
  );
}

const NAME = 'text-left text-zinc-200 underline decoration-zinc-600 underline-offset-2 [overflow-wrap:anywhere] hover:text-white';

/** A name that opens its bet, or the page it is on; only the name when there is nothing to open. */
function Name({ part }: { part: StoryPart }) {
  const openRow = useOpenRow();
  const { row, path, text } = part;
  if (row)
    return (
      <button type="button" className={`inline ${NAME}`} title="Show that bet" onClick={() => openRow(row.key, row.bets)}>
        {text}
      </button>
    );
  return path ? (
    <Link href={path} className={NAME}>
      {text}
    </Link>
  ) : (
    <>{text}</>
  );
}

export function CancelledStories({ bets }: { bets: Bet[] }) {
  const { dutchNotes } = useApp();
  const items = useCancelledOf(bets);
  if (!items.length) return null;
  return (
    <section className="space-y-1 text-xs leading-5 text-zinc-400" aria-label="Cancelled ladder" data-testid="cancelled-story">
      {items.map((x) => (
        <div key={x.id}>
          <p className="[overflow-wrap:anywhere]">
            {cancelledStory(x).map((part, i) => (
              <Name key={i} part={part} />
            ))}
          </p>
          {/* the notes written on the ladder itself have no other place now */}
          {Object.values(dutchTexts(dutchNotes[x.id])).filter((t) => t.trim()).map((t, i) => (
            <p key={i} className="whitespace-pre-wrap [overflow-wrap:anywhere]">
              Its note: {t}
            </p>
          ))}
        </div>
      ))}
    </section>
  );
}

/** "Cancelled: 1", which opens the list. They are in no other figure of the page. */
export function CancelledList({ scope }: { scope: MoneyScope }) {
  const { bets, batches, dutchNotes, names, ladderSeeds } = useApp();
  const [open, setOpen] = useView('cancelled-open', false);
  const items = useMemo(
    () => cancelledLadders({ bets, batches, dutchNotes, names }, ladderSeeds).filter((x) => scope === 'both' || x.money === scope || (scope === 'real' && x.money === 'bonus')),
    [bets, batches, dutchNotes, names, ladderSeeds, scope],
  );
  if (!items.length) return null;
  return (
    <section className="px-2 text-sm text-zinc-400" aria-label="Cancelled ladders" data-testid="ladders-cancelled">
      <button type="button" className="hover:text-white" aria-expanded={open} title="Ladders undone before they got going: in no other figure here" onClick={() => setOpen(!open)} data-testid="cancelled-toggle">
        <span aria-hidden className="mr-1.5 text-xs">{open ? '▾' : '▸'}</span>
        Cancelled: {items.length}
      </button>
      {open && (
        <table className="mt-2 w-full max-w-5xl text-sm">
          <thead>
            <tr className="border-b border-zinc-800 text-left text-xs text-zinc-400">
              {['Cancelled', 'Started from', 'How it ended'].map((h) => (
                <th key={h} className="py-2 pr-3 font-medium">
                  {h}
                </th>
              ))}
              {['In', 'Back'].map((h) => (
                <th key={h} className="py-2 pl-3 text-right font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((x) => (
              <tr key={x.id} className="border-b border-zinc-900 align-top text-zinc-300" data-testid="cancelled-row" data-ladder={x.id}>
                <td className="whitespace-nowrap py-2 pr-3 tabular-nums">{formatDate(x.on)}</td>
                <td className="py-2 pr-3">
                  <Name part={{ text: x.name || '-', row: x.from?.row ?? undefined, path: x.from?.path }} />
                </td>
                <td className="py-2 pr-3">{x.placed.length ? <Name part={{ text: cancelledEnd(x), row: { key: placedKey(x.placed), bets: x.placed } }} /> : cancelledEnd(x)}</td>
                <td className={`whitespace-nowrap py-2 pl-3 text-right tabular-nums ${MONEY_TEXT[x.money] || ''}`}>{x.lost ? '-' : formatMoney(x.in, x.money)}</td>
                <td className={`whitespace-nowrap py-2 pl-3 text-right tabular-nums ${MONEY_TEXT[x.backMoney] || ''}`}>{x.lost ? '-' : formatMoney(x.back, x.backMoney)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
