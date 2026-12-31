'use client';

import { useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Meetings } from '@/lib/meetings';
import { startTime, type RailGame, type RailLine } from '@/lib/dayRail';
import type { RailScore } from '@/lib/railScore';
import { b2bTitle, restWords, shownRest, stretchTitle } from '@/lib/teamNights';
import { b2bLook, CHIP, meetingLook, restLook, stretchLook, TV_LOOK } from './markLooks';
import { MarkContext, type MarkKind } from './MarkPopups';

/**
 * BT-192: a game in the "Tonight" list, a line per team, each with that team's own marks; the "@" (football's "x") hangs
 * before the second, so the names stay in one column. Always two lines high, also for a game that names no two teams.
 */
export function RailTeams({ lines, name, className }: { lines: RailLine[]; name: string; className: string }) {
  return (
    <span className={`flex min-h-10 min-w-0 flex-1 flex-col justify-center ${className}`} data-testid="rail-game-name">
      {lines.length ? lines.map((l) => <TeamLine key={JSON.stringify(l)} l={l} />) : <span className="pl-5 [overflow-wrap:anywhere]">{name}</span>}
    </span>
  );
}

/**
 * BT-315: a game's start, on the line of its first team; a game that names no two teams has it in the middle, as its name.
 * BT-346: the TV mark is right after it, in a place of its own that is there on every game (33 + 3 + 20 of the column's 56px),
 * so it is read as the game's, not the second team's. BT-326: under the time which meeting of the season it is; `bet`: he bet
 * an earlier one.
 */
export function RailTime({ g, teams, meeting }: { g: Pick<RailGame, 'start' | 'nba'>; teams: boolean; meeting?: Pick<Meetings, 'n' | 'of'> & { bet: boolean } }) {
  return (
    <span className={`flex w-14 shrink-0 flex-col items-start text-xs leading-5 text-zinc-500 ${teams ? 'h-10' : ''}`}>
      <span className="flex h-5 items-center gap-[3px]">
        <span className="w-[33px] shrink-0 whitespace-nowrap tabular-nums" data-testid="rail-time">
          {startTime(g.start)}
        </span>
        <span className="flex w-5 shrink-0" data-testid="rail-tv-place">
          {g.nba?.tv && <Mark l={{ game: g.nba.id, tricode: '' }} kind="tv" look={TV_LOOK} label={`National TV: ${g.nba.tv}`} testId="rail-tv" />}
        </span>
      </span>
      {g.nba && meeting && (
        <span className="flex h-5 items-center">
          <Mark l={{ game: g.nba.id, tricode: '' }} kind="meetings" look={meetingLook(meeting)} label={`Meeting ${meeting.n} of ${meeting.of} this season${meeting.bet ? ', you bet an earlier one' : ''}`} testId="rail-meeting" />
        </span>
      )}
    </span>
  );
}

/** BT-345: a finished game's two scores, each on its team's line, one link; the winner's brighter. Its place is the 22px left free before the bets' 40. */
export function FinalScore({ s }: { s: RailScore }) {
  return (
    <a
      href={s.url}
      target="_blank"
      rel="noopener noreferrer"
      title={s.title}
      aria-label={s.title}
      className="absolute right-[52px] top-1/2 flex min-w-[22px] -translate-y-1/2 flex-col rounded text-right text-xs leading-5 tabular-nums hover:bg-zinc-700 hover:underline"
      data-testid="rail-score"
    >
      {s.points.map((n, i) => (
        <span key={i} className={s.winner === i ? 'font-semibold text-zinc-50' : s.winner == null ? 'text-zinc-300' : 'text-zinc-500'} data-winner={s.winner === i || undefined}>
          {n}
        </span>
      ))}
    </a>
  );
}

/**
 * BT-226: a mark opens its pop-up (MarkPopups): on hover, kept by a click, which is never a click on the game's row it
 * stands in. The empty title keeps the row's own hover text away from it.
 */
function Mark({ l, kind = 'nights', label, look, testId, leg }: { l: Pick<RailLine, 'game' | 'tricode'>; kind?: MarkKind; label: string; look: { className: string; style?: CSSProperties; text: ReactNode }; testId: string; leg?: string }) {
  const marks = useContext(MarkContext);
  const of = { game: l.game, team: l.tricode, kind };
  return (
    <span
      role="img"
      aria-label={label}
      title=""
      className={`${CHIP} ${look.className} cursor-help`}
      style={look.style}
      data-testid={testId}
      data-leg={leg}
      data-mark=""
      onMouseEnter={(e) => marks?.show(e.currentTarget, of)}
      onMouseLeave={() => marks?.leave()}
      onClick={(e) => {
        e.stopPropagation();
        marks?.pin(e.currentTarget, of);
      }}
    >
      {look.text}
    </span>
  );
}

/**
 * BT-179: calendarkit's marks (markLooks.tsx). A break has a chip only while the B2B's or the 3in4's place is free, as there;
 * BT-243: the name, on hover, shows the team's games around this one, and its click stays the row's. When the name and the marks do not fit, an NBA team's name is the short one ("POR");
 * where even that does not fit, the line is drawn smaller, only as much as it needs (a transform: its height stays).
 */
function TeamLine({ l }: { l: RailLine }) {
  const box = useRef<HTMLSpanElement>(null);
  /** The width the line needs with the full name, read while it is drawn. */
  const full = useRef(0);
  const [tight, setTight] = useState(false);
  const [scale, setScale] = useState(1);
  const canShort = !!l.tricode;
  const marks = useContext(MarkContext);
  const rest = l.b2b.length && l.threeInFour ? null : shownRest(l.rest);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      // the layout width: the transform does not change it
      const needs = (el.firstElementChild as HTMLElement).offsetWidth;
      if (!el.dataset.short) full.current = needs;
      setTight(canShort && full.current > el.clientWidth);
      setScale((el.dataset.short || !canShort) && needs > el.clientWidth ? el.clientWidth / needs : 1);
    };
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    // the name again once its font is in
    watch.observe(el.firstElementChild!);
    return () => watch.disconnect();
  }, [canShort]);
  return (
    <span ref={box} className="block overflow-x-clip whitespace-nowrap" data-short={tight || undefined} data-team={l.tricode || l.name} data-testid="rail-team">
      <span style={scale < 1 ? { transform: `scale(${scale})` } : undefined} className="flex h-5 w-max origin-left items-center gap-1 leading-5">
        <span className="w-4 shrink-0 text-center text-zinc-500">{l.before && ` ${l.before} `}</span>
        {l.game ? (
          <span title={tight ? l.name : ''} onMouseEnter={(e) => marks?.show(e.currentTarget, { game: l.game, team: l.tricode, kind: 'around' })} onMouseLeave={() => marks?.leave()} data-testid="rail-team-name">
            {tight ? l.tricode : l.name}
          </span>
        ) : (
          <span>{l.name}</span>
        )}
        {l.b2b.length > 0 && (
          <Mark l={l} look={b2bLook(l.b2b)} label={b2bTitle(l.name, l.b2b)} testId="rail-b2b" leg={l.b2b.join(' ')} />
        )}
        {l.threeInFour && (
          <Mark l={l} look={stretchLook(l.threeInFour, l.nth)} label={stretchTitle(l.name, l.threeInFour, l.nth ?? 0)} testId="rail-3in4" />
        )}
        {rest && <Mark l={l} kind="rest" look={restLook(rest)} label={`${l.name}: ${restWords(l.rest).join(', ')}`} testId="rail-rest" leg={rest.side} />}
      </span>
    </span>
  );
}
