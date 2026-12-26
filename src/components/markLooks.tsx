import type { ReactNode } from 'react';
import { stretchLabel, type TeamNights } from '@/lib/teamNights';

// How calendarkit's marks look (its fatigue.css, --ck-tv, --ck-rest), for the "Tonight" list and the pop-up of a team's
// games: "B2B" yellow, its dot left on the 1st night and right on the 2nd, "3in4" (or the longer stretch) purple, the days
// of a break teal (filled when the game comes off it, outlined when it follows; two days are quiet), "TV" green.

export const CHIP = 'inline-flex shrink-0 items-center gap-px px-[3px] text-[9px] leading-[13px]';
const DOT = <i className="h-[3px] w-[3px] rounded-full bg-[#1f1a02]" />;

interface Look {
  className: string;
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
export const stretchLook = (dates: string[]): Look => ({ className: 'rounded-full border border-[#4c3d75] bg-[#2a2140] font-semibold text-[#c4b5fd]', text: stretchLabel(dates) });
export const TV_LOOK: Look = { className: 'rounded-[3px] border border-[#3fb68b] font-semibold text-[#3fb68b]', text: 'TV' };

const REST = {
  long: { after: 'border-[#3fc8d8] bg-[#3fc8d8] font-bold text-[#062a30]', before: 'border-[#3fc8d8] font-bold text-[#3fc8d8]' },
  short: { after: 'border-[#3fc8d8]/35 bg-[#3fc8d8]/10 font-semibold text-[#3fc8d8]/70', before: 'border-[#3fc8d8]/35 font-semibold text-[#3fc8d8]/70' },
};
export const restLook = ({ days, side }: { days: number; side: 'after' | 'before' }): Look => ({ className: `rounded-[3px] border ${REST[days >= 3 ? 'long' : 'short'][side]}`, text: `${days}d` });
