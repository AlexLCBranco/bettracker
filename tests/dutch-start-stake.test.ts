// BT-90: a new dutch starts at 1000 (the owner's 1u), not 100.
import { expect, it } from 'vitest';
import { DUTCH_START_STAKE } from '@/lib/dutching';

it('the dutch helper starts at 1000', () => {
  expect(DUTCH_START_STAKE).toBe('1000');
});
