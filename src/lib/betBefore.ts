// BT-327: his bets on the earlier meetings of a game's two teams, for the line under a Game box: "You bet this matchup
// before: Pacers ML · won · 12 Dec". What a meeting is, is meetings.ts; which bets are on it, gameBets.ts. Pure.

import { findNbaGame, type NbaSchedule } from './boxScore';
import type { CardOptions } from './cards';
import { formatDayMonth, todayISO } from './dates';
import { meetingBets } from './gameBets';
import { onTheirNights } from './gameNight';
import { betOn, meetingsOf, type Meeting } from './meetings';
import { splitGames } from './tidy';
import type { Bet } from './types';

/** Said by name; the rest are "and 2 more". */
export const BEFORE_MAX = 3;

export interface BetBefore {
  /** The row of the Bets table it opens. */
  key: string;
  /** "Pacers ML" */
  text: string;
  /** " · won · 12 Dec" */
  rest: string;
  /** "R$10 @ 2.00" */
  hint: string;
  /** The app's day of that game. */
  day: string;
}

export interface BoxGames {
  /** The box or row the line stands under. */
  key: string;
  game: string;
}

/**
 * The bets to name under each box, newest first. A game two boxes hold is said under the first one only; a box with
 * nothing to say is not in the answer. `except`: the bets being edited.
 */
export function betsBefore(boxes: BoxGames[], date: string, schedule: NbaSchedule, teams: Map<string, string>, bets: Bet[], except: string[] = [], o: CardOptions = {}, today: string = todayISO()): Map<string, BetBefore[]> {
  const out = new Map<string, BetBefore[]>();
  const seen = new Set<string>();
  const found = boxes.flatMap(({ key, game }) =>
    splitGames(game).flatMap((g): { key: string; earlier: Meeting[] }[] => {
      const id = findNbaGame(schedule, teams, g, date)?.id;
      if (!id || seen.has(id)) return [];
      seen.add(id);
      return [{ key, earlier: meetingsOf(schedule, id)?.earlier ?? [] }];
    }),
  );
  if (!found.some((f) => f.earlier.length)) return out;
  const nights = onTheirNights(bets.filter((b) => !except.includes(b.id)), schedule, teams);
  for (const { key, earlier } of found) {
    const on = betOn(earlier, nights);
    const list = earlier.filter((m) => on.has(m.key)).flatMap((m) => {
      const lines = new Map<string, BetBefore>();
      for (const b of meetingBets(nights, m.day, m.key, { ...o, all: bets })) {
        const text = b.legs.filter((l) => l.here).map((l) => l.text).join(b.tag.includes('Dutch') ? ' / ' : ' + ');
        const rest = `${b.twice ? ' ×2' : ''} · ${b.pill.label.charAt(0).toLowerCase()}${b.pill.label.slice(1)} · ${formatDayMonth(m.day, today)}`;
        // BT-212: one logged twice is said once
        const same = b.twice ? `${text}${rest}` : b.key;
        if (!lines.has(same)) lines.set(same, { key: b.key, text, rest, hint: `${b.stake} @ ${b.odds}`, day: m.day });
      }
      return [...lines.values()];
    });
    if (list.length) out.set(key, [...(out.get(key) ?? []), ...list].sort((a, b) => b.day.localeCompare(a.day)));
  }
  return out;
}
