// BT-108: the Today tab: every bet placed today (the app's day, ends 05:00), the one added last at the top.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { betStart, slimSchedule, teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { todayISO } from '@/lib/dates';
import { isOnDay } from '@/lib/dayRail';
import { parseTab, rowKeys, tabDays, TAB_TITLE, TABS, todayDays } from '@/lib/view';
import type { Bet } from '@/lib/types';

let n = 0;
/** A bet added at a local time: its placed date is the app's day then, as the bet form fills it. */
const added = (at: Date, over: Partial<Bet> = {}): Bet => {
  const id = `t${++n}`;
  return {
    id,
    noBrainer: false,
    book: '',
    placedDate: todayISO(at),
    gameDate: todayISO(at),
    type: 'solo',
    situation: 'pregame',
    stake: 10,
    odds: 2,
    result: 'pending',
    cashout: null,
    preAnalysis: '',
    liveAnalysis: '',
    postAnalysis: '',
    betText: id,
    legs: [],
    money: 'real',
    label: '',
    dutchId: null,
    rolloverId: null,
    banked: false,
    wouldHave: null,
    unitSize: null,
    ladder: null,
    createdAt: at.toISOString(),
    updatedAt: at.toISOString(),
    ...over,
  };
};
const local = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m);
const today = todayISO(local(15, 12));

describe('BT-108: the Today tab', () => {
  it('is the first tab; the default tab is still All; ?tab=today opens it', () => {
    expect(TABS[0]).toBe('today');
    expect(parseTab(null)).toBe('all');
    expect(parseTab('today')).toBe('today');
  });

  it('holds the bets placed in the app day, newest added first, around the 05:00 line', () => {
    const lateLastNight = added(local(15, 4)); // 04:00: still yesterday's app day
    const early = added(local(15, 6)); // 06:00: today
    const noon = added(local(15, 12), { result: 'won' });
    const evening = added(local(15, 20), { result: 'cash-out', cashout: 5 });
    const yesterday = added(local(14, 18));
    const days = tabDays([yesterday, early, evening, lateLastNight, noon], 'today', today);
    expect(days).toHaveLength(1);
    expect(days[0]!.flat).toBe(true);
    expect(days[0]!.section).toBeUndefined();
    expect(rowKeys(days)).toEqual([`bet:${evening.id}`, `bet:${noon.id}`, `bet:${early.id}`]);
  });

  it('a dutch or a rollover is one row, placed by its newest part', () => {
    const solo = added(local(15, 10));
    const d1 = added(local(15, 9), { dutchId: 'd' });
    const d2 = added(local(15, 11), { dutchId: 'd' });
    const r1 = added(local(14, 21), { rolloverId: 'r', result: 'won' }); // bet 1 yesterday
    const r2 = added(local(15, 8), { rolloverId: 'r' }); // bet 2 today
    expect(rowKeys(tabDays([solo, d1, d2, r1, r2], 'today', today))).toEqual(['dutch:d', `bet:${solo.id}`, 'rollover:r']);
  });

  it('nothing placed today: no rows', () => {
    expect(tabDays([added(local(14, 12))], 'today', today)).toEqual([]);
  });
});

describe('BT-114: the Today tab also lists what finishes today', () => {
  const yesterday = todayISO(local(14, 12));
  it('placed yesterday with its game today: listed under "Finishing today", after the bets placed today', () => {
    const early = added(local(14, 18), { gameDate: today });
    const placedToday = added(local(15, 10));
    const days = todayDays([early, placedToday], today);
    expect(days.map((d) => d.section)).toEqual([undefined, 'finishing']);
    expect(days.every((d) => d.flat)).toBe(true);
    expect(rowKeys(days)).toEqual([`bet:${placedToday.id}`, `bet:${early.id}`]);
  });

  it('a banked rollover whose next leg is today, and a ladder step today, are listed, settled or not', () => {
    const r1 = added(local(13, 12), { rolloverId: 'r', result: 'won', banked: true, gameDate: yesterday });
    const r2 = added(local(14, 12), { rolloverId: 'r', gameDate: today });
    const l1 = added(local(14, 13), { rolloverId: 'l', ladder: { goalRungs: null, goalAmount: null, taken: false }, result: 'won', gameDate: today });
    expect(rowKeys(todayDays([r1, r2, l1], today))).toEqual(['rollover:l', 'rollover:r']);
  });

  it('a dutch with one split today is listed once', () => {
    const d1 = added(local(14, 9), { dutchId: 'd', gameDate: today });
    const d2 = added(local(14, 9, 1), { dutchId: 'd', gameDate: yesterday, result: 'lost' });
    expect(rowKeys(todayDays([d1, d2], today))).toEqual(['dutch:d']);
  });

  it('placed today with its game today: once, in the first part', () => {
    const b = added(local(15, 9), { gameDate: today });
    const days = todayDays([b], today);
    expect(days).toHaveLength(1);
    expect(days[0]!.section).toBeUndefined();
    expect(rowKeys(days)).toEqual([`bet:${b.id}`]);
  });

  it('placed yesterday with its game yesterday: not listed', () => {
    expect(todayDays([added(local(14, 12))], today)).toEqual([]);
  });

  it('a game at 01:00 counts for the day before (the app day ends at 05:00)', () => {
    // at 01:00 on the 16th the app's day is still the 15th: a bet on that game is dated the 15th and is on Today
    const at1 = local(16, 1);
    expect(todayISO(at1)).toBe(today);
    const b = added(local(14, 20), { gameDate: todayISO(at1) });
    expect(rowKeys(todayDays([b], todayISO(at1)))).toEqual([`bet:${b.id}`]);
  });

  it('finishing rows go by tip-off when known (rows without one after, newest added first)', () => {
    const schedule = slimSchedule(JSON.parse(readFileSync('tests/fixtures/nba-schedule.json', 'utf8')));
    const teams = teamIndex(schedule.teams);
    const day = '2026-10-22';
    const leg = (game: string) => ({ id: game, sport: 'Basketball', game, market: 'Moneyline', selection: 'x', odds: 2, result: 'pending' as const, actual: '' });
    const late = added(local(10, 10), { placedDate: '2026-10-21', gameDate: day, legs: [leg('Nuggets @ Thunder')] }); // 01:30Z next day
    const early = added(local(10, 11), { placedDate: '2026-10-21', gameDate: day, legs: [leg('Cavs @ Sixers')] }); // 23:00Z
    const noTime = added(local(10, 12), { placedDate: '2026-10-21', gameDate: day, legs: [leg('Flamengo x Palmeiras')] });
    const startOf = (b: Bet) => betStart(b, schedule, teams);
    expect(startOf(early)).toBe('2026-10-22T23:00:00Z');
    expect(rowKeys(todayDays([noTime, late, early], day, startOf))).toEqual([`bet:${early.id}`, `bet:${late.id}`, `bet:${noTime.id}`]);
  });

  it('the tab says so in its hover text', () => {
    expect(TAB_TITLE.today).toMatch(/Finishing today/);
  });
});

