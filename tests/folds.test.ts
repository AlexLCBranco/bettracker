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

  it('is read back, and unreadable text is no folds', () => {
    const f = flipFold(hideAll(flipFold(NO_FOLDS, 'a'), true), 'b');
    expect(readFolds(JSON.stringify(f))).toEqual(f);
    for (const t of [null, '', '{', '3', '{"opened":4}']) expect(readFolds(t)).toEqual(NO_FOLDS);
  });
});
