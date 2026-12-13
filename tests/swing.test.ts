// BT-97: a bet's swing = profit if it wins + stake if it loses, signed by what happened.
import { describe, expect, it } from 'vitest';
import { swingOf, swingTotals } from '@/lib/swing';
import { bet } from './helpers';

describe('swingOf', () => {
  it('1,000 at 1.89: +1,890 won, −1,890 lost', () => {
    expect(swingOf(bet({ stake: 1000, odds: 1.89, result: 'won' }))).toBe(1890);
    expect(swingOf(bet({ stake: 1000, odds: 1.89, result: 'lost' }))).toBe(-1890);
  });

  it('void has none; pending has none yet', () => {
    expect(swingOf(bet({ result: 'void' }))).toBe('void');
    expect(swingOf(bet({ result: 'pending' }))).toBeNull();
  });

  it('a cash-out marked "would have won": what it got minus the full payout', () => {
    // 1,000 at 2.0 cashed out for 1,500: it would have paid 2,000, so 500 left behind
    expect(swingOf(bet({ stake: 1000, odds: 2, result: 'cash-out', cashout: 1500, wouldHave: 'won' }))).toBe(-500);
  });

  it('a cash-out marked "would have lost": what it got back', () => {
    expect(swingOf(bet({ stake: 1000, odds: 2, result: 'cash-out', cashout: 400, wouldHave: 'lost' }))).toBe(400);
  });

  it('a cash-out without the mark cannot be told', () => {
    expect(swingOf(bet({ result: 'cash-out', cashout: 50, wouldHave: null }))).toBe('unmarked');
  });

  it('a bonus bet swings by its profit only (a loss costs no real stake)', () => {
    expect(swingOf(bet({ money: 'bonus', stake: 100, odds: 3, result: 'won' }))).toBe(200);
    expect(swingOf(bet({ money: 'bonus', stake: 100, odds: 3, result: 'lost' }))).toBe(-200);
  });
});

describe('swingTotals', () => {
  it('sums each kind of money on its own and counts unmarked cash-outs', () => {
    const t = swingTotals([
      bet({ stake: 1000, odds: 1.89, result: 'won' }),
      bet({ stake: 100, odds: 2, result: 'lost' }),
      bet({ result: 'void' }),
      bet({ result: 'pending' }),
      bet({ result: 'cash-out', cashout: 50, wouldHave: null }),
      bet({ result: 'cash-out', cashout: 50, wouldHave: null }),
      bet({ money: 'bonus', stake: 100, odds: 3, result: 'won' }),
      bet({ money: 'hypothetical', stake: 10, odds: 2, result: 'lost' }),
    ]);
    expect(t.totals).toEqual([
      { money: 'real', total: 1690 },
      { money: 'bonus', total: 200 },
      { money: 'hypothetical', total: -20 },
    ]);
    expect(t.unmarked).toBe(2);
  });
});
