'use client';

// BT-277: the Game date box of a bet's form: the app's day of its game's start (`src/lib/gameNight.ts`) once the game is
// found, until he changes it by hand. A saved bet keeps its date while its games are the ones it was opened with.
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { formatDate, parseDateInput } from '@/lib/dates';
import { nightOf, nightText } from '@/lib/gameNight';
import { gameMatchKey } from '@/lib/gamesInvolved';
import { leagueOfGame, type LeagueOf } from '@/lib/league';
import { gameTeams, isFootball } from '@/lib/tidy';
import { useApp } from './AppProvider';
import { useSlateAround } from './useMySlate';

interface Props {
  games: { game: string; sport: string }[];
  /** The two boxes, as typed. */
  gameDate: string;
  placedDate: string;
  /** An edit of a saved bet. */
  saved: boolean;
  /** Set by hand before it came here. */
  held?: boolean;
  set(gameDate: string): void;
}

export interface GameNight {
  /** What the box holds: what was typed, or the game's night. */
  value: string;
  held: boolean;
  change(v: string): void;
  /** Another bet starts in the form: the box follows its game again. */
  release(): void;
  /** The small line under the box, for a game after midnight. */
  hint: ReactNode;
  /** BT-301: a game's league, from the same matches; '' for the games a saved bet was opened with. */
  leagueOf: LeagueOf;
  /** BT-306: the Game date of a bet on only some of these games: their own night, unless the box was set by hand; null while no date reads. */
  dayOf(games: { game: string; sport: string }[]): string | null;
}

export function useGameNight({ games, gameDate, placedDate, saved, held: heldBefore = false, set }: Props): GameNight {
  const { nba } = useApp();
  const [held, setHeld] = useState(heldBefore);
  const key = JSON.stringify(games.filter((g) => g.game.trim()).map((g) => [g.game.trim(), g.sport]));
  const [opened] = useState(saved ? key : null);
  const [had] = useState(() => new Set(saved ? games.map((g) => gameMatchKey(g.game)) : []));
  const typed = gameDate.trim() ? parseDateInput(gameDate) : null;
  const near = typed ?? (placedDate.trim() ? parseDateInput(placedDate) : null);
  const football = key !== '[]' && games.some((g) => isFootball(g.sport) && gameTeams(g.game).length === 2);
  const matches = useSlateAround(football ? near : null);
  const night = useMemo(() => {
    const named = (JSON.parse(key) as [string, string][]).map(([game, sport]) => ({ game, sport }));
    return near && named.length ? nightOf(named, near, { schedule: nba.schedule, teams: nba.teams, matches }) : null;
  }, [key, near, nba, matches]);
  const leagueOf = useCallback<LeagueOf>((game, sport) => (had.has(gameMatchKey(game)) ? '' : leagueOfGame(game, sport, matches)), [had, matches]);
  const dayOf = useCallback((some: { game: string; sport: string }[]) => (near && !held ? (nightOf(some, near, { schedule: nba.schedule, teams: nba.teams, matches })?.day ?? near) : near), [near, held, nba, matches]);
  // half a date in the box is being typed
  const follows = !!night && !held && key !== opened && (typed != null || !gameDate.trim());
  const value = follows && night.day !== typed ? formatDate(night.day) : gameDate;
  const text = nightText(night);
  return {
    value,
    held,
    change: (v) => {
      // leaving the box writes what is in it already
      if (v === value) return;
      if (night) setHeld(true);
      set(v);
    },
    release: () => setHeld(false),
    leagueOf,
    dayOf,
    hint: text && (
      <span className="mt-0.5 block text-[11px] leading-tight text-zinc-500" data-testid="game-night">
        {text}
      </span>
    ),
  };
}
