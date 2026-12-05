// 2026-12-05: a pending solo bet whose selection is a line can be settled from what happened (an option, not automatic).
import { describe, expect, it } from 'vitest';
import { soloSettle } from '@/lib/actuals';

describe('soloSettle', () => {
  it('reads "30+", "over", "under" lines against what happened', () => {
    expect(soloSettle('Shai 30+', '27 pts', 'pending')).toBe('lost');
    expect(soloSettle('Shai 30+', '30', 'pending')).toBe('won');
    expect(soloSettle('Shai over 29.5', '31 pts', 'pending')).toBe('won');
    expect(soloSettle('Shai under 29.5', '31', 'pending')).toBe('lost');
  });

  it('nothing to offer: settled already, no actual, or no line in the selection', () => {
    expect(soloSettle('Shai 30+', '27', 'won')).toBeNull();
    expect(soloSettle('Shai 30+', '', 'pending')).toBeNull();
    expect(soloSettle('Shai 30 pts', '27', 'pending')).toBeNull();
  });
});
