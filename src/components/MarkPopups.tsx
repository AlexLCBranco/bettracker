'use client';

// BT-226: the pop-up of the marks in the "Tonight" list, as on calendarkit (its src/slate/tooltip.tsx and tooltip.css,
// whose colours these are): one at a time, over the panel and never inside it, so nothing of it is cut and no line moves.
// A hover shows it, a click keeps it until a click elsewhere, Escape or a second click. BT-272: a game's bets too (its
// "1 bet" chip), never kept: a click there is the row's. BT-323: the bets behind the day's money too.

import { createContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { startTime } from '@/lib/dayRail';
import { formatDayHeader } from '@/lib/dates';
import { gamesAround, nightsTip, shortDate, tvTip, type AroundGame, type MarkTip, type TipDay } from '@/lib/markTip';
import { shownRest } from '@/lib/teamNights';
import { useApp } from './AppProvider';
import { b2bLook, CHIP, restLook, stretchLook } from './markLooks';

const GAP = 6;
/** The top bar, which the pop-up never covers. */
const BAR = 60;
/** The way from the mark to the pop-up. */
const TRAVEL_MS = 300;

/** The pop-ups that are a list of bets, each with its name: the page gives what is in them. */
const LISTS = { bets: 'Bets on this game', meetings: 'Meetings this season', stake: 'Bets at stake', 'all-win': 'If all win' } as const;
/** "bets": the bets on the game (BT-272). "meetings": the two teams' other games of the season (BT-326). "stake", "all-win": the bets behind the day's number (BT-323). */
export type ListKind = keyof typeof LISTS;
/** "around": a team's name (BT-243), its games around this one. "match": a football club's square (BT-347), whose words it brings (`lines`). */
export type MarkKind = 'nights' | 'rest' | 'tv' | 'around' | 'match' | ListKind;
const isList = (kind: MarkKind): kind is ListKind => kind in LISTS;
/** ↓ on what has the focus goes into the list open on it. */
export function intoList(e: KeyboardEvent<HTMLElement>) {
  const first = e.key === 'ArrowDown' && document.querySelector<HTMLElement>('[data-testid=mark-popup][role=dialog] button');
  if (!first) return;
  e.preventDefault();
  e.stopPropagation();
  first.focus();
}
/** A name is passed on the way to other things: its row waits this long. */
const NAME_MS = 200;

interface MarkOf {
  /** The NBA's id of the game the mark is on; for "bets" the list's own key of it; for "stake" and "all-win" the kind of money. */
  game: string;
  team: string;
  kind: MarkKind;
  lines?: string[];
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

/** `list`: what a list's pop-up holds. */
export function MarkPopups({ children, list }: { children: ReactNode; list(kind: ListKind, game: string): ReactNode }) {
  const [open, setOpen] = useState<Open | null>(null);
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  const opening = useRef<ReturnType<typeof setTimeout>>(undefined);
  const actions = useMemo(() => {
    const keep = () => {
      clearTimeout(closing.current);
      clearTimeout(opening.current);
    };
    return {
      keep,
      show(el: HTMLElement, of: MarkOf) {
        keep();
        // a kept one waits for its own end: a hover elsewhere opens nothing
        const open = () => setOpen((o) => (o?.pinned ? o : { el, of, pinned: false }));
        if (of.kind !== 'around') return open();
        // the one open closes as it would have
        closing.current = setTimeout(() => setOpen((o) => (o?.pinned || o?.el === el ? o : null)), NAME_MS);
        opening.current = setTimeout(open, NAME_MS);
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
  useEffect(() => actions.keep, [actions]);
  return (
    <MarkContext.Provider value={actions}>
      {children}
      {open && <Popup open={open} keep={actions.keep} leave={actions.leave} close={actions.close} list={list} />}
    </MarkContext.Provider>
  );
}

/** Over the mark, or under it where there is no room ("around" and the day's money: at the panel's left, so it covers no game of the list and not the other number; "bets" and "meetings": under their game's line, or over that where there is more room); false once the mark is gone or scrolled out of the panel. */
function place(box: HTMLElement, el: HTMLElement, kind: MarkKind): boolean {
  const at = el.getBoundingClientRect();
  const panel = el.closest('.rail')?.getBoundingClientRect();
  if (!el.isConnected || (panel && (at.bottom < panel.top || at.top > panel.bottom))) return false;
  if (kind === 'bets' || kind === 'meetings') {
    box.style.maxHeight = '';
    // clear of the game's whole line, not of the chip alone
    const line = (el.closest('button') ?? el).getBoundingClientRect();
    const under = window.innerHeight - line.bottom - 8;
    const over = line.top - BAR;
    const below = box.offsetHeight <= under || under >= over;
    box.style.maxHeight = `${below ? under : over}px`;
    box.style.left = `${Math.max(8, Math.min(kind === 'bets' ? at.right : line.right, document.body.clientWidth - 8) - box.offsetWidth)}px`;
    box.style.top = `${below ? line.bottom : line.top - box.offsetHeight}px`;
    return true;
  }
  if (isList(kind)) box.style.maxHeight = `${window.innerHeight - BAR - 8}px`;
  const { offsetWidth: w, offsetHeight: h } = box;
  if ((kind === 'around' || isList(kind)) && panel) {
    box.style.left = `${Math.max(8, panel.left - GAP - w)}px`;
    box.style.top = `${Math.max(BAR, Math.min(at.top + at.height / 2 - h / 2, window.innerHeight - h - 8))}px`;
    return true;
  }
  const over = at.top - GAP - h;
  box.style.left = `${Math.max(8, Math.min(at.left + at.width / 2 - w / 2, document.body.clientWidth - w - 8))}px`;
  box.style.top = `${over >= BAR ? over : Math.max(BAR, Math.min(at.bottom + GAP, window.innerHeight - h - 8))}px`;
  return true;
}

function Popup({ open, keep, leave, close, list }: { open: Open; keep(): void; leave(): void; close(): void; list(kind: ListKind, game: string): ReactNode }) {
  const { nba } = useApp();
  const box = useRef<HTMLDivElement>(null);
  const { el, of, pinned } = open;
  const { kind } = of;
  const around = useMemo(() => (of.kind === 'around' ? gamesAround(nba.schedule, of.game, of.team) : []), [nba.schedule, of]);
  const tip = useMemo(() => (of.lines ? { lines: of.lines, days: [] } : of.kind === 'around' || of.kind === 'match' || isList(of.kind) ? null : of.kind === 'tv' ? tvTip(nba.schedule, of.game) : nightsTip(nba.schedule, of.game, of.team, of.kind)), [nba.schedule, of]);
  // after every drawing: the list under it can have changed
  useLayoutEffect(() => {
    if (box.current && !place(box.current, el, kind)) close();
  });
  useEffect(() => {
    // a kept one follows its mark, one that is only hovered closes
    const moved = (e: Event) => {
      // a long list of bets scrolls inside it
      if (e.target instanceof Node && box.current?.contains(e.target)) return;
      if (!pinned || !box.current || !place(box.current, el, kind)) close();
    };
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      // back to the line it was opened from
      if (box.current?.contains(document.activeElement)) (el.closest('button') ?? el.querySelector('button'))?.focus();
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
  }, [el, pinned, kind, close]);
  if (!tip && !around.length && !isList(kind)) return null;
  // with no squares there is nothing to click in it: the marks it lies over still take the pointer
  return createPortal(
    <div
      ref={box}
      role={isList(kind) ? 'dialog' : 'tooltip'}
      aria-label={isList(kind) ? LISTS[kind] : undefined}
      className={`fixed left-0 top-0 z-20 w-max max-w-[calc(100vw-16px)] rounded-[5px] border border-[#2a2f3a] bg-[#05070a] px-2 py-[3px] text-xs font-medium leading-[1.45] text-[#e6e8ec] shadow-2xl ${tip && !tip.days.length ? 'pointer-events-none' : ''} ${isList(kind) ? 'overflow-y-auto overscroll-contain' : ''}`}
      onMouseEnter={keep}
      onMouseLeave={leave}
      onFocus={keep}
      onBlur={leave}
      data-testid="mark-popup"
      data-pinned={pinned || undefined}
    >
      {isList(kind) && list(kind, of.game)}
      {tip && <Words tip={tip} />}
      {around.length > 0 && <Around games={around} />}
      {!!tip?.days.length && (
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

/** BT-243: a team's games around this one, as on the private calendarkit's Slate (its teamAround.tsx): a box a game, this one framed, a dashed sliver per day off between two. */
const Around = ({ games }: { games: AroundGame[] }) => (
  <div className="flex gap-1 py-1" data-testid="around-games">
    {games.flatMap((g) => [
      ...Array.from({ length: g.restBefore }, (_, i) => <i key={`${g.id}r${i}`} className="w-[5px] shrink-0 rounded-[3px] border border-dashed border-[#2a2f3a]" aria-hidden data-testid="around-rest" />),
      <AroundBox key={g.id} g={g} />,
    ])}
  </div>
);

function AroundBox({ g }: { g: AroundGame }) {
  const { b2b, threeInFour, nth, rest } = g.nights;
  const gap = b2b.length && threeInFour ? null : shownRest(rest);
  const looks = [...(b2b.length ? [b2bLook(b2b)] : []), ...(threeInFour ? [stretchLook(threeInFour, nth)] : []), ...(gap ? [restLook(gap)] : [])];
  return (
    <a
      href={g.url}
      target="_blank"
      rel="noopener noreferrer"
      title="Open the game on Hoops Junkie"
      className={`flex w-[94px] shrink-0 flex-col items-center gap-1 whitespace-nowrap rounded-md border bg-[#14171f] px-0.5 py-[5px] hover:bg-[#262a33] ${g.current ? 'border-[#f5e042] ring-1 ring-[#f5e042]' : 'border-[#2a2f3a]'}`}
      aria-current={g.current || undefined}
      data-date={g.date}
      data-testid="around-game"
    >
      <span className="text-[11px] text-[#8b93a3]">{formatDayHeader(g.date)}</span>
      <span className="font-bold">
        <span className="text-[11px] font-normal text-[#8b93a3]">{g.home ? 'vs' : '@'}</span> {g.opponent}
      </span>
      {g.result ? (
        <span className={`font-bold tabular-nums ${g.result === 'win' ? 'text-[#7fe3b4]' : 'text-[#ffaaa5]'}`} data-result={g.result}>
          {g.result === 'win' ? 'W' : 'L'} {g.score}
        </span>
      ) : (
        <span className="tabular-nums">{startTime(g.start) || 'TBD'}</span>
      )}
      <span className="flex min-h-[15px] gap-0.5">
        {looks.map((l, i) => (
          <span key={i} className={`${CHIP} ${l.className}`} style={l.style}>
            {l.text}
          </span>
        ))}
      </span>
    </a>
  );
}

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
