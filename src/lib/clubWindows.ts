// BT-347: what a football club's line in the panel's list of games says of it: its place in its league, and three squares:
// the window before this match's, this match, the window after. The windows are footykit's (its src/data/windows.ts:
// midweek Tuesday to Thursday, weekend Friday to Monday), its border colours too (config/compColors.ts, FK-86): change
// them there first. All of it is in footykit's snapshot, which the page has already; what is not known is not drawn. Pure.

import { firstMatchUrl } from './boxScore';
import { addDays, formatGameDay } from './dates';
import { whenText, startTime } from './dayRail';
import { competitionText } from './footballRound';
import type { FootballSnapshot, SnapshotMatch } from './mySlate';
import { appDay, localDay } from './ramble';
import { homeFirst } from './railScore';
import { ordinal } from './teamNights';

/** Every league match has this border; a cup its own colour. */
export const LEAGUE_COLOR = '#8b93a3';
const OTHER_COLOR = '#d7ccc8';
const COMP_COLORS: Record<string, string> = {
  'uefa.champions': '#f4f4f4',
  'uefa.champions_qual': '#c4d4e8',
  'uefa.europa': '#ff8c00',
  'uefa.europa_qual': '#ffc078',
  'uefa.europa.conf': '#b6f500',
  'uefa.europa.conf_qual': '#7a9a1e',
  'uefa.super_cup': '#d6c48a',
  'conmebol.libertadores': '#ffd500',
  'conmebol.sudamericana': '#ff6fae',
  'conmebol.recopa': '#a86b32',
  'bra.copa_do_brazil': '#00e5c0',
  'bra.copa_do_nordeste': '#c49a6c',
  'bra.supercopa_do_brazil': '#5c6bc0',
  'bra.camp.carioca': '#9b7bff',
  'bra.camp.paulista': '#7b5cff',
  'bra.camp.mineiro': '#b89cff',
  'bra.camp.gaucho': '#8a6fe0',
  'eng.fa': '#ff00aa',
  'eng.league_cup': '#00d0ff',
  'eng.charity': '#e8d9a8',
  'esp.copa_del_rey': '#ffc400',
  'esp.super_cup': '#8d6e63',
  'ita.coppa_italia': '#3d5afe',
  'ita.super_cup': '#ffb3b3',
  'ger.dfb_pokal': '#00b8d4',
  'ger.super_cup': '#ff80ab',
  'fra.coupe_de_france': '#ff9ec7',
  'fra.super_cup': '#80deea',
  'fifa.intercontinental_cup': '#d4af37',
  'fifa.cwc': '#e6c200',
};

export interface ClubSquare {
  /** "@PSG", "LEE"; this match: its competition, "PL". '' = the window has no match. */
  text: string;
  /** The competition's border colour; null for an empty window. */
  color: string | null;
  /** Of a match played in the window before. */
  result: 'won' | 'drawn' | 'lost' | null;
  /** The pop-up's lines. */
  lines: string[];
  /** The match on Sofascore; '' for an empty window. */
  url: string;
}

export interface ClubLine {
  /** The club's three letters, where the name has no room. */
  short: string;
  /** "4th", and in words; null: in no league's table. */
  place: { text: string; title: string } | null;
  /** Before, this match, after; null: not known (a club footykit does not follow). */
  squares: [ClubSquare | null, ClubSquare, ClubSquare | null];
}

const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();

/** The first day (a Tuesday or a Friday) of the window a day is in. */
export function windowStart(day: string): string {
  const wd = weekday(day);
  return addDays(day, wd >= 2 && wd <= 4 ? 2 - wd : -((wd + 2) % 7));
}
const isMidweek = (start: string) => weekday(start) === 2;
export const windowBefore = (start: string) => addDays(start, isMidweek(start) ? -4 : -3);
export const windowAfter = (start: string) => addDays(start, isMidweek(start) ? 3 : 4);
/** "weekend, Fri 25 Dec to Mon 28 Dec". */
const windowText = (start: string) => `${isMidweek(start) ? 'midweek' : 'weekend'}, ${formatGameDay(start)} to ${formatGameDay(addDays(start, isMidweek(start) ? 2 : 3))}`;

const isPlayed = (m: SnapshotMatch) => m.st === 'post' && m.hs != null && m.as != null;
const windowOf = (m: SnapshotMatch) => windowStart(localDay(Date.parse(m.t)));

/** Each team's matches in every competition, by kick-off, without the ones called off; once per snapshot. */
const cache = new WeakMap<FootballSnapshot, Map<string, SnapshotMatch[]>>();
function matchesOf(s: FootballSnapshot, team: string): SnapshotMatch[] {
  let all = cache.get(s);
  if (!all) {
    all = new Map();
    for (const m of [...s.matches].sort((a, b) => a.t.localeCompare(b.t))) {
      if (m.st === 'can' || m.st === 'ppd' || Number.isNaN(Date.parse(m.t))) continue;
      for (const id of [m.h, m.a]) all.set(id, [...(all.get(id) ?? []), m]);
    }
    cache.set(s, all);
  }
  return all.get(team) ?? [];
}

