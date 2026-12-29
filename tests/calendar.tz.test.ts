// BT-69: the Analytics Calendar's month (runs in 3 time zones: dates are strings, never UTC maths).
import { describe, expect, it } from 'vitest';
import { waitingTotals } from '@/lib/bankedDays';
import { addMonths, calendarMonth, isMonth, monthCells, monthTitle } from '@/lib/calendar';
import { todayISO } from '@/lib/dates';
import { dateGroupRange, groupHref, matchGroup, parseGroups } from '@/lib/groupFilter';
import { bet, dutchBets } from './helpers';

const day = (m: ReturnType<typeof calendarMonth>, date: string) => m.weeks.flatMap((w) => w.days).find((d) => d.date === date)!;

describe('calendarMonth', () => {
  it('lays a month starting mid-week out in Monday-to-Sunday weeks', () => {
    // December 2026 starts on a Tuesday and ends on a Thursday
    const m = calendarMonth([], '2026-12', '2026-12-06');
    expect(m.weeks[0]!.from).toBe('2026-11-30');
    expect(m.weeks.at(-1)!.to).toBe('2027-01-03');
    expect(m.weeks).toHaveLength(5);
    expect(m.weeks.every((w) => w.days.length === 7)).toBe(true);
    expect(day(m, '2026-11-30').inMonth).toBe(false);
    expect(day(m, '2026-12-01').inMonth).toBe(true);
    expect(day(m, '2026-12-06').isToday).toBe(true);
  });

  it('an empty month has no NaN: no net, no strength', () => {
    const m = calendarMonth([], '2026-02', '2026-12-06');
    expect(m.net).toBeNull();
    expect(m.greenDays + m.redDays).toBe(0);
    for (const d of m.weeks.flatMap((w) => w.days)) {
      expect(d.net).toBeNull();
      expect(d.roi).toBeNull();
      expect(d.strength).toBe(0);
    }
  });

  it('a bet placed at 03:00 counts on the day before (the 05:00 day end)', () => {
    const date = todayISO(new Date(2026, 11, 6, 3, 0));
    const m = calendarMonth([bet({ gameDate: date, placedDate: date, result: 'won', stake: 10, odds: 2 })], '2026-12', '2026-12-06');
    expect(day(m, '2026-12-05').net).toBe(10);
    expect(day(m, '2026-12-06').net).toBeNull();
  });

  it('net and colour strength per day, the month total and green / red days', () => {
    const m = calendarMonth(
      [
        bet({ gameDate: '2026-12-02', result: 'won', stake: 100, odds: 2 }), // +100
        bet({ gameDate: '2026-12-03', result: 'lost', stake: 30 }), // -30
        bet({ gameDate: '2026-12-04', result: 'void', stake: 50 }), // 0
      ],
      '2026-12',
      '2026-12-06',
    );
    expect(day(m, '2026-12-02')).toMatchObject({ net: 100, wins: 1, losses: 0, strength: 4 });
    expect(day(m, '2026-12-03')).toMatchObject({ net: -30, wins: 0, losses: 1, strength: 2 });
    expect(day(m, '2026-12-04')).toMatchObject({ net: 0, strength: 0 });
    expect(m).toMatchObject({ net: 70, wins: 1, losses: 1, greenDays: 1, redDays: 1 });
    expect(m.weeks[0]).toMatchObject({ net: 70, wins: 1, losses: 1 });
  });

  it('a dutch is one bet in the record, its money bet by bet', () => {
    const m = calendarMonth(
      dutchBets('d1', [
        { gameDate: '2026-12-02', result: 'won', stake: 50, odds: 3 }, // +100
        { gameDate: '2026-12-02', result: 'lost', stake: 50, odds: 3 }, // -50
      ]),
      '2026-12',
      '2026-12-06',
    );
    expect(day(m, '2026-12-02')).toMatchObject({ bets: 1, wins: 1, losses: 0, net: 50, wagered: 100 });
  });

  it('a pending-only day has no net but counts its pending bets; a settled day can have pending too', () => {
    const m = calendarMonth(
      [bet({ gameDate: '2026-12-02' }), bet({ gameDate: '2026-12-03', result: 'won', stake: 10 }), bet({ gameDate: '2026-12-03' })],
      '2026-12',
      '2026-12-06',
    );
    expect(day(m, '2026-12-02')).toMatchObject({ net: null, pending: 1, bets: 1 });
    expect(day(m, '2026-12-03')).toMatchObject({ net: 10, pending: 1, bets: 2 });
  });

  it('a lost bonus bet costs no real money; a won one pays its winnings', () => {
    const m = calendarMonth(
      [bet({ gameDate: '2026-12-02', money: 'bonus', result: 'lost', stake: 40 }), bet({ gameDate: '2026-12-03', money: 'bonus', result: 'won', stake: 40, odds: 2.5 })],
      '2026-12',
      '2026-12-06',
    );
    expect(day(m, '2026-12-02')).toMatchObject({ net: 0, wagered: 0 });
    expect(day(m, '2026-12-03').net).toBe(60);
  });
});

