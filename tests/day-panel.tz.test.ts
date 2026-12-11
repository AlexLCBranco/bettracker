// BT-91: which bets the Calendar's day panel shows, and how ← / → step between days with bets (3 time zones).
import { describe, expect, it } from 'vitest';
import { calendarMonth } from '@/lib/calendar';
import { todayISO } from '@/lib/dates';
import { betDays, cardHref, dayRows, stepDay } from '@/lib/dayPanel';
import { rowKey } from '@/lib/dutch';
import { bet, dutchBets } from './helpers';

describe('day panel', () => {
  const solo8 = bet({ gameDate: '2000-01-08', placedDate: '2000-01-08' });
  const solo9 = bet({ gameDate: '2000-01-09', placedDate: '2000-01-08' });
  // a dutch with splits on the 9th and 10th sits whole on its earliest day, as on the Bets table and the cell
  const dutch = dutchBets('d1', [{ gameDate: '2000-01-10' }, { gameDate: '2000-01-09' }]);
  const later = bet({ gameDate: '2000-01-20' });
  const all = [solo8, solo9, ...dutch, later];

  it('holds the rows of its game day, a dutch whole on its earliest day', () => {
    expect(dayRows(all, '2000-01-08').map(rowKey)).toEqual([`bet:${solo8.id}`]);
    expect(dayRows(all, '2000-01-09').map(rowKey).sort()).toEqual([`bet:${solo9.id}`, 'dutch:d1'].sort());
    expect(dayRows(all, '2000-01-10')).toEqual([]);
    // the placed date does not matter: solo9 was placed on the 8th
    expect(dayRows(all, '2000-01-08')).toHaveLength(1);
  });

  it('counts the same bets as the calendar cell', () => {
    const cell = calendarMonth(all, '2000-01', '2000-01-31').weeks.flatMap((w) => w.days).find((d) => d.date === '2000-01-09')!;
    expect(cell.bets).toBe(dayRows(all, '2000-01-09').length);
  });

  it('steps to the previous / next day with bets, skipping empty days and across months', () => {
    const days = betDays([...all, bet({ gameDate: '1999-12-31' })]);
    expect(days).toEqual(['1999-12-31', '2000-01-08', '2000-01-09', '2000-01-20']);
    expect(stepDay(days, '2000-01-09', 1)).toBe('2000-01-20');
    expect(stepDay(days, '2000-01-09', -1)).toBe('2000-01-08');
    expect(stepDay(days, '2000-01-08', -1)).toBe('1999-12-31');
    // from an empty day too
    expect(stepDay(days, '2000-01-15', -1)).toBe('2000-01-09');
    expect(stepDay(days, '2000-01-20', 1)).toBeNull();
    expect(stepDay(days, '1999-12-31', -1)).toBeNull();
  });

  it("today's outline follows the app's day, which ends at 05:00 (BT-43)", () => {
    // 04:59 on the 9th is still the 8th; 05:00 is the 9th
    const early = todayISO(new Date(2000, 0, 9, 4, 59));
    const five = todayISO(new Date(2000, 0, 9, 5, 0));
    expect(early).toBe('2000-01-08');
    expect(five).toBe('2000-01-09');
    const cells = (t: string) => calendarMonth(all, '2000-01', t).weeks.flatMap((w) => w.days).filter((d) => d.isToday).map((d) => d.date);
    expect(cells(early)).toEqual(['2000-01-08']);
    expect(cells(five)).toEqual(['2000-01-09']);
  });

  it("a card opens the Bets page on that day with the card's row selected", () => {
    expect(cardHref('2000-01-09', 'dutch:d1')).toBe('/?day=2000-01-09&sel=dutch%3Ad1');
  });
});
