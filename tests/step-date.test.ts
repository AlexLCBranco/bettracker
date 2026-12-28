// BT-268: the "‹" and "›" of a date box.
import { describe, expect, it } from 'vitest';
import { stepDate } from '@/lib/dates';

describe('BT-268: one day back or on', () => {
  it('over a month, a year and a leap day', () => {
    expect(stepDate('27/12/2026', 1)).toBe('28/12/2026');
    expect(stepDate('01/03/2027', -1)).toBe('28/02/2027');
    expect(stepDate('01/03/2028', -1)).toBe('29/02/2028');
    expect(stepDate('31/12/2026', 1)).toBe('01/01/2027');
    expect(stepDate('01/01/2027', -1)).toBe('31/12/2026');
  });
  it('from what is typed, an empty box from today, nothing from what is no date', () => {
    expect(stepDate('26/12', 1, '2026-12-27')).toBe('27/12/2026');
    expect(stepDate('tomorrow', 1, '2026-12-27')).toBe('29/12/2026');
    expect(stepDate(' ', 1, '2026-12-27')).toBe('28/12/2026');
    expect(stepDate('', -1, '2026-12-27')).toBe('26/12/2026');
    expect(stepDate('31/02', 1, '2026-12-27')).toBeNull();
  });
});
