// BT-199: the days that matter, for the mark on a day. The NBA's part is calendarkit's list and rule, copied (its
// src/data/holidays.ts, shown there by src/slate/bigDay.tsx): change it there first. One word differs: "Christmas" is
// "Christmas Day" here, as the "Special game" mark says it. Football: only the word a bet's game was marked with.

import { normalize } from './normalize';
import { isFootball } from './tidy';
import type { Bet } from './types';

export interface DayMark {
  /** "Christmas Day", "Trade deadline". */
  label: string;
  /** One plain sentence on why the day matters. */
  why: string;
}

/** A date the season's schedule marks: [date, label, why]. Worked out on the server (`slimSchedule`), sent with the games. */
export type SeasonDay = [date: string, label: string, why: string];

const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
const nextDay = (date: string) => new Date(Date.parse(`${date}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const daysFrom = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

/** The n-th `dow` (0 = Sunday) of a month; n = -1: the last one. */
export function nthWeekday(year: number, month: number, dow: number, n: number): string {
  if (n > 0) return iso(year, month, 1 + ((dow - weekday(iso(year, month, 1)) + 7) % 7) + 7 * (n - 1));
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return iso(year, month, days - ((weekday(iso(year, month, days)) - dow + 7) % 7));
}

const XMAS = 'Christmas Day';
const XMAS_EVE = 'Christmas Eve';

/** The US national holidays on their real day, and Christmas Eve: every year, with or without a schedule. */
const HOLIDAYS: { label: string; why: string; date: (year: number) => string }[] = [
  { label: "New Year's Day", why: 'the first day of the year, and almost everybody is at home', date: (y) => iso(y, 1, 1) },
  { label: 'MLK Day', why: 'a holiday for Martin Luther King Jr., with NBA games from lunch until night', date: (y) => nthWeekday(y, 1, 1, 3) },
  { label: "Presidents' Day", why: 'a holiday, so lots of people have the day off', date: (y) => nthWeekday(y, 2, 1, 3) },
  { label: 'Memorial Day', why: 'a holiday at the start of summer, in the middle of the playoffs', date: (y) => nthWeekday(y, 5, 1, -1) },
  { label: 'Juneteenth', why: 'a holiday in June, when the NBA Finals are played', date: (y) => iso(y, 6, 19) },
  { label: 'Independence Day', why: "the country's birthday, with fireworks at night", date: (y) => iso(y, 7, 4) },
  { label: 'Labor Day', why: 'a holiday at the end of summer, a few weeks before the teams come back', date: (y) => nthWeekday(y, 9, 1, 1) },
  { label: 'Columbus Day', why: 'a holiday for some people, just before the season starts', date: (y) => nthWeekday(y, 10, 1, 2) },
  { label: 'Veterans Day', why: 'a holiday to thank the people who were soldiers', date: (y) => iso(y, 11, 11) },
  { label: 'Thanksgiving', why: 'families eat a big dinner together and the NBA takes the day off', date: (y) => nthWeekday(y, 11, 4, 4) },
  { label: XMAS_EVE, why: 'everybody is at home', date: (y) => iso(y, 12, 24) },
  { label: XMAS, why: 'the whole country watches these games', date: (y) => iso(y, 12, 25) },
];

export const holidaysOn = (date: string): DayMark[] => HOLIDAYS.filter((h) => h.date(Number(date.slice(0, 4))) === date).map((h) => ({ label: h.label, why: `${h.label}: ${h.why}` }));

const WHY = {
  playIn: 'Play-in: the teams in 7th to 10th place fight for the last playoff spots',
  playoffs: 'Playoffs start: from today a team that loses four times to the same team goes home',
};

/**
 * NBA dates the feed doesn't carry, by season (calendarkit's EXTRA_DAYS). One the feed gives later (play-in, playoffs)
 * wins over the one written here.
 */
export const EXTRA_DAYS: Record<string, { day: SeasonDay; key?: 'play-in' | 'playoffs' }[]> = {
  '2026-27': [
    { day: ['2027-02-11', 'Trade deadline', 'Trade deadline: the last day teams can swap players this season'] },
    ...['2027-04-13', '2027-04-14', '2027-04-15', '2027-04-16'].map((d) => ({ day: [d, 'Play-in', WHY.playIn] as SeasonDay, key: 'play-in' as const })),
    { day: ['2027-04-17', 'Playoffs start', WHY.playoffs], key: 'playoffs' },
  ],
};

/** What the rule reads of a game in the NBA's feed. */
export interface FeedGame {
  gameId?: string;
  gameDateEst?: string;
  gameSubtype?: string;
  gameSubLabel?: string;
}

/** The season's own big dates, from the raw feed: also its games with no teams yet, which the links leave out. */
export function seasonDays(raw: FeedGame[], seasonYear = ''): SeasonDay[] {
  // the game id says what kind of game it is; preseason and All-Star games are not the season's
  const kindOf: Record<string, 'regular' | 'playoffs' | 'play-in' | 'cup-final'> = { '002': 'regular', '004': 'playoffs', '005': 'play-in', '006': 'cup-final' };
  const games = raw
    .map((g) => ({ id: String(g.gameId ?? ''), date: String(g.gameDateEst ?? '').slice(0, 10), kind: kindOf[String(g.gameId ?? '').slice(0, 3)], knockout: g.gameSubtype === 'in-season-knockout', sub: g.gameSubLabel ?? '' }))
    .filter((g) => g.kind && /^\d{4}-\d{2}-\d{2}$/.test(g.date));
  const dates = [...new Set(games.map((g) => g.date))].sort();
  if (!dates.length) return [];
  const out = new Map<string, SeasonDay>();
  const add = (date: string, label: string, why: string) => void out.set(`${date}|${label}`, [date, label, why]);
  const start = Number(seasonYear.slice(0, 4)) || Number(dates[0]!.slice(0, 4));

  add(dates[0]!, 'Opening night', 'Opening night: the first games of the new season');
  const eve = `${start}-12-24`;
  if (!dates.includes(eve)) add(eve, XMAS_EVE, 'Christmas Eve: the NBA plays no games tonight, everybody is at home');
  for (const g of games) {
    if (g.kind === 'cup-final') add(g.date, 'Cup final', 'NBA Cup final: the winner takes the Cup home');
    else if (g.knockout && /quarter/i.test(g.sub)) add(g.date, 'Cup quarterfinals', 'NBA Cup quarterfinals: win and stay in the Cup, lose and you are out');
    else if (g.knockout && /semi/i.test(g.sub)) add(g.date, 'Cup semifinals', 'NBA Cup semifinals: the last four teams play for a place in the final');
    else if (g.knockout) add(g.date, 'Cup final', 'NBA Cup final: the winner takes the Cup home');
    if (g.kind === 'play-in') add(g.date, 'Play-in', WHY.playIn);
    // a playoff game's id has its round
    if (g.kind === 'playoffs' && g.id.charAt(7) === '4') add(g.date, 'NBA Finals', 'NBA Finals: the last two teams play for the title');
  }
  const of = (kind: string) => games.filter((g) => g.kind === kind).map((g) => g.date).sort();
  const playoffs = of('playoffs')[0];
  if (playoffs) add(playoffs, 'Playoffs start', WHY.playoffs);
  const last = of('regular').at(-1);
  if (last) add(last, 'Last day', 'Last day of the regular season: every team plays its last game on the same day');

  // the All-Star break: the longest run of days without a game in February (4 or more)
  const feb = dates.filter((d) => d.startsWith(`${start + 1}-02`) || d.startsWith(`${start + 1}-03-0`));
  let gap: { after: string; before: string; days: number } | undefined;
  for (let i = 1; i < feb.length; i++) {
    const days = daysFrom(feb[i - 1]!, feb[i]!) - 1;
    if (days >= 4 && (!gap || days > gap.days)) gap = { after: feb[i - 1]!, before: feb[i]!, days };
  }
  if (gap) for (let d = nextDay(gap.after); d < gap.before; d = nextDay(d)) add(d, 'All-Star break', 'All-Star break: no games for a few days while the best players play each other for fun');

  for (const x of EXTRA_DAYS[seasonYear] ?? []) if (!x.key || !of(x.key).length) add(...x.day);
  return [...out.values()].sort((a, b) => a[0].localeCompare(b[0]));
}

/** The words a football bet's "Special game" marks can give its day. */
const FOOTBALL_DAYS = ['Final', 'Derby'];

/** By day, the football words on that day's bets; worked out once for a list of bets. */
const footballCache = new WeakMap<object, Map<string, string[]>>();
type MarkedBet = Pick<Bet, 'gameDate' | 'placedDate' | 'special' | 'legs'>;
function footballDays(bets: MarkedBet[]): Map<string, string[]> {
  let out = footballCache.get(bets);
  if (out) return out;
  out = new Map();
  for (const b of bets) {
    if (!b.special?.length) continue;
    // a bet that names other sports only is no football
    const sports = b.legs.map((l) => l.sport.trim()).filter(Boolean);
    if (sports.length && !sports.some(isFootball)) continue;
    const date = b.gameDate || b.placedDate;
    const had = out.get(date) ?? [];
    const more = FOOTBALL_DAYS.filter((w) => !had.includes(w) && b.special!.some((t) => normalize(t) === normalize(w)));
    if (more.length) out.set(date, [...had, ...more]);
  }
  footballCache.set(bets, out);
  return out;
}

/** What a day's mark says, the shortest reason first, and its tooltip; null on an ordinary day. */
export function bigDayOf(date: string, bets: MarkedBet[], season: SeasonDay[] = []): { label: string; tip: string } | null {
  const marks = new Map(holidaysOn(date).map((m) => [m.label, m]));
  // the schedule's own sentence wins over the holiday's
  for (const [d, label, why] of season) if (d === date) marks.set(label, { label, why });
  for (const w of footballDays(bets).get(date) ?? []) marks.set(w, { label: w, why: `${w}: a football bet of this day is marked "${w}"` });
  if (!marks.size) return null;
  const list = [...marks.values()].sort((a, b) => a.label.length - b.label.length);
  return { label: list.map((m) => m.label).join(' · '), tip: list.map((m) => m.why).join('\n') };
}
