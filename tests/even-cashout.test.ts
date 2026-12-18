// BT-121: a cash-out that gives back exactly the stake reads "Even cash-out", in the neutral colour; one cent off is a
// normal cash-out. It still counts as a cash-out everywhere (filters, the Cash-outs tab); nothing stored changes.
import { describe, expect, it } from 'vitest';
import { betResultLabel, cashoutLabel, isEvenCashout } from '@/lib/cashout';
import { rowCard } from '@/lib/cards';
import { filterBets, NO_FILTERS } from '@/lib/filters';
import { betTone } from '@/lib/tone';
import { bet } from './helpers';

const co = (cashout: number) => bet({ result: 'cash-out', stake: 1000, odds: 1.66, money: 'hypothetical', cashout });

describe('even cash-out', () => {
  it('stake back to the cent: "Even cash-out", with the amount and percentage, neutral', () => {
    expect(isEvenCashout(1000, 1000)).toBe(true);
    expect(cashoutLabel(1000, 1000, 1.66, 'hypothetical')).toBe('Even cash-out · H$ 1.000,00 (60.24%)');
    expect(betResultLabel(co(1000))).toBe('Even cash-out');
    expect(betTone(co(1000))).toBe('neutral');
  });
  it('one cent off either way: a normal cash-out', () => {
    for (const a of [1000.01, 999.99]) {
      expect(isEvenCashout(a, 1000)).toBe(false);
      expect(cashoutLabel(a, 1000, 1.66, 'hypothetical')).toMatch(/^Cash-out · /);
      expect(betResultLabel(co(a))).toBe('Cash-out');
    }
    expect(betTone(co(1000.01))).toBe('win');
    expect(betTone(co(999.99))).toBe('loss');
  });
  it('the card (the day panel and copied cards) says it on its pill', () => {
    expect(rowCard({ kind: 'bet', bet: co(1000) }).pill).toEqual({ label: 'Even cash-out', tone: 'neutral' });
    expect(rowCard({ kind: 'bet', bet: co(999.99) }).pill.label).toBe('Cash-out');
  });
  it('other results keep their own label', () => {
    expect(betResultLabel(bet({ result: 'won' }))).toBe('Won');
  });
  it('still counts as a cash-out in the filters', () => {
    const bets = [co(1000), co(800), bet({ result: 'won' })];
    expect(filterBets(bets, { ...NO_FILTERS, result: 'cash-out' })).toHaveLength(2);
  });
});
