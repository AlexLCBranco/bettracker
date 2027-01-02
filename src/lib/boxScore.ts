// BT-74: box score links worked out for a game, with nothing pasted. NBA: the game is found in the NBA's schedule
// feed (scheduleLeagueV2.json, read on the server once a day from calendarkit's daily snapshot of it:
// src/lib/server/nbaSchedule.ts) from the row's two teams and its game date, and gets a "BOX" mark (NBA.com's box score), a Hoops Junkie mark, (BT-152) an "HR" mark (the game in Hoop Rotations) and (BT-126) a "CAL" mark (calendarkit's matchup page) and (BT-242) a "BOARD" mark (its board on the whiteboard). Football:
// (BT-153) an "SS" and an "FM" mark, the first result for the match and its date on Sofascore and on FotMob (as footykit builds its
// player links): their match ids are not known here, so it can land on an earlier meeting of the same teams; then (BT-279) a "BOARD" mark
// too, when the match is found in footykit's data (src/lib/footballMatch.ts). A link pasted by hand (BT-42) stays first.

import { normalize } from './autocomplete';
import { seasonDays, type FeedGame, type SeasonDay } from './bigDay';
import { CALENDARKIT_URL, gameBoardUrl, matchBoardUrl } from './dayLinks';
import type { FindMatch, FootballMatch } from './footballMatch';
import { siteMark, siteName, type GameLink } from './gameLinks';
import { gameTeams, isFootball, splitGames, tidyGame } from './tidy';
import type { Bet, Leg } from './types';

/** The feed cut down to what the links need (sent to the browser once). */
export interface NbaSchedule {
  teams: NbaTeam[];
  /**
   * [gameId, NBA (US Eastern) date "YYYY-MM-DD", away tricode, home tricode, start (real UTC ISO; "" while the time is
   * TBD, BT-113), US national TV ("ESPN, ABC"; '' = none, BT-120), the final score "away-home" once played (BT-226), and
   * "OT" / "OT2" when it went to overtime (BT-246)]
   */
  games: [string, string, string, string, string?, string?, string?, string?][];
  /** BT-199: the season's big dates (src/lib/bigDay.ts). */
  days?: SeasonDay[];
  /** BT-373: the NBA's players (src/lib/databallr.ts), with the schedule as the browser gets it only. */
  players?: NbaPlayer[];
}

/** BT-373: the NBA's id ('' = not known), his name, his team now ('' = none). */
export type NbaPlayer = [id: string, name: string, team: string];

export interface NbaTeam {
  tricode: string;
  name: string;
  city: string;
  slug: string;
}

export const NO_SCHEDULE: NbaSchedule = { teams: [], games: [] };

/** A mark next to a game: a pasted link's, or one worked out here. */
export interface GameMark {
  site: string;
  url: string;
  /** What the mark says ("BOX", "HJ", "HR", "CAL", "BOARD", "DB", "DK", "BBI", "WP", "SS", "FM"). */
  mark: string;
  title: string;
  /** The one game it was worked out for (`markGameKey`); a pasted link has none: it belongs to the whole game text. */
  game?: string;
  /** BT-375: on a link that is the game's and not the player's: the player the pick is on, '' on a team. */
  who?: string;
}

/** The key a worked-out mark's game goes by: its text however it was typed or is shown ("Celtics @ Kings", "celtics vs kings"). */
export const markGameKey = (game: string) => normalize(tidyGame(game));

/** The 30 teams, so matching works before (or without) the feed; the feed's own teams are added on top. */
const TEAMS: [tricode: string, city: string, name: string][] = [
  ['ATL', 'Atlanta', 'Hawks'], ['BOS', 'Boston', 'Celtics'], ['BKN', 'Brooklyn', 'Nets'], ['CHA', 'Charlotte', 'Hornets'], ['CHI', 'Chicago', 'Bulls'],
  ['CLE', 'Cleveland', 'Cavaliers'], ['DAL', 'Dallas', 'Mavericks'], ['DEN', 'Denver', 'Nuggets'], ['DET', 'Detroit', 'Pistons'], ['GSW', 'Golden State', 'Warriors'],
  ['HOU', 'Houston', 'Rockets'], ['IND', 'Indiana', 'Pacers'], ['LAC', 'LA', 'Clippers'], ['LAL', 'Los Angeles', 'Lakers'], ['MEM', 'Memphis', 'Grizzlies'],
  ['MIA', 'Miami', 'Heat'], ['MIL', 'Milwaukee', 'Bucks'], ['MIN', 'Minnesota', 'Wolves'], ['NOP', 'New Orleans', 'Pelicans'], ['NYK', 'New York', 'Knicks'],
  ['OKC', 'Oklahoma City', 'Thunder'], ['ORL', 'Orlando', 'Magic'], ['PHI', 'Philadelphia', '76ers'], ['PHX', 'Phoenix', 'Suns'], ['POR', 'Portland', 'Trail Blazers'],
  ['SAC', 'Sacramento', 'Kings'], ['SAS', 'San Antonio', 'Spurs'], ['TOR', 'Toronto', 'Raptors'], ['UTA', 'Utah', 'Jazz'], ['WAS', 'Washington', 'Wizards'],
];

