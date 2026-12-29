// BT-69: the Analytics Calendar tab. One month as a grid of Monday-to-Sunday weeks (the Bets table's weeks, BT-58),
// each day with its net. A day holds the bets the Bets table puts under it (`rowDate`: game day, a dutch on its
// earliest day, a rollover on its newest), and its figures come from `summarize`, so they cannot drift from the
// table's day headers. The wins banked on a day are said beside its net and record, in neither (BT-195, bankedDays.ts). Months and days are local "YYYY-MM-DD" strings, never Date maths in UTC.

import { addDays } from './dates';
import { countBets, groupRows, inNormalRecord, recordBets, rowBets, wonRungs } from './dutch';
import { ladderEnds, type LadderEnd } from './ladderEnds';
import { bankedWinsByDay, type BankedWin } from './bankedDays';
import { inRange } from './period';
import { bankedItems, collapseRollovers } from './rollover';
import { summarize, summarizeUnits } from './stats';
import { rowDate, weekStart } from './table';
import type { Bet } from './types';
import { asUnitBets } from './units';

export interface CalendarDay {
  date: string;
  /** Day of the month, 1-31. */
  day: number;
  /** False for the days of the weeks' ends that belong to the month before or after. */
  inMonth: boolean;
  isToday: boolean;
  /** Bets, a dutch counted once; no ladder (BT-251: `ladders`). */
  bets: number;
  /** The ladders in its rows, however they stand; with `bets`, 0 = a day with nothing on it. */
  ladders: number;
  /** BT-251: how the ladders that ended this day did, in no win or loss here. */
  ends: LadderEnd[];
  /** Net of the settled bets; null when nothing that day is settled. */
  net: number | null;
  wins: number;
  losses: number;
  /** Still to settle: a shot banked and waiting is not one of them. */
  pending: number;
  /** BT-195: the wins banked that day, whatever became of them since; in no other figure here. */
  banked: BankedWin[];
  wagered: number;
  /** Net / settled stake; null with no settled stake. */
  roi: number | null;
  /** 0 (no net or exactly 0) to 4: the size of the day's net next to the biggest day of the month. */
  strength: 0 | 1 | 2 | 3 | 4;
}

export interface CalendarWeek {
  /** Monday and Sunday. */
  from: string;
  to: string;
  days: CalendarDay[];
  net: number | null;
  wins: number;
  losses: number;
  bets: number;
  ladders: number;
  ends: LadderEnd[];
  /** The wins banked on its days (BT-195). */
  banked: BankedWin[];
}

export interface CalendarMonth {
  /** "YYYY-MM". */
  month: string;
  weeks: CalendarWeek[];
  net: number | null;
  wins: number;
  losses: number;
  ends: LadderEnd[];
  greenDays: number;
  redDays: number;
  /** The wins banked on the month's own days (BT-195). */
  banked: BankedWin[];
}

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
export const isMonth = (s: string | null | undefined): s is string => !!s && MONTH_RE.test(s);

/** "2026-12" plus or minus some months. */
export function addMonths(month: string, n: number): string {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7)) - 1 + n;
  const yy = y + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  return `${yy}-${String(mm + 1).padStart(2, '0')}`;
}

