// The links a pick on an NBA game has to sites outside the owner's apps, all of them in one place: which pick gets which, in the order
// they stand in (`PICK_SITES`, src/lib/boxScore.ts). Links only: nothing of these sites is read. The addresses are in src/lib/dayLinks.ts. Pure.

import type { GameMark, NbaSchedule, PickMark } from './boxScore';
import { databallrMark, pickReader } from './databallr';
import { DARKO_PROPS_URL } from './dayLinks';
import type { SameNames } from './sameNames';

/** `today`: the app's day. */
export function pickLinks(schedule: NbaSchedule, index: Map<string, string>, same: SameNames, today: string): PickMark {
  const read = pickReader(schedule.players ?? [], index, same, today);
  // the schedule has a score only once the game was played to its end
  const played = new Set(schedule.games.flatMap((g) => (g[6] ? [g[0]] : [])));
  return (leg, bet, game) => {
    const on = read(leg, bet, game);
    const live = bet.situation === 'live';
    const before = !live && game.date >= today && !played.has(game.id);
    const marks: (GameMark | null)[] = [
      databallrMark(on, live, game),
      // BT-374: its table is of each player's next game only, and its address takes no player
      before && on && !on.team ? { site: 'darko', url: DARKO_PROPS_URL, mark: 'DK', title: `DARKO: what it expects from ${on.name} in his next game. Type his name there.` } : null,
    ];
    return marks.filter((m) => !!m);
  };
}