/** BT-113: a team's name as bettracker writes it ("Hornets"): the table's, else the feed's, else the tricode. */
export function nbaTeamName(tricode: string, feed: NbaTeam[] = []): string {
  const tri = tricode.toUpperCase();
  return TEAMS.find(([t]) => t === tri)?.[2] ?? (feed.find((t) => t.tricode.toUpperCase() === tri)?.name || tri);
}

/** Common short names, as typed by hand. */
const SHORT: Record<string, string[]> = {
  ATL: ['atl hawks'], BOS: ['celts', 'cs'], BKN: ['bk', 'brk', 'bkn nets'], CHA: ['cha', 'cho', 'bugs'], CHI: ['chi'],
  CLE: ['cavs'], DAL: ['mavs'], DEN: ['nugs'], DET: ['stons'], GSW: ['dubs', 'gs', 'golden state', 'warriors', 'gsw'],
  HOU: ['rox'], IND: ['indy'], LAC: ['clips', 'la clippers', 'los angeles clippers'], LAL: ['la lakers', 'los angeles lakers', 'lakeshow'], MEM: ['grizz', 'grizzles'],
  MIA: [], MIL: [], MIN: ['timberwolves', 'minnesota timberwolves', 'twolves', 't-wolves', 'minny'], NOP: ['pels', 'no', 'nola'], NYK: ['ny', 'ny knicks'],
  OKC: ['thunder'], ORL: [], PHI: ['sixers', 'philly', '76ers'], PHX: ['pho'], POR: ['blazers', 'trailblazers', 'trail blazers'],
  SAC: [], SAS: ['sa', 'san antonio'], TOR: ['raps'], UTA: [], WAS: ['wiz', 'wsh'],
};

