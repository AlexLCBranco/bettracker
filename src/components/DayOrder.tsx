'use client';

// BT-203: "Order: by game" on a day's band: one choice for every day, a step of ← →, kept in this browser.

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { DAY_ORDERS, ORDER_LABEL, readOrder, type DayOrder } from '@/lib/dayOrder';
import { useView } from './useView';

const STORE = 'bettracker.day-order';
const never = () => () => {};
const load = () => {
  try {
    return localStorage.getItem(STORE);
  } catch {
    return null;
  }
};

export interface OrderControl {
  order: DayOrder;
  pick(o: DayOrder): void;
}

export function useDayOrder(): OrderControl {
  // undefined while the server's page is taken over: nothing is known yet, so nothing is kept
  const kept = useSyncExternalStore<string | null | undefined>(never, load, () => undefined);
  const [order, setOrder] = useView<DayOrder>('day-order', readOrder(kept));
  const ready = kept !== undefined;
  // the view starts with what was kept, so ← goes back to that and not to what is kept later
  useEffect(() => {
    if (ready) setOrder((o) => o, 'quiet');
  }, [ready, setOrder]);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORE, order);
    } catch {
      // full or blocked: a reload starts with today's order
    }
  }, [ready, order]);
  return { order, pick: useCallback((o) => setOrder(o), [setOrder]) };
}

const WIDTH = 176;

export function DayOrderButton({ control }: { control: OrderControl }) {
  const [at, setAt] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const open = at !== null;
  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>('[aria-checked=true]')?.focus({ preventScroll: true });
    const top = button.current?.getBoundingClientRect().top;
    const moved = () => {
      if (button.current?.getBoundingClientRect().top !== top) setAt(null);
    };
    const away = (e: MouseEvent) => {
      if (!menu.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setAt(null);
    };
    document.addEventListener('mousedown', away);
    window.addEventListener('scroll', moved, true);
    window.addEventListener('resize', moved);
    return () => {
      document.removeEventListener('mousedown', away);
      window.removeEventListener('scroll', moved, true);
      window.removeEventListener('resize', moved);
    };
  }, [open]);
  const name = ORDER_LABEL[control.order];
  const close = () => {
    setAt(null);
    button.current?.focus({ preventScroll: true });
  };
  return (
    <>
      <button
        ref={button}
        type="button"
        className={`ml-2 rounded px-1 text-[10px] font-semibold leading-4 ${control.order === 'added' ? 'text-zinc-500 hover:bg-zinc-800 hover:text-white' : 'bg-sky-500/25 text-sky-100'}`}
        title="The order of each day's bets, the same for every day"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          if (open) return setAt(null);
          const r = e.currentTarget.getBoundingClientRect();
          const left = Math.max(8, Math.min(r.left, window.innerWidth - WIDTH - 8));
          setAt(r.bottom + 4 + DAY_ORDERS.length * 28 + 10 > window.innerHeight ? { left, bottom: window.innerHeight - r.top + 4 } : { left, top: r.bottom + 4 });
        }}
        data-testid="day-order"
      >
        Order: {name.charAt(0).toLowerCase() + name.slice(1)}
      </button>
      {at &&
        createPortal(
          <div
            ref={menu}
            role="menu"
            aria-label="Order of each day's bets"
            className="fixed z-50 flex flex-col rounded-md border border-zinc-700 bg-zinc-900 py-1 text-left text-xs shadow-xl"
            style={{ ...at, width: WIDTH }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                close();
              } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                e.stopPropagation();
                const items = [...e.currentTarget.querySelectorAll<HTMLElement>('[role=menuitemradio]')];
                const i = items.indexOf(document.activeElement as HTMLElement);
                items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
              }
            }}
          >
            {DAY_ORDERS.map((o) => (
              <button
                key={o}
                type="button"
                role="menuitemradio"
                aria-checked={o === control.order}
                className={`flex h-7 items-center gap-2 px-3 text-left hover:bg-zinc-800 focus:bg-zinc-800 focus:outline-none ${o === control.order ? 'text-sky-200' : 'text-zinc-200'}`}
                onClick={() => {
                  close();
                  control.pick(o);
                }}
              >
                <span aria-hidden className="w-3 shrink-0">
                  {o === control.order ? '✓' : ''}
                </span>
                {ORDER_LABEL[o]}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
