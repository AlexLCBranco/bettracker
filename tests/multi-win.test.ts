// A dutch with two or more splits hit gets a "Double win" (Triple, n×) label.
import { describe, expect, it } from 'vitest';
import { multiWinLabel } from '@/lib/hits';
import type { Result } from '@/lib/types';
import { dutchBets } from './helpers';

const d = (...r: Result[]) => dutchBets('d1', r.map((result) => ({ result, stake: 50, odds: 3 })));

describe('multiWinLabel', () => {
  it('none for one hit or none', () => {
    expect(multiWinLabel(d('won', 'lost'))).toBeNull();
    expect(multiWinLabel(d('lost', 'lost'))).toBeNull();
    expect(multiWinLabel(d('won', 'void'))).toBeNull();
  });
  it('two hits: Double win (half won counts, also while a split is pending)', () => {
    expect(multiWinLabel(d('won', 'won'))).toBe('Double win');
    expect(multiWinLabel(d('won', 'half-won', 'lost'))).toBe('Double win');
    expect(multiWinLabel(d('won', 'won', 'pending'))).toBe('Double win');
  });
  it('three: Triple win; four: 4× win', () => {
    expect(multiWinLabel(d('won', 'won', 'won'))).toBe('Triple win');
    expect(multiWinLabel(d('won', 'won', 'won', 'won'))).toBe('4× win');
  });
});
