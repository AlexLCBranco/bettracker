'use client';

// BT-143: the card on hovering (or focusing) an item of the Banked list: the bets inside it.
import { useLayoutEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { bankedLines } from '@/lib/bankedCard';
import { formatDayMonth } from '@/lib/dates';
import { TONE_CHIP, toneOf } from '@/lib/labelTone';
import { formatMoney, formatOdds } from '@/lib/money';
import { useApp } from './AppProvider';
import { MONEY_TEXT } from './moneyStyle';

const WIDTH = 320;
const GAP = 8;

/** Beside the list when there is room (left first), else under or over the item; always inside the window, never on the item. */
function place(card: HTMLElement, item: HTMLElement, list: HTMLElement) {
  const at = item.getBoundingClientRect();
  const box = list.getBoundingClientRect();
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const left = box.left - 2 * GAP;
  const right = vw - box.right - 2 * GAP;
  const beside = Math.max(left, right) >= WIDTH;
  const room = beside ? (left >= WIDTH ? left : right) : vw - 2 * GAP;
  const set = (cols: number) => {
    card.style.width = `${Math.min(WIDTH * cols, room)}px`;
    card.style.columnCount = cols > 1 ? String(cols) : '';
  };
  // a long ladder, taller than the window: more columns, as many as there is room for
  set(1);
  for (let cols = 2; card.offsetHeight > vh - 2 * GAP && WIDTH * cols <= room; cols++) set(cols);
  const inside = (v: number, size: number, max: number) => Math.max(GAP, Math.min(v, max - size - GAP));
  const w = card.offsetWidth;
  const h = card.offsetHeight;
  if (beside) {
    card.style.left = `${left >= WIDTH ? box.left - GAP - w : box.right + GAP}px`;
    card.style.top = `${inside(at.top, h, vh)}px`;
  } else {
    const under = vh - at.bottom >= h + GAP || vh - at.bottom >= at.top;
    card.style.left = `${inside(at.left, w, vw)}px`;
    card.style.top = `${under ? at.bottom + 4 : at.top - 4 - h}px`;
  }
}

export function BankedCard({ id, rolloverId, item, list }: { id: string; rolloverId: string; item: HTMLElement; list: HTMLElement }) {
  const { bets, dutchNotes, names, labelTones } = useApp();
  const lines = useMemo(() => bankedLines(rolloverId, bets, dutchNotes, names), [rolloverId, bets, dutchNotes, names]);
  const card = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const put = () => card.current && place(card.current, item, list);
    put();
    window.addEventListener('resize', put);
    window.addEventListener('scroll', put, true);
    return () => {
      window.removeEventListener('resize', put);
      window.removeEventListener('scroll', put, true);
    };
  }, [item, list, lines]);
  return createPortal(
    <div
      ref={card}
      id={id}
      role="tooltip"
      className="pointer-events-none fixed z-50 rounded-md border border-zinc-700 bg-zinc-900 p-2 text-xs leading-snug text-zinc-200 shadow-xl [overflow-wrap:anywhere]"
      data-testid="banked-card"
    >
      <ol className="space-y-1.5">
        {lines.map((l) => (
          <li key={l.id} className="break-inside-avoid" data-testid="banked-card-line">
            <span className="font-medium text-zinc-100">{l.pick}</span>
            {l.won && <span className="text-emerald-300"> · won: {l.won}</span>}
            <span className="tabular-nums text-zinc-400">
              {' '}
              @ {formatOdds(l.odds, 2)} · <span className={MONEY_TEXT[l.money]}>{formatMoney(l.stake, l.money)}</span> →{' '}
              <span className={`font-semibold ${MONEY_TEXT[l.paidMoney] || 'text-zinc-100'}`}>{formatMoney(l.paid, l.paidMoney)}</span>
              {l.ended && ` (${l.ended})`} · {formatDayMonth(l.date)}
            </span>
            {l.label && <span className={`ml-1.5 rounded px-1 text-[10px] font-bold uppercase leading-4 tracking-wide ${TONE_CHIP[toneOf(labelTones, l.label)]}`}>{l.label}</span>}
          </li>
        ))}
      </ol>
      <p className="mt-2 border-t border-zinc-800 pt-1.5 text-zinc-500">Click to open it on the Bets page</p>
    </div>,
    document.body,
  );
}