/** BT-317: a month's days in weeks from Sunday, as calendarkit's date picker has them; null: a place before the 1st or after the last day. */
export function monthCells(month: string): (string | null)[] {
  const first = `${month}-01`;
  const next = `${addMonths(month, 1)}-01`;
  const cells: (string | null)[] = [];
  // the week's Sunday is the day before its Monday, or the 1st itself
  const monday = weekStart(addDays(first, 1));
  for (let d = addDays(monday, -1); d < next; d = addDays(d, 1)) cells.push(d < first ? null : d);
  while (cells.length % 7) cells.push(null);
  return cells;
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "2026-12" → "December 2026". */
export const monthTitle = (month: string) => `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

const hasSettled = (bets: Bet[]) => collapseRollovers(bets).some((b) => b.result !== 'pending');

/** `won`: the first rungs of ladders won on these days (`wonRungs`): wins here, wherever their ladder stands. */
function figures(bets: Bet[], units: boolean, won: Bet[]) {
  const s = (units && summarizeUnits(bets)) || summarize(bets);
  const c = countBets([...recordBets(bets).filter((b) => !b.rungOf), ...won]);
  const ladders = groupRows(bets).filter((r) => !inNormalRecord(r)).length;
  return { bets: c.count, ladders, ends: ladderEnds(bets), net: hasSettled(bets) ? s.netProfit : null, wins: c.wins, losses: c.losses, pending: s.pendingCount, wagered: s.totalWagered, roi: s.roi };
}

/**
 * The month's grid: every week that has a day of the month, Monday first. `today` outlines its day. `units`: every
 * amount in units, when the bets can be counted so; each day, week and month is worked out on its own (BT-190).
 */
export function calendarMonth(bets: Bet[], month: string, today: string, units = false): CalendarMonth {
  const first = `${month}-01`;
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  const start = weekStart(first);
  const end = addDays(weekStart(last), 6);

  // each table row on its day, whole (a dutch is never split across days)
  const u = units ? asUnitBets(bets) : null;
  const per = u?.per ?? 1;
  const open = new Set(bankedItems(bets).map((it) => it.rolloverId));
  const bankedOn = bankedWinsByDay(u?.bets ?? bets);
  const banked = (date: string) => (bankedOn.get(date) ?? []).map((w) => ({ ...w, waiting: w.waiting.map((it) => ({ ...it, amount: it.amount / per })) }));
  const byDay = new Map<string, Bet[]>();
  for (const r of groupRows(bets)) {
    const d = rowDate(r);
    if (d < start || d > end) continue;
    byDay.set(d, [...(byDay.get(d) ?? []), ...rowBets(r)]);
  }
  const rungs = wonRungs(bets);
  const wonIn = (from: string, to: string) => rungs.filter((b) => inRange(b.gameDate || b.placedDate, { from, to }));
  // every bet of a banked shot is settled: taken out of its shot, none is pending (nor is the dutch it came from)
  const pendingOf = (day: Bet[]) => countBets(day.map((b) => (b.rolloverId && open.has(b.rolloverId) ? { ...b, rolloverId: null } : b))).pending;

  const weeks: CalendarWeek[] = [];
  for (let mon = start; mon <= end; mon = addDays(mon, 7)) {
    const days: CalendarDay[] = [];
    for (let i = 0; i < 7; i++) {
      const date = addDays(mon, i);
      const own = byDay.get(date) ?? [];
      days.push({
        date,
        day: Number(date.slice(8)),
        inMonth: date.slice(0, 7) === month,
        isToday: date === today,
        ...figures(own, !!u, wonIn(date, date)),
        pending: pendingOf(own),
        banked: banked(date),
        strength: 0,
      });
    }
    const w = figures(days.flatMap((d) => byDay.get(d.date) ?? []), !!u, wonIn(mon, addDays(mon, 6)));
    weeks.push({ from: mon, to: addDays(mon, 6), days, net: w.net, wins: w.wins, losses: w.losses, bets: w.bets, ladders: w.ladders, ends: w.ends, banked: days.flatMap((d) => d.banked) });
  }

  const inMonth = weeks.flatMap((w) => w.days).filter((d) => d.inMonth);
  const biggest = Math.max(0, ...inMonth.map((d) => Math.abs(d.net ?? 0)));
  for (const d of weeks.flatMap((w) => w.days)) {
    if (!d.net || biggest === 0) continue;
    d.strength = Math.min(4, Math.max(1, Math.ceil((Math.abs(d.net) / biggest) * 4))) as CalendarDay['strength'];
  }
  const m = figures(inMonth.flatMap((d) => byDay.get(d.date) ?? []), !!u, wonIn(first, last));
  return {
    month,
    weeks,
    net: m.net,
    wins: m.wins,
    losses: m.losses,
    ends: m.ends,
    greenDays: inMonth.filter((d) => (d.net ?? 0) > 0).length,
    redDays: inMonth.filter((d) => (d.net ?? 0) < 0).length,
    banked: inMonth.flatMap((d) => d.banked),
  };
}