const key = (s: string) => normalize(s).replace(/[.'’]/g, '').replace(/\s+/g, ' ');

/** Every way a team is written → its tricode. A city two teams share ("LA", "Los Angeles") is nobody's. */
export function teamIndex(feed: NbaTeam[] = []): Map<string, string> {
  const out = new Map<string, string>();
  const cities = new Map<string, Set<string>>();
  const add = (alias: string, tri: string) => {
    const k = key(alias);
    if (k && !out.has(k)) out.set(k, tri);
  };
  const all = [...TEAMS.map(([tricode, city, name]) => ({ tricode, city, name, slug: '' })), ...feed.filter((t) => t.tricode)];
  for (const t of all) {
    const tri = t.tricode.toUpperCase();
    add(tri, tri);
    add(t.name, tri);
    add(t.slug, tri);
    add(`${t.city} ${t.name}`, tri);
    cities.set(key(t.city), (cities.get(key(t.city)) ?? new Set()).add(tri));
  }
  for (const [tri, names] of Object.entries(SHORT)) for (const n of names) add(n, tri);
  const la = new Set([key('LA'), key('Los Angeles')]);
  for (const [city, tris] of cities) if (tris.size === 1 && !la.has(city)) add(city, [...tris][0]!);
  return out;
}

/** The team a typed side means ("Cavs", "ORL", "Orlando Magic"), or null. */
export const teamOf = (index: Map<string, string>, typed: string): string | null => index.get(key(typed)) ?? null;

export interface NbaGame {
  id: string;
  /** NBA (US Eastern) date. */
  date: string;
  away: string;
  home: string;
}

const shift = (iso: string, days: number) => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  // plain calendar arithmetic on a UTC date: no time zone involved
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};

/**
 * The NBA game a row is about: both sides are NBA teams and they meet on the row's game date. The date typed is a
 * local one, and a late game is already "tomorrow" in Brazil, so the day before is tried next, then the day after.
 */
export function findNbaGame(schedule: NbaSchedule, index: Map<string, string>, game: string, gameDate: string): NbaGame | null {
  const sides = gameTeams(game);
  if (sides.length !== 2) return null;
  const a = teamOf(index, sides[0]!);
  const b = teamOf(index, sides[1]!);
  if (!a || !b || a === b) return null;
  for (const date of [gameDate, shift(gameDate, -1), shift(gameDate, 1)]) {
    const g = schedule.games.find(([, d, away, home]) => d === date && ((away === a && home === b) || (away === b && home === a)));
    if (g) return { id: g[0], date: g[1], away: g[2], home: g[3] };
  }
  return null;
}

/**
 * BT-120: the US national TV of an NBA game, from the schedule ("ESPN, ABC"); '' when the game is not found in it or is on
 * no national channel. `games`: the bet's game(s) as typed ("Lakers @ Celtics"); the first one found decides.
 */
export function nationalTv(schedule: NbaSchedule, index: Map<string, string>, games: string[], gameDate: string): string {
  for (const g of games) {
    if (!g.trim()) continue;
    const found = findNbaGame(schedule, index, g, gameDate);
    if (!found) continue;
    return schedule.games.find((x) => x[0] === found.id)?.[5] ?? '';
  }
  return '';
}

/** BT-114: a bet's earliest known NBA tip-off (UTC ISO), from its legs' games; empty when none is known. */
export function betStart(bet: Pick<Bet, 'legs' | 'gameDate'>, schedule: NbaSchedule, index: Map<string, string>): string {
  const starts = bet.legs.flatMap((l) => splitGames(l.game)).map((game) => findNbaGame(schedule, index, game, bet.gameDate)?.id).map((id) => (id && schedule.games.find((g) => g[0] === id)?.[4]) || '').filter(Boolean);
  return starts.sort()[0] ?? '';
}

/** NBA.com's box score of a game. */
export const nbaBoxScoreUrl = (g: NbaGame) => `https://www.nba.com/game/${g.away.toLowerCase()}-vs-${g.home.toLowerCase()}-${g.id}/box-score`;

/**
 * BT-126: the private calendarkit (under the gauntlet) on its matchup page for the game (CK-62): both teams' schedules.
 * The address as calendarkit reads and writes it (its src/App.tsx, readUrlState / urlOf): view=matchup, game=<NBA id>.
 */
export const calendarkitMatchupUrl = (g: Pick<NbaGame, 'id'>) => `${CALENDARKIT_URL}/?view=matchup&game=${encodeURIComponent(g.id)}&layout=calendar`;

/** The whiteboard's board of a game, as a mark: the one rule for it (BT-242), whatever the bet's market. */
const boardOf = (g: NbaGame): GameMark => ({ site: 'gameboard', url: gameBoardUrl(g.id), mark: 'BOARD', title: `Open the game's board on the whiteboard: ${g.away} @ ${g.home}` });

/** BT-279: the same of a football match. */
const matchBoardOf = (m: FootballMatch): GameMark => ({ site: 'gameboard', url: matchBoardUrl(m.id), mark: 'BOARD', title: `Open the match's board on the whiteboard: ${m.name}` });

/** The sites a pick links to by who it is on, in the order their marks stand in. */
export const PICK_SITES = ['databallr', 'darko', 'bballindex', 'inpredictable'];

/** BT-373: a pick's links to those sites (`pickLinks`, src/lib/pickLinks.ts), its NBA game known. */
export type PickMark = (leg: Pick<Leg, 'game' | 'sport' | 'market' | 'selection'>, bet: Partial<Pick<Bet, 'type' | 'betText' | 'situation'>>, game: NbaGame) => GameMark[];

/** BT-170: the board of a leg's game (the first one found, when its text holds two); null when it is no NBA game the schedule has, nor (BT-279) a football match `football` finds. */
export function boardMark(leg: Pick<Leg, 'game' | 'sport'>, gameDate: string, schedule: NbaSchedule, index: Map<string, string>, football?: FindMatch): GameMark | null {
  for (const game of splitGames(leg.game)) {
    const g = findNbaGame(schedule, index, game, gameDate);
    if (g) return boardOf(g);
    const match = isFootball(leg.sport) ? football?.(game, gameDate) : null;
    if (match) return matchBoardOf(match);
  }
  return null;
}

/** What a leg's own line has after its pick: its game's board, and (BT-373) the pick's own links. */
export function legMarks(leg: Leg, bet: Pick<Bet, 'gameDate' | 'type' | 'betText' | 'situation'>, schedule: NbaSchedule, index: Map<string, string>, football?: FindMatch, pickMark?: PickMark): GameMark[] {
  const nba = splitGames(leg.game).flatMap((game) => findNbaGame(schedule, index, game, bet.gameDate) ?? [])[0];
  const board = boardMark(leg, bet.gameDate, schedule, index, football);
  return [...(board ? [board] : []), ...((nba && pickMark?.(leg, bet, nba)) ?? [])];
}

/** The game's Hoops Junkie page, by calendarkit's rule (src/slate/links.ts): /games/<NBA date>/<away>-vs-<home>. */
export const hoopsJunkieUrl = (g: NbaGame) => `https://hoopsjunkie.io/games/${g.date}/${g.away.toLowerCase()}-vs-${g.home.toLowerCase()}`;

/** BT-152: the game in Hoop Rotations (rotationkit's link to one game): who was on the court, and when. */
export const hoopRotationsUrl = (g: Pick<NbaGame, 'id'>) => `https://rotationkit.vercel.app/?game=${encodeURIComponent(g.id)}`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** BT-153: a match on one site: DuckDuckGo's "first result" (!ducky) limited to it, as footykit's `firstResult` builds it: "home away Mon D YYYY". */
export function firstMatchUrl(site: string, home: string, away: string, day: string): string {
  const [y, mo, d] = day.split('-');
  return `https://duckduckgo.com/?q=${encodeURIComponent(`!ducky site:${site} ${home} ${away} ${MONTHS[Number(mo) - 1]} ${Number(d)} ${y}`).replace(/%20/g, '+')}`;
}

export { isFootball };

/** A pasted link (BT-42) as a mark. */
export const pasted = (l: GameLink): GameMark => ({ site: l.site, url: l.url, mark: siteMark(l.site), title: `Open this game on ${siteName(l.site)}` });

/**
 * The marks of a row: its pasted links first, then the ones worked out for each of its games (each game once; a site
 * pasted by hand is not added again). Nothing for a game that cannot be found. A leg whose game text holds two games
 * ("Celtics @ Warriors / Nuggets @ Bulls") gets the marks of each. `football`: finds a football match's board (BT-279).
 * `pickMark` (BT-373): a game's picks all on one player get his links here; on several, each has it on its own line only. A link that is
 * the game's (`who`) is here with a pick on a team too.
 */
export function gameMarks(links: GameLink[], bets: (Pick<Bet, 'legs' | 'gameDate'> & Partial<Pick<Bet, 'type' | 'betText' | 'situation'>>)[], schedule: NbaSchedule, index: Map<string, string>, football?: FindMatch, pickMark?: PickMark): GameMark[] {
  const out = links.map(pasted);
  const have = new Set(out.map((m) => m.site));
  const seen = new Set<string>();
  const add = (m: GameMark, id: string, game: string) => {
    if (have.has(m.site) || seen.has(`${m.site}|${id}`)) return;
    seen.add(`${m.site}|${id}`);
    out.push({ ...m, game: markGameKey(game) });
  };
  /** By game and site: each different mark its picks have there (a game's own link: one for each player, and one for the teams). */
  const picks = new Map<string, { id: string; game: string; site: string; marks: Map<string, GameMark> }>();
  for (const b of bets)
    for (const l of b.legs.flatMap((x) => splitGames(x.game).map((game) => ({ ...x, game })))) {
      const nba = findNbaGame(schedule, index, l.game, b.gameDate);
      if (nba) {
        const what = `${nba.away} @ ${nba.home}`;
        add({ site: 'nba', url: nbaBoxScoreUrl(nba), mark: 'BOX', title: `Box score on NBA.com: ${what}` }, nba.id, l.game);
        add({ site: 'hoopsjunkie', url: hoopsJunkieUrl(nba), mark: 'HJ', title: `Open ${what} on Hoops Junkie` }, nba.id, l.game);
        add({ site: 'rotationkit', url: hoopRotationsUrl(nba), mark: 'HR', title: `Open ${what} in Hoop Rotations` }, nba.id, l.game);
        add({ site: 'calendarkit', url: calendarkitMatchupUrl(nba), mark: 'CAL', title: "Open both teams' schedules in calendarkit" }, nba.id, l.game);
        add(boardOf(nba), nba.id, l.game);
        for (const m of pickMark?.(l, b, nba) ?? []) {
          const k = `${nba.id}|${m.site}`;
          if (!picks.has(k)) picks.set(k, { id: nba.id, game: l.game, site: m.site, marks: new Map() });
          picks.get(k)!.marks.set(m.who ?? m.title, m);
        }
        continue;
      }
      const sides = gameTeams(l.game);
      if (sides.length !== 2 || !isFootball(l.sport)) continue;
      for (const [site, domain] of [['sofascore', 'sofascore.com'], ['fotmob.com', 'fotmob.com']] as const)
        add({ site, url: firstMatchUrl(domain, sides[0]!, sides[1]!, b.gameDate), mark: siteMark(site), title: `Find ${sides[0]} vs ${sides[1]} on ${siteName(site)}` }, `${normalize(l.game)}|${b.gameDate}`, l.game);
      const match = football?.(l.game, b.gameDate);
      if (match) add(matchBoardOf(match), match.id, l.game);
    }
  for (const site of PICK_SITES) for (const p of picks.values()) if (p.site === site && (p.marks.size === 1 || p.marks.has(''))) add([...p.marks.values()][0]!, p.id, p.game);
  return out;
}

/** The feed as the NBA serves it → what the links need. Games with an undecided team are left out. */
export function slimSchedule(raw: unknown): NbaSchedule {
  type T = { teamId?: number; teamName?: string; teamCity?: string; teamTricode?: string; teamSlug?: string; score?: number };
  type B = { nationalBroadcasters?: { broadcasterDisplay?: string }[] };
  type G = { broadcasters?: B; gameId?: string; gameDateEst?: string; gameDateTimeUTC?: string; gameStatus?: number; gameStatusText?: string; homeTeam?: T; awayTeam?: T };
  const season = (raw as { leagueSchedule?: { seasonYear?: string; gameDates?: { games?: (G & FeedGame)[] }[] } })?.leagueSchedule;
  const dates = season?.gameDates;
  if (!Array.isArray(dates)) return NO_SCHEDULE;
  const teams = new Map<string, NbaTeam>();
  const games: NbaSchedule['games'] = [];
  for (const d of dates)
    for (const g of d.games ?? []) {
      const date = typeof g.gameDateEst === 'string' ? g.gameDateEst.slice(0, 10) : '';
      const [a, h] = [g.awayTeam, g.homeTeam];
      if (!g.gameId || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !a?.teamId || !h?.teamId || !a.teamTricode || !h.teamTricode) continue;
      for (const t of [a, h]) if (!teams.has(t.teamTricode!)) teams.set(t.teamTricode!, { tricode: t.teamTricode!, name: t.teamName ?? '', city: t.teamCity ?? '', slug: t.teamSlug ?? '' });
      // the feed keeps a placeholder start while the time is TBD (calendarkit's parse.ts): no start then
      const tbd = g.gameStatus === 1 && /^tbd$/i.test(String(g.gameStatusText ?? '').trim());
      const start = !tbd && typeof g.gameDateTimeUTC === 'string' && !Number.isNaN(Date.parse(g.gameDateTimeUTC)) ? g.gameDateTimeUTC : '';
      // BT-120: the national TV channels (the feed's own names), for the bet form's "TV game" box
      const tv = (g.broadcasters?.nationalBroadcasters ?? []).map((x) => String(x?.broadcasterDisplay ?? '').trim()).filter(Boolean).join(', ');
      const score = g.gameStatus === 3 && a.score && h.score ? `${a.score}-${h.score}` : '';
      const base = [String(g.gameId), date, a.teamTricode, h.teamTricode, start] as const;
      const overtime = /\bOT\d?\b/.exec(String(g.gameStatusText ?? ''))?.[0];
      games.push(score && overtime ? [...base, tv, score, overtime] : score ? [...base, tv, score] : tv ? [...base, tv] : [...base]);
    }
  return { teams: [...teams.values()], games, days: seasonDays(dates.flatMap((d) => d.games ?? []), season?.seasonYear) };
}
