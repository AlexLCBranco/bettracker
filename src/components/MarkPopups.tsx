'use client';

// BT-226: the pop-up of the marks in the "Tonight" list, as on calendarkit (its src/slate/tooltip.tsx and tooltip.css,
// whose colours these are): one at a time, over the panel and never inside it, so nothing of it is cut and no line moves.
// A hover shows it, a click keeps it until a click elsewhere, Escape or a second click.

import { createContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { nightsTip, shortDate, tvTip, type MarkTip, type TipDay } from '@/lib/markTip';
import { useApp } from './AppProvider';

const GAP = 6;
/** The top bar, which the pop-up never covers. */
const BAR = 60;
/** The way from the mark to the pop-up. */
const TRAVEL_MS = 300;

interface MarkOf {
  /** The NBA's id of the game the mark is on. */
  game: string;
  team: string;
  tv: boolean;
}

export const MarkContext = createContext<{
  show(el: HTMLElement, of: MarkOf): void;
  leave(): void;
  pin(el: HTMLElement, of: MarkOf): void;
} | null>(null);

interface Open {
  el: HTMLElement;
  of: MarkOf;
  pinned: boolean;
}

export function MarkPopups({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<Open | null>(null);
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  const actions = useMemo(() => {
    const keep = () => clearTimeout(closing.current);
    return {
      keep,
      show(el: HTMLElement, of: MarkOf) {
        // a kept one waits for its own end: a hover elsewhere opens nothing
        setOpen((o) => (o?.pinned ? o : { el, of, pinned: false }));
        keep();
      },
      leave() {
        keep();
        closing.current = setTimeout(() => setOpen((o) => (o?.pinned ? o : null)), TRAVEL_MS);
      },
      pin(el: HTMLElement, of: MarkOf) {
        keep();
        setOpen((o) => (o?.pinned && o.el === el ? null : { el, of, pinned: true }));
      },
      close() {
        keep();
        setOpen(null);
      },
    };
  }, []);
  useEffect(() => () => clearTimeout(closing.current), []);
  return (
    <MarkContext.Provider value={actions}>
      {children}
      {open && <Popup open={open} keep={actions.keep} leave={actions.leave} close={actions.close} />}
    </MarkContext.Provider>
  );
}

/** Over the mark, or under it where there is no room; false once the mark is gone or scrolled out of the panel. */
function place(box: HTMLElement, el: HTMLElement): boolean {
  const at = el.getBoundingClientRect();
  const panel = el.closest('.rail')?.getBoundingClientRect();
  if (!el.isConnected || (panel && (at.bottom < panel.top || at.top > panel.bottom))) return false;
  const { offsetWidth: w, offsetHeight: h } = box;
  const over = at.top - GAP - h;
  box.style.left = `${Math.max(8, Math.min(at.left + at.width / 2 - w / 2, document.body.clientWidth - w - 8))}px`;
  box.style.top = `${over >= BAR ? over : Math.max(BAR, Math.min(at.bottom + GAP, window.innerHeight - h - 8))}px`;
  return true;
}

function Popup({ open, keep, leave, close }: { open: Open; keep(): void; leave(): void; close(): void }) {
  const { nba } = useApp();
  const box = useRef<HTMLDivElement>(null);
  const { el, of, pinned } = open;
  const tip = useMemo(() => (of.tv ? tvTip(nba.schedule, of.game) : nightsTip(nba.schedule, of.game, of.team)), [nba.schedule, of]);
  // after every drawing: the list under it can have changed
  useLayoutEffect(() => {
    if (box.current && !place(box.current, el)) close();
  });
  useEffect(() => {
    // a kept one follows its mark, one that is only hovered closes
    const moved = () => {
      if (!pinned || !box.current || !place(box.current, el)) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close();
    };
    const away = (e: PointerEvent) => {
      const t = e.target as Element;
      if (!box.current?.contains(t) && !t.closest('[data-mark]')) close();
    };
    window.addEventListener('scroll', moved, true);
    window.addEventListener('resize', moved);
    document.addEventListener('keydown', key, true);
    document.addEventListener('pointerdown', away, true);
    return () => {
      window.removeEventListener('scroll', moved, true);
      window.removeEventListener('resize', moved);
      document.removeEventListener('keydown', key, true);
      document.removeEventListener('pointerdown', away, true);
    };
  }, [el, pinned, close]);
  if (!tip) return null;
  // with no squares there is nothing to click in it: the marks it lies over still take the pointer
  return createPortal(
    <div
      ref={box}
      role="tooltip"
      className={`fixed left-0 top-0 z-20 w-max max-w-[calc(100vw-16px)] rounded-[5px] border border-[#2a2f3a] bg-[#05070a] px-2 py-[3px] text-xs font-medium leading-[1.45] text-[#e6e8ec] shadow-2xl ${tip.days.length ? '' : 'pointer-events-none'}`}
      onMouseEnter={keep}
      onMouseLeave={leave}
      data-testid="mark-popup"
      data-pinned={pinned || undefined}
    >
      <Words tip={tip} />
      {tip.days.length > 0 && (
        <div className="mb-0.5 mt-1.5 flex gap-1 whitespace-nowrap">
          {tip.days.map((d, i) => (
            <Day key={d.date} d={d} before={tip.days[i - 1]} />
          ))}
        </div>
      )}
    </div>,
    document.body,
  );
}

const Words = ({ tip }: { tip: MarkTip }) => tip.lines.map((l) => <p key={l}>{l}</p>);

const SQUARE = 'relative flex h-12 w-14 flex-col items-center justify-center gap-0.5 rounded-[5px] border';
const FILL = {
  win: 'border-[#4cc38a] bg-[color-mix(in_srgb,#4cc38a_45%,#05070a)] hover:bg-[#2f9d68]',
  loss: 'border-[#e5736d] bg-[color-mix(in_srgb,#e5736d_45%,#05070a)] hover:bg-[#c4524c]',
  none: 'border-[#7c4dcc] bg-[color-mix(in_srgb,#7c4dcc_55%,#05070a)] hover:bg-[#7c4dcc]',
};

/** A day: a game (a link to it) or a day off, its date under it; this game ringed, a back-to-back's nights on one yellow band. */
function Day({ d, before }: { d: TipDay; before?: TipDay }) {
  if (d.kind === 'cut')
    return (
      <span className="flex h-12 items-center px-1 text-[11px] text-[#8b93a3]" data-testid="mark-cut">
        … {d.off} days off
      </span>
    );
  const g = d.game;
  const tonight = d.kind === 'tonight';
  const day = Number(d.date.slice(8));
  const band = d.b2b ? `self-stretch rounded-[3px] bg-[#f5e042] py-px font-bold text-[#111] ${before?.b2b ? '-ml-2 pl-2' : ''}` : tonight ? 'font-bold' : 'text-[#8b93a3]';
  return (
    <span className="flex flex-col items-center gap-[3px]" data-testid="mark-day" data-date={d.date} data-kind={d.kind} data-b2b={d.b2b || undefined}>
      {g ? (
        <a
          href={g.url}
          target="_blank"
          rel="noopener noreferrer"
          title="Open the game on Hoops Junkie"
          className={`${SQUARE} ${FILL[g.result ?? 'none']} ${g.tv ? 'pt-2' : ''} ${tonight ? 'outline-2 outline-offset-1 outline-[#f5e042]' : ''}`}
          data-result={g.result ?? undefined}
          data-testid="mark-game"
        >
          <span className="text-[11px] font-bold leading-[1.1]">
            {g.home ? 'vs' : '@'} {g.opponent}
          </span>
          {g.score && <span className={`text-[10px] font-bold leading-[1.1] tabular-nums ${g.result === 'win' ? 'text-[#7fe3b4]' : 'text-[#ffaaa5]'}`}>{g.score}</span>}
          {g.tv && (
            <span className="absolute right-0.5 top-0.5 rounded-[3px] border border-[#3fb68b] bg-[#05070a] px-0.5 text-[8px] font-extrabold leading-[9px] text-[#3fb68b]" title={`National TV: ${g.tv}`}>
              TV
            </span>
          )}
        </a>
      ) : (
        <span className={`${SQUARE} border-dashed border-[#4c3d75]`} role="img" aria-label="rest day" />
      )}
      <span className={`text-center text-[10px] leading-[1.1] ${band}`}>{!before || day === 1 || before.kind === 'cut' ? shortDate(d.date) : day}</span>
    </span>
  );
}
