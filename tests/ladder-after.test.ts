// "If it had kept going": the picks after a ladder is over, settled on their own and counted nowhere.
import { describe, expect, it } from 'vitest';
import { afterText, ladderAfter } from '@/lib/ladderAfter';
import { readPlanned, toPlay, withPlanned } from '@/lib/ladderPlan';
import { chainSummary } from '@/lib/rollover';
import type { Bet, Ladder, PickResult, PlannedPick } from '@/lib/types';
import { bet } from './helpers';

const L: Ladder = { goalRungs: null, goalAmount: null, taken: false };
const pick = (selection: string, odds: number | null, result?: PickResult, date = ''): PlannedPick => ({ id: selection, selection, odds, date, ...(result ? { result } : {}) });
const chain = (planned: PlannedPick[], over: Partial<Bet>[] = [{ result: 'lost' }], l: Partial<Ladder> = {}) =>
  over.map((o, i) => bet({ rolloverId: 'l', ladder: withPlanned({ ...L, ...l }, planned), stake: 20, odds: 4.46, createdAt: `2026-11-20T12:00:00.00${i}Z`, ...o }));
const money = (n: number) => n.toFixed(2);
const text = (c: Bet[]) => afterText(ladderAfter(c)!, money);

describe('ladderAfter', () => {
  it('only for a ladder that is over', () => {
    expect(ladderAfter(chain([], [{}]))).toBeNull();
    expect(ladderAfter(chain([], [{ result: 'won' }]))).toBeNull();
    expect(ladderAfter([bet({ result: 'lost' })])).toBeNull();
    expect(ladderAfter(chain([]))).toMatchObject({ lost: true, start: 89.2, steps: [] });
    expect(text(chain([]))).toBe('Had that rung won, 89.20 would be on the next one');
  });

  it('each pick is the next rung with everything on it', () => {
    const a = ladderAfter(chain([pick('Rockets', 1.39, undefined, '2026-12-22'), pick('Pacers', 1.75, 'won', '2026-12-21')]))!;
    expect(a.steps.map((s) => [s.pick.id, s.rung, s.amount, s.state])).toEqual([['Pacers', 2, 156.1, 'won'], ['Rockets', 3, 216.98, 'open']]);
    expect(a.now).toBe(156.1);
    expect(afterText(a, money)).toBe('It would be at 156.10 · 216.98 if the rest wins (odds 10.85)');
  });

  it('all to play, all won, a void', () => {
    expect(text(chain([pick('a', 2)]))).toBe('178.40 if it all wins (odds 8.92)');
    expect(text(chain([pick('a', 2, 'won'), pick('v', 3, 'void')]))).toBe('It would be at 178.40 (odds 8.92)');
  });

  it('a lost pick ends it: what was on it, and nothing after it', () => {
    const a = ladderAfter(chain([pick('a', 2, 'won'), pick('b', 1.5, 'lost'), pick('c', 3, 'won')]))!;
    expect(a.steps.map((s) => [s.state, s.amount])).toEqual([['won', 178.4], ['lost', null], ['after', null]]);
    expect(a.best).toBeNull();
    expect(afterText(a, money)).toBe('It would have died on b anyway, with 178.40 on it');
  });

  it('missing odds: no invented money', () => {
    expect(text(chain([pick('a', null)]))).toBe('Add the missing odds to see what it would pay');
    expect(text(chain([pick('a', null, 'won')]))).toBe('Still alive');
    expect(text(chain([pick('a', null, 'won'), pick('b', 2, 'lost')]))).toBe('It would have died on b anyway');
    expect(text(chain([pick('a', 2, 'won'), pick('b', null)]))).toBe('It would be at 178.40 · add the missing odds to see what it would pay');
  });

  it('says which pick would have reached the goal', () => {
    expect(text(chain([pick('a', 2, 'won'), pick('b', 2, 'lost')], undefined, { goalAmount: 150 }))).toBe('It would have died on b anyway, with 178.40 on it · goal of 150.00 reached with a');
    expect(text(chain([pick('a', 2)], undefined, { goalAmount: 150 }))).not.toContain('goal');
  });

  it('starts from the money really on the rung that lost; a bonus rung pays its winnings, as real money', () => {
    expect(ladderAfter(chain([], [{ result: 'cash-out', cashout: 50 }, { stake: 50, odds: 2, result: 'lost' }]))!.start).toBe(100);
    expect(ladderAfter(chain([pick('a', 2, 'won')], [{ money: 'bonus', stake: 100, odds: 3, result: 'lost' }]))).toMatchObject({ start: 200, money: 'real', now: 400 });
  });

  it('money taken: goes on from what was taken', () => {
    const c = chain([pick('a', 2, 'lost')], [{ odds: 2, result: 'won' }], { taken: true });
    expect(ladderAfter(c)).toMatchObject({ lost: false, start: 40 });
    expect(text(c)).toBe('It would have died on a, with 40.00 on it');
  });

  it('counts nowhere, keeps its results when read back, and a settled pick starts no ladder', () => {
    const picks = [pick('a', 2, 'won'), pick('b', 2)];
    const { bets: _a, rungs: _c, ...withPicks } = chainSummary(chain(picks));
    const { bets: _b, rungs: _d, ...plain } = chainSummary(chain([]));
    void [_a, _b, _c, _d];
    expect(withPicks).toEqual(plain);
    expect(readPlanned(picks)).toEqual(picks);
    expect(readPlanned([{ ...picks[1], result: 'maybe' }])).toEqual([picks[1]]);
    expect(toPlay(picks).map((p) => p.id)).toEqual(['b']);
  });
});
