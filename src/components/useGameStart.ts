'use client';

// BT-177: the start of a row's game for its small line, "21:00" and then "started 21:00", which turns by itself.

import { useSyncExternalStore } from 'react';
import { betGames, firstStart, gameDayOf, hasStarted, startText, whenText } from '@/lib/dayRail';
import { gameState, type GameHead } from '@/lib/dayOrder';
import type { Bet } from '@/lib/types';
import { useApp } from './AppProvider';

// one timer for every row
const rows = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
export const watchClock = (cb: () => void) => {
  rows.add(cb);
  timer ??= setInterval(() => rows.forEach((f) => f()), 20_000);
  return () => {
    rows.delete(cb);
    if (rows.size) return;
    clearInterval(timer);
    timer = undefined;
  };
};

/** BT-253: what a game's heading says of it, which turns by itself. */
export const useGameState = (g: Pick<GameHead, 'start' | 'final'>) =>
  useSyncExternalStore(
    watchClock,
    () => gameState(g, Date.now()),
    () => '' as const,
  );

/** Null when no start is known. A row is drawn again only when its game starts. */
export function useGameStart(bets: Bet[]): { text: string; title: string; day: string } | null {
  const { nba, names } = useApp();
  const first = firstStart(betGames(bets, nba.schedule, nba.teams, names));
  const iso = first?.start ?? '';
  const started = useSyncExternalStore(
    watchClock,
    () => hasStarted(iso, Date.now()),
    () => false,
  );
  return first && { text: startText(iso, started), title: first.title, day: gameDayOf(iso, '') };
}

/** BT-271: "Sun 27 Dec · 17:30" for a bet on the Calendar's day panel; of a rollover or ladder, the bet of this day's. */
export function useCardWhen(bets: Bet[], date: string): string {
  const mine = bets.filter((b) => (b.gameDate || b.placedDate) === date);
  const start = useGameStart(mine.length ? mine : bets);
  return whenText(start?.day ?? (mine.length ? date : bets.map((b) => b.gameDate || b.placedDate).sort()[0]!), start?.text ?? '');
}
