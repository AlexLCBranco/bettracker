'use client';

import { useEffect, useRef, useState } from 'react';
import type { RailLine } from '@/lib/dayRail';
import { b2bTitle, threeInFourTitle } from '@/lib/teamNights';

const CHIP = 'inline-flex shrink-0 items-center gap-px px-[3px] text-[9px] leading-[13px]';
const DOT = <i className="h-[3px] w-[3px] rounded-full bg-[#1f1a02]" />;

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
 * BT-179: calendarkit's marks (its fatigue.css, --ck-tv): "B2B" yellow, its dot left on the 1st night and right on the
 * 2nd, "3in4" purple, "TV" green. When the name and the marks do not fit, an NBA team's name is the short one ("POR");
 * where even that does not fit, the line is drawn smaller, only as much as it needs (a transform: its height stays).
 */
function TeamLine({ l }: { l: RailLine }) {
  const box = useRef<HTMLSpanElement>(null);
  /** The width the line needs with the full name, read while it is drawn. */
  const full = useRef(0);
  const [tight, setTight] = useState(false);
  const [scale, setScale] = useState(1);
  const canShort = !!l.tricode;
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
    <span ref={box} className="block overflow-hidden whitespace-nowrap" data-short={tight || undefined} data-team={l.tricode || l.name} data-testid="rail-team">
      <span style={scale < 1 ? { transform: `scale(${scale})` } : undefined} className="flex h-5 w-max origin-left items-center gap-1 leading-5">
        <span className="w-4 shrink-0 text-center text-zinc-500">{l.before && ` ${l.before} `}</span>
        <span title={tight ? l.name : undefined}>{tight ? l.tricode : l.name}</span>
        {l.b2b.length > 0 && (
          <span className={`${CHIP} rounded-[3px] border border-transparent bg-[#f5e042] font-bold text-[#1f1a02]`} title={b2bTitle(l.name, l.b2b)} data-testid="rail-b2b" data-leg={l.b2b.join(' ')}>
            {l.b2b.includes(1) && DOT}B2B{l.b2b.includes(2) && DOT}
          </span>
        )}
        {l.threeInFour && (
          <span className={`${CHIP} rounded-full border border-[#4c3d75] bg-[#2a2140] font-semibold text-[#c4b5fd]`} title={threeInFourTitle(l.name, l.threeInFour)} data-testid="rail-3in4">
            3in4
          </span>
        )}
        {l.tv && (
          <span className={`${CHIP} rounded-[3px] border border-[#3fb68b] font-semibold text-[#3fb68b]`} title={`National TV: ${l.tv}`} data-testid="rail-tv">
            TV
          </span>
        )}
      </span>
    </span>
  );
}
