// BT-335, BT-350: when a spot is said out loud, as bad, good or level, and what is said.
import { describe, expect, it } from 'vitest';
import { spotPicks } from '@/lib/spotRecord';
import { recordText, SPOT_SAYS, spotBasis, spotsNow } from '@/lib/spotWarning';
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
    expect(now(run('LLLLVP')).state).toBeNull();
    expect(now(run('LLLLL')).state).toBe('bad');
  });
  it('goes by the rate its average odds need: under it, at it, over it', () => {
    // 1.25 needs 80%
    expect([now(run('WWWLL', { odds: 1.25 })).state, now(run('WWWWL', { odds: 1.25 })).state, now(run('WWWWW', { odds: 1.25 })).state]).toEqual(['bad', 'level', 'good']);
    // 2–3 pays at 3.00
    expect(now(run('WWLLL', { odds: 3 })).state).toBe('good');
  });
  it('only by the last 30 days', () => {
    expect(now([...run('LLLL'), ...run('LLL', { date: '2026-11-30' })])).toMatchObject({ state: null, record: { lost: 4 } });
  });
  it('says the numbers', () => {
    const r = now(run('WLLLLLLL')).record;
    expect(`${recordText(r)} · ${SPOT_SAYS.bad}`).toBe('1–7 · You fall for it every time. STOP.');
    expect(spotBasis(r)).toBe('Last 30 days at average odds 1.20: you win 12.5%, they need 83.3%.');
  });
  it('BT-350: 0–10, 5–5 and 10–0 are all said out loud; within 5 points of the odds is level', () => {
    const at = (results: string, odds: number) => now(run(results, { odds })).state;
    expect(['LLLLLLLLLL', 'WWWWWLLLLL', 'WWWWWWWWWW'].map((r) => at(r, 1.9))).toEqual(['bad', 'level', 'good']);
    // 5–5 against the odds: 50% where 1.20 needs 83.3%, and 3.00 needs 33.3%
    expect([at('WWWWWLLLLL', 1.2), at('WWWWWLLLLL', 3)]).toEqual(['bad', 'good']);
    // 5 points under, over, and just past each: 55%, 45%, 55.6%, 44.4% needed
    expect([1 / 0.55, 1 / 0.45, 1.8, 2.25].map((o) => at('WWWWWLLLLL', o))).toEqual(['level', 'level', 'bad', 'good']);
  });
  it('BT-350: with no odds on any pick there is nothing to judge it by', () => {
    const picks = spotPicks(run('LLLLL')).map((p) => ({ ...p, leg: { ...p.leg, odds: null } }));
    expect(spotsNow(picks, [{ spot: OUT }], TODAY)[0]).toMatchObject({ state: null, record: { lost: 5 } });
  });
  it('is about the pair when that alone is bad, else about the spot', () => {
    const good = run('WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW', { market: 'Points' });
    expect(now([...run('LLLLL'), ...good])).toMatchObject({ state: 'bad', label: `Moneyline · ${OUT}`, record: { lost: 5, won: 0 } });
    expect(now([...run('LLLLL'), ...good], 'Points')).toMatchObject({ state: 'good', label: OUT, record: { settled: 45 } });
    expect(now([...run('LLL'), ...run('LL', { market: 'Points' })])).toMatchObject({ state: 'bad', label: OUT, record: { lost: 5 } });
  });
  it('is one line per spot, none without one', () => {
    const picks = spotPicks(run('LLL'));
    expect(spotsNow(picks, [{ spot: OUT, market: 'a' }, { spot: OUT.toUpperCase(), market: 'b' }, { spot: 'new' }, {}], TODAY).map((x) => x.picks.length)).toEqual([3, 0]);
  });
});
