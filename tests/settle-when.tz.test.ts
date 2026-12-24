// BT-211: the line over the Open tab: how many bets settle today, and when the next ones do.
import { describe, expect, it } from 'vitest';
import { todayISO } from '@/lib/dates';
import { settleParts } from '@/lib/settleWhen';
import type { Bet } from '@/lib/types';
import { tabDays } from '@/lib/view';
import { bet, dutchBets } from './helpers';

const TODAY = '2026-12-24';
const FRI = '2026-12-25';
const on = (gameDate: string, over: Partial<Bet> = {}) => bet({ gameDate, placedDate: '2026-12-20', ...over });
const parts = (bets: Bet[], today = TODAY) => settleParts(tabDays(bets, 'open', today), bets, today);
const line = (bets: Bet[], today = TODAY) => parts(bets, today).map((p) => p.text).join(' · ');
const friday = () => [on(FRI), on(FRI), on(FRI), on(FRI)];
const ladder = { taken: false } as Bet['ladder'];

describe('BT-211: when the open bets settle', () => {
  it("today 0 and Friday 4: the owner's sentence, Friday leading to its day", () => {
    expect(line(friday())).toBe('0 settling today · 4 on Fri 25 Dec');
    expect(parts(friday()).map((p) => p.day)).toEqual([null, FRI]);
  });

  it('a ladder rung today and a banked shot waiting change nothing', () => {
    const rung = on(TODAY, { rolloverId: 'l', ladder });
    const waiting = on(TODAY, { rolloverId: 's', result: 'won', banked: true });
    const oldRung = on('2026-12-23', { rolloverId: 'l2', ladder });
    expect(line([rung, waiting, oldRung, ...friday()])).toBe('0 settling today · 4 on Fri 25 Dec');
  });

  it('only a ladder, or nothing at all: nothing is counted', () => {
    expect(parts([on(TODAY, { rolloverId: 'l', ladder })])).toEqual([]);
    expect(parts([on(TODAY, { result: 'won' })])).toEqual([]);
  });

  it('a dutch is one, on the day of its first split to play', () => {
    const d = dutchBets('d', [{ gameDate: FRI }, { gameDate: '2026-12-27' }]);
    expect(line(d)).toBe('0 settling today · 1 on Fri 25 Dec');
  });

  it('a rollover being played is one, on the day of the bet being played', () => {
    const shot = [on('2026-12-22', { rolloverId: 'r', result: 'won', banked: true }), on(FRI, { rolloverId: 'r' })];
    expect(line(shot)).toBe('0 settling today · 1 on Fri 25 Dec');
  });

  it('a dutch and the shot one of its splits started are one bet', () => {
    const d = dutchBets('d', [{ gameDate: TODAY, result: 'won', banked: true, rolloverId: 'r' }, { gameDate: TODAY }]);
    expect(line([...d, on(FRI, { rolloverId: 'r' })])).toBe('1 settling today');
  });

  it('more days after the next one are "later", leading to the first of them', () => {
    const bets = [on(TODAY), on('2026-12-30'), on('2026-12-28'), on('2026-12-28'), ...friday()];
    expect(line(bets)).toBe('1 settling today · 4 on Fri 25 Dec · 3 later');
    expect(parts(bets).map((p) => p.day)).toEqual([TODAY, FRI, '2026-12-28']);
  });

  it('open bets of earlier days come first, leading to the oldest', () => {
    const bets = [on('2026-12-23'), on('2026-12-21'), on(FRI)];
    expect(line(bets)).toBe('2 to settle from before · 0 settling today · 1 on Fri 25 Dec');
    expect(parts(bets)[0]!.day).toBe('2026-12-21');
  });

  it("03:00 is still yesterday's day; 05:00 is not", () => {
    expect(line([on(TODAY)], todayISO(new Date(2026, 11, 25, 3)))).toBe('1 settling today');
    expect(line([on(TODAY)], todayISO(new Date(2026, 11, 25, 5)))).toBe('1 to settle from before · 0 settling today');
  });

  it('a day of another year says its year', () => {
    expect(line([on('2027-01-02')])).toBe('0 settling today · 1 on Sat 2 Jan 2027');
  });
});