describe('BT-378: only bets on today’s games', () => {
  const tomorrow = todayISO(local(16, 12));
  const keys = (bets: Bet[], day = today, isOn?: (b: Bet) => boolean) => rowKeys(tabDays(bets, 'today', day, undefined, isOn));

  it('placed today for tomorrow: not in today’s rows nor its count, in tomorrow’s, and still on All and Open', () => {
    const ahead = added(local(15, 12), { gameDate: tomorrow });
    const tonight = added(local(15, 11));
    expect(keys([ahead, tonight])).toEqual([`bet:${tonight.id}`]);
    expect(keys([ahead, tonight], tomorrow)).toEqual([`bet:${ahead.id}`]);
    for (const tab of ['all', 'open'] as const) expect(rowKeys(tabDays([ahead, tonight], tab, today))).toContain(`bet:${ahead.id}`);
  });

  it('placed today on a game of yesterday: not listed; with no game date at all: on the day it was placed', () => {
    const bare = added(local(15, 10), { gameDate: '' });
    expect(keys([added(local(15, 12), { gameDate: todayISO(local(14, 12)) }), bare])).toEqual([`bet:${bare.id}`]);
  });

  it('a shot whose next bet, placed today, is for tomorrow is there for its game of today only', () => {
    const r1 = added(local(14, 12), { rolloverId: 'r', result: 'won', banked: true, gameDate: today });
    const r2 = added(local(15, 12), { rolloverId: 'r', gameDate: tomorrow });
    expect(todayDays([r1, r2], today).map((d) => [d.section, rowKeys([d])])).toEqual([['finishing', ['rollover:r']]]);
    expect(keys([{ ...r1, gameDate: todayISO(local(14, 12)) }, r2])).toEqual([]);
  });

  it('goes by the day the row says: a 00:30 start is the night before’s, whatever date was saved; a bet over two nights is on both', () => {
    const schedule: NbaSchedule = {
      teams: [],
      games: [
        ['1', '2026-12-15', 'MIA', 'NOP', '2026-12-16T03:30:00Z'], // 00:30 on the 16th in Brazil
        ['2', '2026-12-16', 'BOS', 'NYK', '2026-12-17T00:00:00Z'],
      ],
    };
    const teams = new Map([['heat', 'MIA'], ['pelicans', 'NOP'], ['celtics', 'BOS'], ['knicks', 'NYK']]);
    const leg = (game: string) => ({ id: game, sport: 'Basketball', game, market: 'Moneyline', selection: 'x', odds: 2, result: 'pending' as const, actual: '' });
    const on = (day: string) => (b: Bet) => isOnDay(b, day, schedule, teams);
    const late = added(local(14, 12), { gameDate: '2026-12-16', legs: [leg('Heat @ Pelicans')] });
    const both = added(local(14, 13), { gameDate: '2026-12-16', legs: [leg('Heat @ Pelicans'), leg('Celtics @ Knicks')] });
    const other = added(local(14, 14), { gameDate: '2026-12-16', legs: [leg('Flamengo x Palmeiras')] });
    const at = (day: string) => keys([late, both, other], day, on(day)).sort();
    expect(at('2026-12-15')).toEqual([`bet:${late.id}`, `bet:${both.id}`].sort());
    expect(at('2026-12-16')).toEqual([`bet:${both.id}`, `bet:${other.id}`].sort());
    expect(at('2026-12-17')).toEqual([]);
  });
});
