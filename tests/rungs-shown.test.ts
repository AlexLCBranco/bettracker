// BT-269: which rungs of a ladder the Bets table puts in the "2 rungs won ›" line, and what opens it.
import { describe, expect, it } from 'vitest';
import { isUnfolded, NO_FOLDS, openTo } from '@/lib/folds';
import { earlierKey, earlierRungs, earlierText, foundEarlier } from '@/lib/rungsShown';
import type { Bet, Result } from '@/lib/types';
import { bet } from './helpers';

const goal = { goalRungs: null, goalAmount: null, taken: false };
const chain = (results: Result[], over: Partial<Bet> = {}) =>
  results.map((result, i) => bet({ rolloverId: 'l', ladder: goal, result, stake: 100 * 2 ** i, createdAt: `2026-11-2${i}T12:00:00.000Z`, ...over }));
const says = (c: Bet[]) => earlierText(c, earlierRungs(c));

describe('BT-269: the rung shown', () => {
  it('pending: the one being played, over the ones before it', () => {
    const c = chain(['won', 'won', 'pending']);
    expect(earlierRungs(c)).toBe(2);
    expect(says(c)).toBe('2 rungs won');
    expect(earlierRungs(chain(['pending']))).toBe(0);
  });
  it('the next rung still to be placed, planned or not: every rung played is in the line', () => {
    const planned = chain(['won'], { ladder: { ...goal, planned: [{ id: 'p', selection: 'Lakers', odds: 2 }] } } as Partial<Bet>);
    expect(earlierRungs(planned)).toBe(1);
    expect(says(planned)).toBe('1 rung won');
    expect(earlierRungs(chain(['won', 'won']))).toBe(2);
  });
  it('over: the last rung, lost or taken', () => {
    expect(earlierRungs(chain(['won', 'won', 'lost']))).toBe(2);
    expect(earlierRungs(chain(['won', 'won', 'won'], { ladder: { ...goal, taken: true } }))).toBe(2);
    expect(earlierRungs(chain(['lost']))).toBe(0);
  });
  it('a dutch is one rung, and "before" when one was no plain win', () => {
    const c = chain(['won', 'lost', 'void', 'pending']);
    for (const b of c.slice(0, 2)) b.dutchId = 'd';
    expect(earlierRungs(c)).toBe(2);
    expect(says(c)).toBe('2 rungs before');
  });
  it('a plain rollover has no such line', () => expect(earlierRungs(chain(['won', 'pending'], { ladder: null }))).toBe(0));
});

describe('BT-269: what opens it', () => {
  const c = chain(['won', 'won', 'pending']);
  const found = (ids: number[], text: boolean) => ({ ids: new Set(ids.map((i) => c[i]!.id)), text, mark: '' });
  it('a search that finds an earlier rung, always; a filter only when it is not on the rung shown too', () => {
    expect(foundEarlier(c, null)).toBe(false);
    expect(foundEarlier(c, found([0], true))).toBe(true);
    expect(foundEarlier(c, found([0, 2], true))).toBe(true);
    expect(foundEarlier(c, found([2], true))).toBe(false);
    expect(foundEarlier(c, found([0], false))).toBe(true);
    expect(foundEarlier(c, found([0, 1, 2], false))).toBe(false);
  });
  it('a link to a bet opens what hides it, and nothing else', () => {
    const open = (f: typeof NO_FOLDS) => isUnfolded(f, earlierKey('l'), false, false);
    expect(open(openTo(NO_FOLDS, c, c[0]!.id))).toBe(true);
    expect(openTo(NO_FOLDS, c, c[2]!.id)).toEqual(NO_FOLDS);
    const shut = { ...NO_FOLDS, flipped: ['rollover:l'] };
    expect(isUnfolded(openTo(shut, c, c[2]!.id), 'rollover:l', true, false)).toBe(true);
    // already open: it stays open
    expect(open(openTo(openTo(NO_FOLDS, c, c[0]!.id), c, c[1]!.id))).toBe(true);
  });
});
