// BT-48: the day header's NBA Slate and football links.
import { describe, expect, it } from 'vitest';
import { footballDayUrl, liveDayUrl, nbaSlateUrl, nightlyUrl, whiteboardDayUrl } from '@/lib/dayLinks';

describe('day links', () => {
  it('calendarkit NBA Slate for the day', () => {
    expect(nbaSlateUrl('2026-11-24')).toBe('https://gauntlet-home.vercel.app/calendar?view=league&layout=slate&on=2026-11-24');
    // BT-379
    expect(liveDayUrl('2026-11-24')).toBe('https://databallr.com/live/2026-11-24');
  });
  it('footykit day view for the day, named both ways footykit reads it (BT-262)', () => {
    expect(footballDayUrl('2027-01-01')).toBe('https://gauntlet-home.vercel.app/football?day=2027-01-01&date=2027-01-01');
  });
  it('BT-46: the gauntlet whiteboard page of the day', () => {
    expect(whiteboardDayUrl('2026-12-08')).toBe('https://gauntlet-home.vercel.app/?date=2026-12-08');
  });
  it('BT-210: NBA Nightly on the app’s today only, which at 03:00 is still the day before', () => {
    const url = 'https://nba-nightly.vercel.app/';
    const of = (now: Date) => ['2026-12-23', '2026-12-24', '2026-12-25'].map((d) => nightlyUrl(d, now));
    expect(of(new Date(2026, 11, 24, 21))).toEqual([null, url, null]);
    expect(of(new Date(2026, 11, 25, 3))).toEqual([null, url, null]);
    expect(of(new Date(2026, 11, 25, 5))).toEqual([null, null, url]);
  });
});