describe('month helpers', () => {
  it('adds months across years and names them', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(addMonths('2026-05', -17)).toBe('2024-12');
    expect(monthTitle('2026-12')).toBe('December 2026');
    expect(isMonth('2026-12')).toBe(true);
    expect(isMonth('2026-13')).toBe(false);
    expect(isMonth(null)).toBe(false);
  });
});

describe('banked shots on the calendar', () => {
  const shot = (id: string, rows: Partial<Parameters<typeof bet>[0]>[]) => rows.map((r, i) => bet({ rolloverId: id, result: 'won', banked: true, createdAt: `2026-12-01T10:0${i}:00Z`, ...r }));
  const at = (bets: ReturnType<typeof bet>[], date: string) => day(calendarMonth(bets, '2026-12', '2026-12-06'), date);

  const odds = (bets: ReturnType<typeof bet>[], date: string) => at(bets, date).banked.map((w) => w.odds);

  it('says what was banked on each day, apart from the net and the pending bets', () => {
    const bets = [
      ...shot('s1', [{ stake: 100, odds: 1.2, gameDate: '2026-12-02' }, { stake: 120, odds: 1.25, gameDate: '2026-12-03' }]),
      ...shot('s2', [{ stake: 10, odds: 1.5, gameDate: '2026-12-03' }]),
      bet({ gameDate: '2026-12-03', result: 'lost', stake: 30 }),
      bet({ gameDate: '2026-12-03', result: 'pending', stake: 5 }),
    ];
    expect(at(bets, '2026-12-03')).toMatchObject({ net: -30, wins: 0, losses: 1, bets: 4, pending: 1 });
    expect(odds(bets, '2026-12-03')).toEqual([1.5, 1.5]);
    expect(waitingTotals(at(bets, '2026-12-03').banked)).toEqual([{ money: 'real', amount: 165 }]);
    // the first win stays on its own day; the money is waiting on the newest one only
    expect(odds(bets, '2026-12-02')).toEqual([1.2]);
    expect(waitingTotals(at(bets, '2026-12-02').banked)).toEqual([]);
  });

  it('stays on its day once the next bet is placed, which is pending again', () => {
    const bets = shot('s1', [{ stake: 100, odds: 1.2, gameDate: '2026-12-02' }, { stake: 120, odds: 1.6, gameDate: '2026-12-03', result: 'pending', banked: false }]);
    expect(at(bets, '2026-12-03')).toMatchObject({ pending: 1, banked: [] });
    expect(at(bets, '2026-12-02').banked).toMatchObject([{ odds: 1.2, fates: ['still riding'], waiting: [] }]);
  });

  it('a ladder between two rungs is not banked, and each money keeps its own total', () => {
    const ladder = { goalRungs: null, goalAmount: null, taken: false };
    const l = shot('l1', [{ stake: 100, odds: 2, gameDate: '2026-12-02', banked: false, ladder }]);
    expect(at(l, '2026-12-02')).toMatchObject({ pending: 1, banked: [] });
    const two = [...shot('a', [{ stake: 10, odds: 1.5, gameDate: '2026-12-02' }]), ...shot('h', [{ stake: 10, odds: 1.4, gameDate: '2026-12-02', money: 'hypothetical' }])];
    expect(waitingTotals(at(two, '2026-12-02').banked)).toEqual([{ money: 'real', amount: 15 }, { money: 'hypothetical', amount: 14 }]);
  });

  it('a shot banked from a dutch split is one win at the odds of the dutch, and leaves its dutch not pending', () => {
    const d = dutchBets('dx', [
      { gameDate: '2026-12-02', result: 'won', stake: 50, odds: 2.4, rolloverId: 'sx', banked: true },
      { gameDate: '2026-12-02', result: 'lost', stake: 50 },
    ]);
    expect(at(d, '2026-12-02')).toMatchObject({ bets: 1, pending: 0, banked: [{ odds: 1.2, bets: d }] });
    expect(waitingTotals(at(d, '2026-12-02').banked)).toEqual([{ money: 'real', amount: 120 }]);
    const next = bet({ rolloverId: 'sx', gameDate: '2026-12-04', result: 'won', banked: true, stake: 120, odds: 1.2, createdAt: '2026-12-09T10:00:00Z' });
    expect(odds([...d, next], '2026-12-02')).toEqual([1.2]);
    expect(odds([...d, next], '2026-12-04')).toEqual([1.44]);
    expect(waitingTotals(at([...d, next], '2026-12-04').banked)).toEqual([{ money: 'real', amount: 144 }]);
  });
});

