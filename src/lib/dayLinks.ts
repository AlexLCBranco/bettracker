// BT-48: a day of the Bets table opened in the owner's other apps, both served under gauntlet-home (their vercel.json
// rewrites): calendarkit's NBA Slate and footykit's games of that day. The two base addresses live here only.

import { todayISO } from './dates';
import { normalize } from './normalize';

/** BT-243: always the private calendarkit, never the public Hoops Calendar (tests/private-calendar.test.ts holds it). */
export const CALENDARKIT_URL = 'https://gauntlet-home.vercel.app/calendar';
export const FOOTYKIT_URL = 'https://gauntlet-home.vercel.app/football';
export const GAUNTLET_URL = 'https://gauntlet-home.vercel.app/';

/** calendarkit's NBA Slate for a day ("YYYY-MM-DD", the NBA / US Eastern date): its `dayLinkUrl` format. */
export const nbaSlateUrl = (iso: string) => `${CALENDARKIT_URL}?view=league&layout=slate&on=${iso}`;

/** footykit's default day view for a day. BT-262: `day=` is what footykit reads from its FK-148 on, `date=` what it read before. */
export const footballDayUrl = (iso: string) => `${FOOTYKIT_URL}?day=${iso}&date=${iso}`;

/** BT-46: the gauntlet whiteboard page named after a day (gauntlet GT-23, its `src/pages/dayLink.ts`). gauntlet
 * answers "No board for dd/mm" when there is none: bettracker cannot see its pages. */
export const whiteboardDayUrl = (iso: string) => `${GAUNTLET_URL}?date=${iso}`;

/** BT-169, BT-170: the gauntlet's own board of one NBA game (gauntlet GT-60, its `src/games/gameBoards.ts`), by the NBA's game id. */
export const gameBoardUrl = (id: string) => `${GAUNTLET_URL}?game=${encodeURIComponent(id)}`;

/** BT-279: the gauntlet's own board of one football match (gauntlet GT-145, the same file: `MATCH_PARAM`), by footykit's match id. */
export const matchBoardUrl = (id: string) => `${GAUNTLET_URL}?match=${encodeURIComponent(id)}`;

/** BT-245: the gauntlet's board of one ladder, playing or over (gauntlet GT-137), by the ladder's id. */
export const ladderBoardUrl = (id: string) => `${GAUNTLET_URL}?ladder=${encodeURIComponent(id)}`;

/** BT-318: StatMuse Builder's Team leaders for one team (its `src/domain/url.ts`), by the team's name ("Kings"); it still says "Timberwolves". */
export const teamLeadersUrl = (team: string) => `https://statmuse-builder.vercel.app/?mode=leaders&team=${encodeURIComponent(team === 'Wolves' ? 'Timberwolves' : team)}`;

/**
 * BT-373: databallr. Its addresses as its own pages write them when a player or a day is picked (checked 2027-01-01): a player goes by the
 * NBA's id, and the name after it is only the page's title. A game goes by an id of its own, so a live link ends at the day.
 */
const DATABALLR_URL = 'https://databallr.com';
export const lastGamesUrl = (player?: { id: string; name: string } | null) =>
  `${DATABALLR_URL}/last-games${player ? `/${encodeURIComponent(player.id)}/${normalize(player.name).replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, '-')}` : ''}`;
/** The NBA (US Eastern) date. */
export const liveDayUrl = (date: string) => `${DATABALLR_URL}/live/${date}`;

/** BT-374: DARKO's table of every player's next game (read 2027-01-02). Its address never changes: it opens on no player, team or game. */
export const DARKO_PROPS_URL = 'https://www.darko.app/props';

/** BT-375: BBall Index's page of one game, by the NBA's own game id (read 2027-01-02: the site turns it into an id of its own). */
export const bballIndexUrl = (id: string) => `https://www.bball-index.com/nba/games/${encodeURIComponent(id)}`;

/** BT-376: Inpredictable's page of one finished game, by the NBA's own game id (read 2027-01-02: one not played yet answers an error). */
export const inpredictableUrl = (id: string) => `https://stats.inpredictable.com/nba/wpBox.php?gid=${encodeURIComponent(id)}`;

/** BT-210: NBA Nightly, the night's games. It has no address for another day, so only the app's today (it ends at 5h) has the link. */
const NIGHTLY_URL = 'https://nba-nightly.vercel.app/';
export const nightlyUrl = (iso: string, now?: Date): string | null => (iso === todayISO(now) ? NIGHTLY_URL : null);
