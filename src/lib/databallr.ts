// BT-373: a pick's link to databallr (databallr.com, free): a player's Last X Games before the game, the day's live page for a live bet.
// Which pick gets which, and who the player is. The addresses are in src/lib/dayLinks.ts. NBA only: the pick's game is in the schedule. Pure.

import { teamOf, type GameMark, type NbaPlayer, type PickMark } from './boxScore';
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

/** What gives a pick its link. A player who is not surely one (`findBio`, in the league, else on the game's two teams) gets the tool, never a guess. */
export function databallrMarks(players: NbaPlayer[], index: Map<string, string>, same: SameNames, today: string): PickMark {
  const all = players.map(([id, name, team]) => ({ id, name, team }));
  const since = addDays(today, -RECENT_DAYS);
  const known = new Map<string, GameMark>();
  const db = (url: string, title: string): GameMark => ({ site: 'databallr', url, mark: 'DB', title });
  const lastGames = (who: string, game: Parameters<PickMark>[2]): GameMark => {
    const k = `${who}|${game.id}`;
    const was = known.get(k);
    if (was) return was;
    const names = namesOf(who, same);
    const player = findBio(all, names) ?? (game.date >= since ? findBio(all.filter((p) => p.team === game.away || p.team === game.home), names) : null);
    const mark = player?.id ? db(lastGamesUrl(player), `See ${player.name}'s last games on databallr`) : db(lastGamesUrl(), 'Open Last Games on databallr: pick the player there');
    known.set(k, mark);
    return mark;
  };
  return (leg, bet, game) => {
    if (bet.situation === 'live') return db(liveDayUrl(game.date), `Open the day's live games on databallr: pick ${game.away} @ ${game.home} there`);
    const pick = { ...leg, selection: bet.type === 'solo' ? pickText(leg.selection, bet.betText ?? '') : leg.selection };
    if (onTeam(pick)) return null;
    const who = subjectOf(pick, index);
    return who && teamOf(index, who.name) !== who.key ? lastGames(whoId(leg.sport, who.key), game) : null;
  };
}