describe('Day / Week filters (Bets page)', () => {
  const bets = [bet({ id: 'a', gameDate: '2026-12-02' }), bet({ id: 'b', gameDate: '2026-12-06' }), bet({ id: 'c', gameDate: '2026-12-07' })];

  it('round-trip through the address', () => {
    expect(groupHref([{ kind: 'day', key: '2026-12-02' }])).toBe('/?day=2026-12-02');
    expect(parseGroups(new URLSearchParams('week=2026-11-30'))).toEqual([{ kind: 'week', key: '2026-11-30' }]);
  });

  it('a day picks that day, a week Monday to Sunday, with a chip label', () => {
    expect(matchGroup(bets, { kind: 'day', key: '2026-12-02' }).bets.map((b) => b.id)).toEqual(['a']);
    const w = matchGroup(bets, { kind: 'week', key: '2026-11-30' });
    expect(w.bets.map((b) => b.id)).toEqual(['a', 'b']);
    expect(w.label).toMatch(/30 Nov.*6 Dec/);
    expect(dateGroupRange({ kind: 'week', key: '2026-11-30' })).toEqual({ from: '2026-11-30', to: '2026-12-06' });
    expect(dateGroupRange({ kind: 'day', key: 'nope' })).toBeNull();
  });

  it('a dutch spanning two days sits on its earliest day, as on the Calendar', () => {
    const d = dutchBets('dx', [{ gameDate: '2026-12-02' }, { gameDate: '2026-12-03' }]);
    expect(matchGroup(d, { kind: 'day', key: '2026-12-02' }).bets).toHaveLength(2);
    expect(matchGroup(d, { kind: 'day', key: '2026-12-03' }).bets).toHaveLength(0);
    expect(day(calendarMonth(d, '2026-12', '2026-12-06'), '2026-12-02').bets).toBe(1);
  });
});

describe('monthCells (BT-317)', () => {
  it('weeks from Sunday, nothing before the 1st or after the last day', () => {
    const oct = monthCells('2026-10');
    expect([oct.length, oct.indexOf('2026-10-01'), oct.filter(Boolean).length, oct.at(-1)]).toEqual([35, 4, 31, '2026-10-31']);
    // a 1st on a Sunday and on a Monday, a leap February, the turn of the year
    expect(monthCells('2026-11').indexOf('2026-11-01')).toBe(0);
    expect(monthCells('2026-06').indexOf('2026-06-01')).toBe(1);
    expect(monthCells('2028-02').filter(Boolean)).toHaveLength(29);
    expect(monthCells('2026-12').filter(Boolean).at(-1)).toBe('2026-12-31');
  });
});
