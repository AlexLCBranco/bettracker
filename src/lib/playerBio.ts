// BT-318: who an NBA player is, for the head of his page in "Players & teams": his face and number, and one line under his name.
// The data is StatMuse Builder's (its data/players.json, SM-42, read by src/lib/server/playersFile.ts), and so are the line's words
// and links (its src/domain/bio.ts): change them there first. A field the file does not have is left out, never guessed. Pure.

import { nbaTeamName } from './boxScore';
import { teamLeadersUrl } from './dayLinks';
import { nicknameOf } from './nicknames';
import { playersNamed } from './playerBox';

/** One player of the file; a season is the year it ends (2024 is 2023-24). */
export interface PlayerBio {
  name: string;
  /** His photo's address. */
  face?: string;
  number?: string;
  /** "SAC" */
  team?: string;
  born?: string;
  /** The season of his first NBA game. */
  debut?: number;
  /** NBA seasons before this one: 0 is a rookie. */
  experience?: number;
  /** Missing: not drafted. */
  draft?: { year: number; round: number; pick: number; team?: string };
  /** US colleges, oldest first. Missing: none. */
  colleges?: { id: string; name: string; seasons: { year: number }[] }[];
  from?: { city?: string; state?: string; country?: string };
}

export interface PlayersFile {
  /** "2026-27" */
  season: string;
  players: PlayerBio[];
}

/** BT-361: a player and his team now, for the game of a pick that names none (`findGame`, src/lib/ppBoard.ts). */
export type RosterPlayer = Pick<PlayerBio, 'name' | 'team'>;

export const isPlayersFile = (v: unknown): v is PlayersFile => {
  const f = v as Partial<PlayersFile> | null;
  return typeof f?.season === 'string' && /^\d{4}-\d{2}$/.test(f.season) && Array.isArray(f.players) && f.players.length > 0 && f.players.every((p) => typeof p?.name === 'string');
};

/**
 * The one player these names are (`namesOf` of src/lib/nicknames.ts: as typed, joined, and what a nickname stands for); null when
 * nobody is, or two can be. A nickname itself is not looked for: "Luka" is Doncic, on a roster or not, never another Luka.
 */
export function findBio<P extends { name: string }>(players: P[], names: string[]): P | null {
  const found = playersNamed(players, names.filter((n) => !nicknameOf(n)));
  return found.length === 1 ? found[0]! : null;
}

export interface BioPart {
  key: 'team' | 'age' | 'year' | 'draft' | 'college' | 'home';
  text: string;
  /** The page it opens. */
  href?: string;
  /** Its hover: what the link opens, or the whole of a short word. */
  title?: string;
}

const seasonLabel = (year: number) => `${year - 1}-${String(year % 100).padStart(2, '0')}`;

/** "2016-17" for one season, "2015-18" for seasons in a row, each one listed when there is a gap. */
function yearsLabel(years: number[]): string {
  if (!years.length) return '';
  if (years.length === 1) return seasonLabel(years[0]!);
  if (years.some((y, i) => i > 0 && y !== years[i - 1]! + 1)) return years.map(seasonLabel).join(', ');
  return `${years[0]! - 1}-${String(years.at(-1)! % 100).padStart(2, '0')}`;
}

function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
}

/** Whole years between two "YYYY-MM-DD" days; null when `born` is not one. */
function ageOn(born: string | undefined, today: string): number | null {
  if (!born || !/^\d{4}-\d{2}-\d{2}$/.test(born)) return null;
  return Number(today.slice(0, 4)) - Number(born.slice(0, 4)) - (today.slice(5) >= born.slice(5) ? 0 : 1);
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const longDate = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8))}, ${iso.slice(0, 4)}`;

/** ESPN's oldest college season with a team page. */
const FIRST_COLLEGE_PAGE = 2003;

/** "SAC · 20 · Rookie · Draft 2026, pick 7 · Arkansas 2025-26 · Detroit, MI", in pieces. `today`: "YYYY-MM-DD"; `season`: the file's own. */
export function bioLine(p: PlayerBio, today: string, season: string): BioPart[] {
  const out: BioPart[] = [];
  if (p.team) {
    const name = nbaTeamName(p.team);
    out.push({ key: 'team', text: p.team, href: teamLeadersUrl(name), title: `See the ${name} team leaders on StatMuse Builder` });
  }
  const age = ageOn(p.born, today);
  if (age !== null) out.push({ key: 'age', text: String(age), title: `Born ${longDate(p.born!)}: he is ${age}.` });
  if (p.experience !== undefined) {
    const n = p.experience;
    const first = p.debut ?? Number(season.slice(0, 4)) + 1 - n;
    out.push({ key: 'year', text: n === 0 ? 'Rookie' : `${ordinal(n + 1)} year`, title: n === 0 ? `This is his first NBA season (${season}).` : `This is his ${ordinal(n + 1)} NBA season; his first was ${seasonLabel(first)}.` });
  }
  const d = p.draft;
  // the team that drafted him only when it is not his team now
  if (d) out.push({ key: 'draft', text: `Draft ${d.year}, ${d.round > 1 ? `round ${d.round}, ` : ''}pick ${d.pick}${d.team && d.team !== p.team ? ` (${d.team})` : ''}`, href: `https://www.basketball-reference.com/draft/NBA_${d.year}.html`, title: `See every pick of the ${d.year} draft` });
  else out.push({ key: 'draft', text: 'Not drafted' });
  const c = p.colleges?.at(-1);
  if (c) {
    const years = c.seasons.map((s) => s.year);
    const last = years.at(-1);
    out.push({
      key: 'college',
      text: [c.name, yearsLabel(years)].filter(Boolean).join(' '),
      ...(last && last >= FIRST_COLLEGE_PAGE && { href: `https://www.espn.com/mens-college-basketball/team/stats/_/id/${encodeURIComponent(c.id)}/season/${last}`, title: `See the ${c.name} team of ${seasonLabel(last)}` }),
    });
  } else out.push({ key: 'college', text: 'No US college' });
  const f = p.from;
  const home = !f ? '' : f.country === 'USA' ? [f.city, f.state].filter(Boolean).join(', ') : (f.country ?? f.city ?? '');
  if (home) out.push({ key: 'home', text: home });
  return out;
}