const nameOf = (s: FootballSnapshot, id: string) => s.teams[id]?.short || s.teams[id]?.name || '?';
const letters = (s: FootballSnapshot, id: string) => (s.teams[id]?.abbr || nameOf(s, id)).slice(0, 3).toUpperCase();
const colorOf = (s: FootballSnapshot, c = '') => (s.comps?.[c]?.kind === 'league' ? LEAGUE_COLOR : (COMP_COLORS[c] ?? OTHER_COLOR));

function placeOf(s: FootballSnapshot, team: string): ClubLine['place'] {
  for (const [slug, comp] of Object.entries(s.comps ?? {})) {
    if (comp.kind !== 'league') continue;
    for (const t of s.tables?.[slug] ?? []) {
      const row = t.rows.find((r) => r.team === team);
      // before a season's first game the order says nothing
      if (row?.rank && t.rows.some((r) => r.p > 0)) return { text: ordinal(row.rank), title: `${nameOf(s, team)}: ${ordinal(row.rank)} in the ${comp.name} table now` };
    }
  }
  return null;
}

function resultOf(m: SnapshotMatch, team: string): ClubSquare['result'] {
  if (!isPlayed(m)) return null;
  const [own, other] = m.h === team ? [m.hs!, m.as!] : [m.as!, m.hs!];
  return own > other ? 'won' : own < other ? 'lost' : 'drawn';
}

/** "Sun 27 Dec · 13:30": the app's day of the start; its own date while the hour is not decided. */
const dayOf = (m: SnapshotMatch) => (m.tbd ? localDay(Date.parse(m.t)) : appDay(Date.parse(m.t)));

function wordsOf(s: FootballSnapshot, m: SnapshotMatch, more: SnapshotMatch[], team: string): string[] {
  const kicks = m.hp != null && m.ap != null ? ` (${m.hp}–${m.ap} on penalties)` : '';
  const opponent = (x: SnapshotMatch) => (x.h === team ? `v ${nameOf(s, x.a)}` : `@ ${nameOf(s, x.h)}`);
  return [
    competitionText(s, m),
    isPlayed(m) ? `${nameOf(s, m.h)} ${m.hs}–${m.as} ${nameOf(s, m.a)}${kicks}` : `${nameOf(s, m.h)} x ${nameOf(s, m.a)}`,
    whenText(dayOf(m), m.tbd ? '' : startTime(m.t)),
    ...(more.length ? [`+${more.length} in the same window: ${more.map((x) => `${opponent(x)}, ${formatGameDay(dayOf(x))}`).join('; ')}`] : []),
  ].filter(Boolean);
}

const urlOf = (s: FootballSnapshot, m: SnapshotMatch) => firstMatchUrl('sofascore.com', nameOf(s, m.h), nameOf(s, m.a), dayOf(m));

/** The square of the window before (`way` -1) or after (1): of two matches in it the one nearest to this match. */
function squareAt(s: FootballSnapshot, team: string, start: string, way: -1 | 1): ClubSquare | null {
  const mine = matchesOf(s, team);
  const there = mine.filter((m) => windowOf(m) === start);
  if (!there.length) {
    // only a followed club's schedule is whole: for another one no match means not known
    if (!s.clubs?.some((c) => c.id === team)) return null;
    const why = start > windowOf(mine.at(-1)!) ? 'Nothing scheduled yet' : start < windowOf(mine[0]!) ? 'Before the season' : 'No match';
    return { text: '', color: null, result: null, lines: [`${why}: ${windowText(start)}`], url: '' };
  }
  const m = way < 0 ? there.at(-1)! : there[0]!;
  const home = m.h === team;
  return {
    text: `${home ? '' : '@'}${letters(s, home ? m.a : m.h)}`,
    color: colorOf(s, m.c),
    result: way < 0 ? resultOf(m, team) : null,
    lines: wordsOf(s, m, there.filter((x) => x !== m), team),
    url: urlOf(s, m),
  };
}

/**
 * The two lines of a match, in the order of its name; null for a club nothing is known of (its line stays as it was).
 * `url`: this match's own link, when one is pasted.
 */
export function clubLines(name: string, m: SnapshotMatch, s: FootballSnapshot, url?: string): [ClubLine | null, ClubLine | null] | null {
  const first = homeFirst(name, m, s);
  const comp = s.comps?.[m.c ?? ''];
  if (first == null || !comp?.code) return null;
  const start = windowOf(m);
  const line = (team: string): ClubLine | null => {
    const place = placeOf(s, team);
    const [before, after] = [squareAt(s, team, windowBefore(start), -1), squareAt(s, team, windowAfter(start), 1)];
    if (!place && !before && !after) return null;
    const more = matchesOf(s, team).filter((x) => x.id !== m.id && windowOf(x) === start);
    return { short: letters(s, team), place, squares: [before, { text: comp.code!, color: colorOf(s, m.c), result: null, lines: wordsOf(s, m, more, team), url: url ?? urlOf(s, m) }, after] };
  };
  const [home, away] = [line(m.h), line(m.a)];
  return home || away ? (first ? [home, away] : [away, home]) : null;
}
