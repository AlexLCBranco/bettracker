// BT-373: a pick's link to databallr (databallr.com, free): a player's Last X Games before the game, the day's live page for a live bet.
// Which pick gets which, and who the player is. The addresses are in src/lib/dayLinks.ts. NBA only: the pick's game is in the schedule. Pure.

import { teamOf, type GameMark, type NbaGame, type NbaPlayer, type PickMark } from './boxScore';
import { addDays } from './dates';
import { lastGamesUrl, liveDayUrl } from './dayLinks';
import { pickText } from './had';
import { subjectOf, whoId } from './marketRecord';
import { namesOf } from './nicknames';
import { findBio } from './playerBio';
import { wordsOf } from './playerBox';
import type { SameNames } from './sameNames';
import { onTeam } from './teamPick';

const fullName = (name: string) => wordsOf(name).join(' ');

/**
 * The rosters' players with the NBA's ids. `ids`: { "203999": ["Nikola Jokić", …] } (rotationkit's list of who has played this
 * season); `roster`: every player with his team. One on a roster who has not played has no id, and still keeps a surname from being sure.
 */
export function joinPlayers(ids: Record<string, string[]>, roster: { name: string; team?: string }[]): NbaPlayer[] {
  const byName = new Map<string, string>();
  for (const [id, [name = '']] of Object.entries(ids)) byName.set(fullName(name), byName.has(fullName(name)) ? '' : id);
  const listed = new Set(roster.map((p) => fullName(p.name)));
  return [
    ...roster.map(({ name, team }): NbaPlayer => [byName.get(fullName(name)) ?? '', name, team ?? '']),
    ...Object.entries(ids).flatMap(([id, [name = '']]): NbaPlayer[] => (name && !listed.has(fullName(name)) ? [[id, name, '']] : [])),
  ];
}

/** A game this old can have been played before a trade: today's teams say nothing of it. */
const RECENT_DAYS = 14;

/** Who a pick is on. */
export interface PickOf {
  /** It is on a team or the game's score, and the rest is empty. */
  team: boolean;
  /** The player's name: the rosters' when he is surely one, else as typed. */
  name: string;
  /** The NBA's id; '' when he is not surely one player, or has none. */
  id: string;
}

/** Who each pick is on; null when its text names nobody. A player who is not surely one (`findBio`, in the league, else on the game's two teams) has no id, never a guess. */
export function pickReader(players: NbaPlayer[], index: Map<string, string>, same: SameNames, today: string): (...pick: Parameters<PickMark>) => PickOf | null {
  const all = players.map(([id, name, team]) => ({ id, name, team }));
  const since = addDays(today, -RECENT_DAYS);
  const known = new Map<string, (typeof all)[number] | null>();
  const team: PickOf = { team: true, name: '', id: '' };
  const playerOf = (who: string, game: NbaGame) => {
    const k = `${who}|${game.id}`;
    if (!known.has(k)) {
      const names = namesOf(who, same);
      known.set(k, findBio(all, names) ?? (game.date >= since ? findBio(all.filter((p) => p.team === game.away || p.team === game.home), names) : null));
    }
    return known.get(k);
  };
  return (leg, bet, game) => {
    const pick = { ...leg, selection: bet.type === 'solo' ? pickText(leg.selection, bet.betText ?? '') : leg.selection };
    if (onTeam(pick)) return team;
    const who = subjectOf(pick, index);
    if (!who) return null;
    if (teamOf(index, who.name) === who.key) return team;
    const player = playerOf(whoId(leg.sport, who.key), game);
    return { team: false, name: player?.name ?? who.name, id: player?.id ?? '' };
  };
}

/** A pick's databallr link, `on` being who it is on: the live page on a live bet, a player's last games (the tool itself when he has no id), nothing on a team. */
export function databallrMark(on: PickOf | null, live: boolean, game: NbaGame): GameMark | null {
  const db = (url: string, title: string): GameMark => ({ site: 'databallr', url, mark: 'DB', title });
  if (live) return db(liveDayUrl(game.date), `Open the day's live games on databallr: pick ${game.away} @ ${game.home} there`);
  if (!on || on.team) return null;
  return on.id ? db(lastGamesUrl(on), `See ${on.name}'s last games on databallr`) : db(lastGamesUrl(), 'Open Last Games on databallr: pick the player there');
}
