// BT-148: a rollover with one bet is one row; from two legs on it is a header over its legs.
import { describe, expect, it } from 'vitest';
import { keyHints } from '@/lib/keyHints';
import { onlyBet, shotLine, shotRows } from '@/lib/shotRow';
import type { Bet } from '@/lib/types';
import { bet } from './helpers';

const won = (over: Partial<Bet> = {}) => bet({ stake: 1000, odds: 1.52, money: 'hypothetical', result: 'won', rolloverId: 'r', banked: true, ...over });
const later = { createdAt: '2026-11-21T12:00:00.000Z' };
const plain = (s: string) => s.replace(/\u00a0/g, ' ');

describe('BT-148: the rows of a rollover', () => {
  it('one leg: one row, with what is banked under it', () => {
    const b = won();
    const m = shotRows([b]);
    expect(m).toMatchObject({ rows: 1, bet: { id: b.id } });
    expect(plain(m.rows === 1 ? m.line : '')).toBe('Banked H$ 1.520,00 @ 1.52 · needs a Mini · 1.19+');
  });

  it('two legs: a header and its legs', () => {
    const m = shotRows([won(), bet({ stake: 1520, odds: 1.3, rolloverId: 'r', ...later })]);
    expect(m.rows).toBe(2);
    expect(m.rows === 2 && m.legs.length).toBe(2);
  });

  it('a dutch as its one leg is several bets: it keeps the header; a ladder always does', () => {
    expect(shotRows([bet({ rolloverId: 'r', dutchId: 'd' }), bet({ rolloverId: 'r', dutchId: 'd', ...later })]).rows).toBe(2);
    expect(shotRows([won({ banked: false, ladder: { goalRungs: null, goalAmount: null, taken: false } })]).rows).toBe(2);
  });

  it('a finished one says so, one with nothing banked says it is a rollover', () => {
    expect(shotLine([won({ banked: false })])).toMatchObject({ kind: 'again' });
    expect(shotRows([won({ banked: false })])).toMatchObject({ rows: 1, line: 'Finished @ 1.52 · needs a Mini · 1.19+' });
    expect(shotRows([won({ banked: false, result: 'pending' })])).toMatchObject({ rows: 1, line: 'Rollover' });
  });

  it("its row takes the bet's keys: a cash-out still asks what would have happened", () => {
    const b = won({ result: 'cash-out', cashout: 1400 });
    expect(onlyBet([b])?.id).toBe(b.id);
    expect(keyHints('rollover:r', [b])[0]!.map((h) => h.label)).toEqual(['woulda won', 'woulda lost']);
  });
});
