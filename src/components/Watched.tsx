'use client';

// BT-223: the eye on a row whose game was watched (crossed: it was not), and the two ways to say so. The rules: src/lib/watched.ts.

import { legsGames, watchGames, type WatchGame } from '@/lib/watched';
import type { Bet, Leg } from '@/lib/types';
import { useApp } from './AppProvider';
import type { MenuItem } from './RowMenu';

function Eye({ crossed }: { crossed?: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="inline-block h-3 w-3 align-[-1px]" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
      <path d="M1.2 8S3.6 3.6 8 3.6 14.8 8 14.8 8 12.4 12.4 8 12.4 1.2 8 1.2 8Z" />
      <circle cx="8" cy="8" r="1.9" />
      {crossed && <path d="M2.6 13.4 13.4 2.6" />}
    </svg>
  );
}

/** After a row's games: an eye for the ones watched, a crossed one for the ones not; nothing for a game not answered. */
export function WatchedMark({ bets, leg }: { bets: Bet[]; /** This leg's games only. */ leg?: Leg }) {
  const { watched, names } = useApp();
  const games = leg ? legsGames([leg], bets[0]!.gameDate || bets[0]!.placedDate, names) : watchGames(bets, names);
  const some = games.length > 1;
  return (
    <>
      {[true, false].map((is) => {
        const mine = games.filter((g) => watched[g.key] === is);
        if (!mine.length) return null;
        const text = is ? 'Watched' : 'Did not watch';
        return (
          <span key={String(is)} role="img" className={`ml-1 whitespace-nowrap ${is ? 'text-teal-300' : 'text-zinc-500'}`} title={some ? `${text}: ${mine.map((g) => g.name).join(', ')}` : text} aria-label={text} data-testid={is ? 'watched-mark' : 'not-watched-mark'}>
            <Eye crossed={!is} />
          </span>
        );
      })}
    </>
  );
}

/** Marks a game, or takes the mark off when it is the one it has. */
function useMark() {
  const { watched, changeWatched } = useApp();
  return (g: WatchGame, is: boolean) => {
    const off = watched[g.key] === is;
    changeWatched({ [g.key]: off ? null : is }, off ? `${g.name}: mark taken off` : `${g.name}: ${is ? 'watched' : 'not watched'}`);
  };
}

/** Over this many games, each is marked on its leg's own menu. */
const IN_MENU = 3;

/** A row's menu: "Watched this game" and "Did not watch", for each of its games. */
export function useWatchItems(): (bets: Bet[], leg?: Leg) => MenuItem[] {
  const { watched, names } = useApp();
  const mark = useMark();
  return (bets, leg) => {
    const games = leg ? legsGames([leg], bets[0]!.gameDate || bets[0]!.placedDate, names) : watchGames(bets, names);
    if (games.length > IN_MENU) return [];
    return games.flatMap((g) =>
      [true, false].map((is) => ({
        label: `${is ? 'Watched' : 'Did not watch'}${games.length > 1 ? ` ${g.name}` : is ? ' this game' : ''}`,
        icon: watched[g.key] === is ? '✓' : is ? '◉' : '⊘',
        onClick: () => mark(g, is),
      })),
    );
  };
}

/** On a game's line in the panel at the right: the eye over the crossed eye, faint until one is chosen. `row`: side by side. */
export function WatchButtons({ game, row }: { game: WatchGame; row?: boolean }) {
  const { watched } = useApp();
  const mark = useMark();
  if (!game.key) return null;
  return (
    <span className={`inline-flex shrink-0 ${row ? 'ml-1.5 align-middle' : 'flex-col'}`} role="group" aria-label={`Watched ${game.name}?`} data-testid="watch-buttons">
      {[true, false].map((is) => {
        const on = watched[game.key] === is;
        return (
          <button
            key={String(is)}
            type="button"
            className={`flex h-5 w-5 items-center justify-center rounded hover:bg-zinc-700 ${on ? (is ? 'text-teal-300' : 'text-zinc-200') : 'text-zinc-600 hover:text-zinc-200'}`}
            aria-pressed={on}
            aria-label={`${is ? 'Watched' : 'Did not watch'} ${game.name}`}
            title={`${is ? 'Watched this game' : 'Did not watch'}${on ? ' (click to take the mark off)' : ''}`}
            onClick={() => mark(game, is)}
          >
            <Eye crossed={!is} />
          </button>
        );
      })}
    </span>
  );
}
