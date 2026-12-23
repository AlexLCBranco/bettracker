'use client';

import { useEffect, useRef, useState } from 'react';
import type { RailNba, RailSide } from '@/lib/dayRail';
import { b2bTitle, threeInFourTitle } from '@/lib/teamNights';

const CHIP = 'inline-flex shrink-0 items-center gap-px px-[3px] text-[9px] leading-[13px] group-data-short/name:px-px group-data-short/name:tracking-tighter';
const DOT = <i className="h-[3px] w-[3px] rounded-full bg-[#1f1a02]" />;

/**
 * BT-179: an NBA game's name with calendarkit's marks (its fatigue.css, --ck-tv): "B2B" yellow, its dot left on the 1st
 * night and right on the 2nd, "3in4" purple, "TV" green. Always one line: when names and chips do not fit, the names
 * are the short ones ("POR").
 */
export function RailGameName({ nba, className }: { nba: RailNba; className: string }) {
  const box = useRef<HTMLSpanElement>(null);
  /** The width the line needs with the full names, read while they are drawn. */
  const full = useRef(0);
  const [short, setShort] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      if (!el.dataset.short) full.current = (el.firstElementChild as HTMLElement).offsetWidth;
      setShort(full.current > el.clientWidth);
    };
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    // the names again once their font is in
    watch.observe(el.firstElementChild!);
    return () => watch.disconnect();
  }, []);
  const [a, b] = nba.sides;
  return (
    <span ref={box} className={`group/name min-w-0 flex-1 overflow-hidden whitespace-nowrap ${className}`} data-short={short || undefined} data-testid="rail-game-name">
      <span className="flex h-5 w-max items-center gap-1 group-data-short/name:gap-[3px] group-data-short/name:text-xs group-data-short/name:leading-5">
        <Side s={a} short={short} />
        <span> @ </span>
        <Side s={b} short={short} />
        {nba.tv && (
          <span className={`${CHIP} rounded-[3px] border border-[#3fb68b] font-semibold text-[#3fb68b]`} title={`National TV: ${nba.tv}`} data-testid="rail-tv">
            TV
          </span>
        )}
      </span>
    </span>
  );
}

function Side({ s, short }: { s: RailSide; short: boolean }) {
  return (
    <span className="inline-flex items-center gap-1 group-data-short/name:gap-0.5" data-team={s.tricode}>
      <span title={short ? s.name : undefined}>{short ? s.tricode : s.name}</span>
      {s.b2b.length > 0 && (
        <span className={`${CHIP} rounded-[3px] border border-transparent bg-[#f5e042] font-bold text-[#1f1a02]`} title={b2bTitle(s.name, s.b2b)} data-testid="rail-b2b" data-leg={s.b2b.join(' ')}>
          {s.b2b.includes(1) && DOT}B2B{s.b2b.includes(2) && DOT}
        </span>
      )}
      {s.threeInFour && (
        <span className={`${CHIP} rounded-full border border-[#4c3d75] bg-[#2a2140] font-semibold text-[#c4b5fd]`} title={threeInFourTitle(s.name, s.threeInFour)} data-testid="rail-3in4">
          3in4
        </span>
      )}
    </span>
  );
}
