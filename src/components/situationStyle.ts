import type { Situation } from '@/lib/types';

// BT-144: the LIVE / PRE tag's look, in one place: the Bets table's tag (BetTable.tsx) and the whiteboard's rows (betkit/Rows.tsx).

/** PRE is quieter (grey outline) so live bets stand out; both are the same width. */
export const SITUATION_TAG = 'inline-block w-8 rounded border px-0 text-center text-[10px] font-bold tracking-wide';
export const SITUATION_TONE: Record<Situation, string> = { live: 'border-transparent bg-red-500/15 text-red-400', pregame: 'border-zinc-600 text-zinc-400' };
export const SITUATION_TEXT: Record<Situation, string> = { live: 'LIVE', pregame: 'PRE' };
