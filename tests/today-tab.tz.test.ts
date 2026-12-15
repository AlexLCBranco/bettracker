// BT-108: the Today tab: every bet placed today (the app's day, ends 05:00), the one added last at the top.
import { describe, expect, it } from 'vitest';
import { todayISO } from '@/lib/dates';
import { parseTab, rowKeys, tabDays, TABS } from '@/lib/view';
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
