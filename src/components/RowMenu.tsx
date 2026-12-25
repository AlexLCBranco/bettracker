'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/** `settle`: a settle action. Its click stops at the menu, so the selection can move on to the next row as after a settle. */
export type MenuItem = { label: string; icon: string; onClick(): void; danger?: boolean; settle?: boolean };

type Place = { top?: number; bottom?: number; left?: number; right?: number };

/** BT-154: these keep the browser's own menu ("open in new tab", paste). */
const OWN_MENU = 'a, input, textarea, select, [contenteditable=true], [role=dialog], [role=menu]';
/** What a menu belongs to: a table row, or a card (the PP board). */
const ROWS = 'tr, [data-menu-row]';
const WIDTH = 208;

/** About how tall the menu will be (a long label wraps). */
const heightOf = (items: MenuItem[]) => items.reduce((n, it) => n + 28 + 16 * Math.floor(it.label.length / 26), 10);

/** At the mouse: down from it, up from it near the bottom of the window, and always inside the window. */
function atMouse(x: number, y: number, height: number): Place {
  const left = Math.max(8, Math.min(x, window.innerWidth - WIDTH - 8));
  if (y + height <= window.innerHeight) return { top: y, left };
  if (y >= height) return { bottom: window.innerHeight - y, left };
  return { top: Math.max(8, window.innerHeight - height - 8), left };
}

/**
 * "⋯": the row's less used actions (Duplicate, Delete), so the actions column stays narrow (BT-15). BT-154: a right-click
 * anywhere on its table row opens the same menu at the mouse, after `onPoint` (which selects the row). `bare`: no "⋯"
 * button, the right-click only (a split, a leg, a day's heading).
 */
export function RowMenu({ label, items, bare, onPoint }: { label: string; items: MenuItem[]; bare?: boolean; onPoint?(): void }) {
  // BT-24: drawn in a portal on <body> with a fixed position. Inside the sticky actions cell (z-index 1) the next rows'
  // sticky cells painted over it. Closes on a scroll that moves its button or a click elsewhere.
  const [at, setAt] = useState<Place | null>(null);
  const open = at != null;
  const box = useRef<HTMLSpanElement>(null);
  const menu = useRef<HTMLSpanElement>(null);
  const toggle = () => {
    const r = box.current?.getBoundingClientRect();
    if (open || !r) return setAt(null);
    // opens upward when it would run past the bottom of the window
    const right = window.innerWidth - r.right;
    setAt(r.bottom + 4 + heightOf(items) > window.innerHeight ? { bottom: window.innerHeight - r.top + 4, right } : { top: r.bottom + 4, right });
  };

  const point = useRef<(e: MouseEvent) => void>(() => {});
  useEffect(() => {
    point.current = (e) => {
      // Shift+right-click: the browser's own menu, on anything
      if (e.shiftKey || !items.length || (e.target as HTMLElement).closest(OWN_MENU)) return;
      e.preventDefault();
      onPoint?.();
      setAt(atMouse(e.clientX, e.clientY, heightOf(items)));
    };
  });
  useEffect(() => {
    const row = box.current?.closest<HTMLElement>(ROWS);
    const onContext = (e: MouseEvent) => point.current(e);
    row?.addEventListener('contextmenu', onContext);
    return () => row?.removeEventListener('contextmenu', onContext);
  }, []);

  useEffect(() => {
    if (!open) return;
    // the menu itself, not its first item: that can be "Won", and a stray Enter must not settle a bet
    menu.current?.focus({ preventScroll: true });
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && !menu.current?.contains(e.target as Node) && setAt(null);
    // only a scroll that moves the row: leaving the search box scrolls that input (BT-24), and the last scroll of a
    // wheel or a jump can be told after the click that opened the menu
    const place = () => box.current?.closest(ROWS)?.getBoundingClientRect().top;
    const top = place();
    const close = () => {
      if (place() !== top) setAt(null);
    };
    document.addEventListener('mousedown', away);
    window.addEventListener('scroll', close, true);
    return () => {
      document.removeEventListener('mousedown', away);
      window.removeEventListener('scroll', close, true);
    };
  }, [open]);

  return (
    <span ref={box} className={bare ? 'hidden' : 'relative inline-flex'}>
      {!bare && (
        <button className="rounded px-1.5 py-0.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-white" title={label} aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={toggle}>
          ⋯
        </button>
      )}
      {open &&
        createPortal(
          <span
            ref={menu}
            role="menu"
            aria-label={label}
            tabIndex={-1}
            style={at}
            className={`fixed z-50 flex ${at.left == null ? 'w-44' : 'w-52'} flex-col rounded-md border border-zinc-700 bg-zinc-900 py-1 text-left text-xs shadow-xl outline-none`}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                setAt(null);
              } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                e.stopPropagation();
                const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[role=menuitem]')];
                const i = all.indexOf(document.activeElement as HTMLElement);
                const down = e.key === 'ArrowDown';
                all[i < 0 ? (down ? 0 : all.length - 1) : (i + (down ? 1 : -1) + all.length) % all.length]?.focus();
              }
            }}
          >
            {items.map((it, i) => (
              <button
                key={`${i}-${it.label}`}
                role="menuitem"
                aria-label={it.label}
                className={`flex items-center gap-2 px-3 py-1.5 text-left hover:bg-zinc-800 focus:bg-zinc-800 focus:outline-none ${it.danger ? 'text-red-300' : 'text-zinc-200'} ${items[i + 1] && it.settle && !items[i + 1]!.settle ? 'border-b border-zinc-700' : ''}`}
                onClick={(e) => {
                  if (it.settle) e.stopPropagation();
                  setAt(null);
                  it.onClick();
                }}
              >
                <span className="w-4 shrink-0 text-center">{it.icon}</span>
                <span className="min-w-0 [overflow-wrap:anywhere]">{it.label}</span>
              </button>
            ))}
          </span>,
          document.body,
        )}
    </span>
  );
}
