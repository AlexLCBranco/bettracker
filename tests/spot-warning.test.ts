// BT-335: when a spot is called bad, and what is said.
import { describe, expect, it } from 'vitest';
import { spotPicks } from '@/lib/spotRecord';
import { spotsNow, warningText } from '@/lib/spotWarning';
import { bet, leg } from './helpers';

const TODAY = '2026-12-30';
const OUT = 'missing players';
/** "WLL": a solo each. */
const run = (results: string, { odds = 1.2, market = 'Moneyline', date = '2026-12-20' } = {}) =>
  [...results].map((r) => {
    const result = r === 'W' ? 'won' : r === 'L' ? 'lost' : r === 'V' ? 'void' : 'pending';
    return bet({ result, odds, gameDate: date, placedDate: date, legs: [leg({ spot: OUT, market, odds, result })] });
  });
const now = (bets: ReturnType<typeof run>, market = 'Moneyline') => spotsNow(spotPicks(bets), [{ spot: OUT, market }], TODAY)[0]!;

describe('BT-335: a spot he keeps losing', () => {
  it('needs 5 picks won or lost: 4, a void and an open one are not enough', () => {
    expect(now(run('LLLLVP')).bad).toBe(false);
    expect(now(run('LLLLL')).bad).toBe(true);
  });
  it('is bad under the rate its average odds need, not at it or over it', () => {
    // 1.25 needs 80%
    expect([now(run('WWWLL', { odds: 1.25 })).bad, now(run('WWWWL', { odds: 1.25 })).bad, now(run('WWWWW', { odds: 1.25 })).bad]).toEqual([true, false, false]);
    // 2–3 is fine at 3.00
    expect(now(run('WWLLL', { odds: 3 })).bad).toBe(false);
  });
  it('only by the last 30 days', () => {
    expect(now([...run('LLLL'), ...run('LLL', { date: '2026-11-30' })])).toMatchObject({ bad: false, record: { lost: 4 } });
  });
  it('says the numbers', () => {
    expect(warningText(now(run('WLLLLLLL')).record)).toBe('You are 1–7 on this in the last 30 days at average odds 1.20. You fall for it every time. STOP.');
  });
  it('is about the pair when that alone is bad, else about the spot', () => {
    const good = run('WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW', { market: 'Points' });
    expect(now([...run('LLLLL'), ...good])).toMatchObject({ bad: true, label: `Moneyline · ${OUT}`, record: { lost: 5, won: 0 } });
    expect(now([...run('LLLLL'), ...good], 'Points')).toMatchObject({ bad: false, label: OUT, record: { settled: 45 } });
    expect(now([...run('LLL'), ...run('LL', { market: 'Points' })])).toMatchObject({ bad: true, label: OUT, record: { lost: 5 } });
  });
  it('is one line per spot, none without one', () => {
    const picks = spotPicks(run('LLL'));
    expect(spotsNow(picks, [{ spot: OUT, market: 'a' }, { spot: OUT.toUpperCase(), market: 'b' }, { spot: 'new' }, {}], TODAY).map((x) => x.picks.length)).toEqual([3, 0]);
  });
});
