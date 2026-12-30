'use client';

// BT-327: "You bet this matchup before", under the Game box of the bet and dutch forms (src/lib/betBefore.ts).
import { useMemo } from 'react';
import { withBase } from '@/lib/base';
import { BEFORE_MAX, betsBefore, type BetBefore, type BoxGames } from '@/lib/betBefore';
import { useApp } from './AppProvider';
import { useUnitsView } from './Money';

/** The line of each box, by its key. `date`: the form's game date, null while none reads. `except`: the bets being edited. */
export function useBetsBefore(boxes: BoxGames[], date: string | null, except: string[] = []): Map<string, BetBefore[]> {
  const { bets, nba, names, dutchNotes } = useApp();
  const [unitsView] = useUnitsView();
  // as text: the form makes new lists at every key typed
  const asked = JSON.stringify([boxes.filter((b) => b.game.trim()).map(({ key, game }) => ({ key, game })), except]);
  return useMemo(() => {
    const [typed, not] = JSON.parse(asked) as [BoxGames[], string[]];
    return date && typed.length ? betsBefore(typed, date, nba.schedule, nba.teams, bets, not, { names, dutchNotes, unitsView }) : new Map<string, BetBefore[]>();
  }, [asked, date, nba, bets, names, dutchNotes, unitsView]);
}

/** Nothing, and no room kept, when there is none. */
export function BetsBefore({ list }: { list: BetBefore[] | undefined }) {
  if (!list?.length) return null;
  const more = list.length - BEFORE_MAX;
  return (
    <div className="mt-0.5 text-[11px] leading-4 text-sky-300 [overflow-wrap:anywhere]" data-testid="bets-before">
      You bet this matchup before:{' '}
      {list.slice(0, BEFORE_MAX).map((b, i) => (
        <span key={b.key} className={i ? 'block' : ''} data-testid="bet-before">
          <a href={withBase(`/?sel=${encodeURIComponent(b.key)}`)} target="_blank" rel="noopener" className="font-semibold hover:underline" title={`${b.hint}. Opens this bet in a new tab`}>
            {b.text}
          </a>
          {b.rest}
        </span>
      ))}
      {more > 0 && <span className="block text-zinc-400">and {more} more</span>}
    </div>
  );
}
