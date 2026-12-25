// BT-168: which rows fold to their main line, and what a click on an arrow or on "Hide legs" does.
import { describe, expect, it } from 'vitest';
import { flipFold, foldKey, hideAll, isUnfolded, NO_FOLDS, readFolds } from '@/lib/folds';
import { bet, leg } from './helpers';

describe('BT-168: which rows can fold', () => {
  it('a dutch, a rollover of two bets, a ladder and a combination do; a solo does not', () => {
    expect(foldKey({ kind: 'dutch', dutchId: 'd', bets: [bet({ dutchId: 'd' }), bet({ dutchId: 'd' })] })).toBe('dutch:d');
    expect(foldKey({ kind: 'rollover', rolloverId: 'r', bets: [bet({ rolloverId: 'r', result: 'won', banked: true }), bet({ rolloverId: 'r', createdAt: '2026-11-21T12:00:00.000Z' })] })).toBe('rollover:r');
    expect(foldKey({ kind: 'rollover', rolloverId: 'l', bets: [bet({ rolloverId: 'l', ladder: { goalRungs: null, goalAmount: null, taken: false } })] })).toBe('rollover:l');
    const combo = bet({ type: 'combination', legs: [leg(), leg()] });
    expect(foldKey({ kind: 'bet', bet: combo })).toBe(`bet:${combo.id}`);
    expect(foldKey({ kind: 'bet', bet: bet() })).toBeNull();
  });

  it('a rollover with one bet is that bet’s row: only a combination has lines under it', () => {
    expect(foldKey({ kind: 'rollover', rolloverId: 'r', bets: [bet({ rolloverId: 'r', result: 'won', banked: true })] })).toBeNull();
    const combo = bet({ rolloverId: 'r', result: 'won', banked: true, type: 'combination', legs: [leg(), leg()] });
    expect(foldKey({ kind: 'rollover', rolloverId: 'r', bets: [combo] })).toBe(`bet:${combo.id}`);
  });
});

describe('BT-168: folding', () => {
  it('a row starts as it always was, and its arrow turns it', () => {
    expect(isUnfolded(NO_FOLDS, 'dutch:d', true)).toBe(true);
    expect(isUnfolded(NO_FOLDS, 'bet:c', false)).toBe(false);
    const f = flipFold(NO_FOLDS, 'dutch:d');
    expect(isUnfolded(f, 'dutch:d', true)).toBe(false);
    expect(isUnfolded(flipFold(f, 'dutch:d'), 'dutch:d', true)).toBe(true);
  });

  it('"Hide legs" folds all, an arrow opens one, and unticked each row is as it was', () => {
    const one = flipFold(NO_FOLDS, 'dutch:d');
    const hidden = hideAll(one, true);
    expect(isUnfolded(hidden, 'rollover:r', true)).toBe(false);
    const f = flipFold(hidden, 'rollover:r');
    expect(isUnfolded(f, 'rollover:r', true)).toBe(true);
    expect(isUnfolded(f, 'dutch:e', true)).toBe(false);
    // a page without the box never sees it
    expect(isUnfolded(f, 'dutch:e', true, false)).toBe(true);
    expect(hideAll(f, false)).toEqual(one);
  });

  it('BT-200: no box folds a ladder itself, only its rungs; the Ladders page has a box of its own', () => {
    const f = hideAll(NO_FOLDS, true);
    // the ladder asks with no box, its dutch rung with the page's
    expect(isUnfolded(f, 'rollover:l', true, false)).toBe(true);
    expect(isUnfolded(f, 'dutch:rung1', true)).toBe(false);
    expect(isUnfolded(flipFold(f, 'rollover:l', false), 'rollover:l', true, false)).toBe(false);

    expect(isUnfolded(f, 'dutch:rung1', true, 'ladders')).toBe(true);
    const own = flipFold(hideAll(NO_FOLDS, true, 'ladders'), 'dutch:rung1', 'ladders');
    expect(isUnfolded(own, 'dutch:rung1', true, 'ladders')).toBe(true);
    expect(isUnfolded(own, 'dutch:rung2', true, 'ladders')).toBe(false);
    expect(isUnfolded(own, 'dutch:rung2', true)).toBe(true);
    expect(readFolds(JSON.stringify(own))).toEqual(own);
    // what was kept before this had no such box
    expect(readFolds('{"hide":true,"opened":[],"flipped":["a"]}')).toEqual({ hide: true, opened: [], flipped: ['a'], ladders: { hide: false, opened: [] } });
  });

  it('is read back, and unreadable text is no folds', () => {
    const f = flipFold(hideAll(flipFold(NO_FOLDS, 'a'), true), 'b');
    expect(readFolds(JSON.stringify(f))).toEqual(f);
    for (const t of [null, '', '{', '3', '{"opened":4}']) expect(readFolds(t)).toEqual(NO_FOLDS);
  });
});
