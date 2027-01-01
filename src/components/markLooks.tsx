import type { CSSProperties, ReactNode } from 'react';
import { stretchLabel, type TeamNights } from '@/lib/teamNights';

// How calendarkit's marks look (its fatigue.css, --ck-tv, --ck-rest), for the "Tonight" list and the pop-up of a team's
// games: "B2B" yellow, its dot left on the 1st night and right on the 2nd, "3in4" (or the longer stretch) purple, the days
// of a break teal (filled when the game comes off it, outlined when it follows; two days are quiet), "TV" green.

export const CHIP = 'inline-flex shrink-0 items-center gap-px px-[3px] text-[9px] leading-[13px]';
const DOT = <i className="h-[3px] w-[3px] rounded-full bg-[#1f1a02]" />;

interface Look {
  className: string;
  style?: CSSProperties;
  text: ReactNode;
}

export const b2bLook = (b2b: TeamNights['b2b']): Look => ({
  className: 'rounded-[3px] border border-transparent bg-[#f5e042] font-bold text-[#1f1a02]',
  text: (
    <>
      {b2b.includes(1) && DOT}B2B{b2b.includes(2) && DOT}
    </>
  ),
});

/** BT-325: the size of the digit on the stretch chip's corner, in px (the chip's own text is 9). Never under 7. */
const NTH_PX = 7;
const BADGE = NTH_PX + 2;
/** Past the chip's text: its padding and border are 4px wide, so this much of the badge sticks out. */
const BADGE_OUT = BADGE - 4;
/** The longer stretch or "3in4", and which of its games this one is: a filled round badge on the top right corner, clear of the chip's text. The chip's own size does not change; its margin keeps the badge clear of what comes next, and in the line's width. */
export const stretchLook = (dates: string[], nth = 0): Look => ({
  className: 'relative rounded-full border border-[#4c3d75] bg-[#2a2140] font-semibold text-[#c4b5fd]',
  style: nth ? { marginRight: BADGE_OUT } : undefined,
  text: (
    <>
      {stretchLabel(dates)}
      {nth > 0 && (
        <span className="absolute flex items-center justify-center rounded-full bg-[#c4b5fd] font-bold leading-none text-[#2a2140]" style={{ width: BADGE, height: BADGE, fontSize: NTH_PX, top: -4, right: -BADGE_OUT - 1 }} data-testid="stretch-nth">
          {nth}
        </span>
      )}
    </>
  ),
});
export const TV_LOOK: Look = { className: 'rounded-[3px] border border-[#3fb68b] font-semibold text-[#3fb68b]', text: 'TV' };

/** BT-371: the games around this one: three faint dots, which are no text of the line. */
export const AROUND_LOOK: Look = {
  className: 'h-[13px] gap-[2px] rounded-[3px] text-zinc-500 hover:bg-zinc-700 hover:text-zinc-100',
  text: [0, 1, 2].map((i) => <i key={i} className="h-[2px] w-[2px] rounded-full bg-current" />),
};

/** BT-326: calendarkit's "G2/4" (its .ck-series), and a dot on its corner when he bet an earlier meeting. */
export const meetingLook = ({ n, of, bet }: { n: number; of: number; bet: boolean }): Look => ({
  className: 'relative rounded-[3px] border border-[#2a2f3a] font-semibold tabular-nums text-[#8b93a3]',
  text: (
    <>
      G{n}/{of}
      {bet && <i className="absolute -right-[3px] -top-[3px] h-[6px] w-[6px] rounded-full bg-emerald-400" data-testid="meeting-bet" />}
    </>
  ),
});

const REST = {
  long: { after: 'border-[#3fc8d8] bg-[#3fc8d8] font-bold text-[#062a30]', before: 'border-[#3fc8d8] font-bold text-[#3fc8d8]' },
  short: { after: 'border-[#3fc8d8]/35 bg-[#3fc8d8]/10 font-semibold text-[#3fc8d8]/70', before: 'border-[#3fc8d8]/35 font-semibold text-[#3fc8d8]/70' },
};
export const restLook = ({ days, side }: { days: number; side: 'after' | 'before' }): Look => ({ className: `rounded-[3px] border ${REST[days >= 3 ? 'long' : 'short'][side]}`, text: `${days}d` });
