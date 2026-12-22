// BT-121, BT-125, BT-161: a cash-out of exactly the stake reads "Even cash-out", one within 20% of it (both ends included) "Even-ish cash-out";
// outside that range it is a normal cash-out. Money is never rounded: the amount and percentage show as they are, and
// the colour follows the real profit. It still counts as a cash-out everywhere (filters, the Cash-outs tab).
import { describe, expect, it } from 'vitest';
import { betResultLabel, cashoutLabel, cashoutWord, EVEN_ISH_SHARE, isEvenCashout } from '@/lib/cashout';
import { rowCard } from '@/lib/cards';
import { filterBets, NO_FILTERS } from '@/lib/filters';
import { betTone } from '@/lib/tone';
import { bet } from './helpers';

const co = (cashout: number) => bet({ result: 'cash-out', stake: 1000, odds: 1.66, money: 'hypothetical', cashout });

describe('even-ish cash-out', () => {
  it('the range is one named number: 20%', () => {
    expect(EVEN_ISH_SHARE).toBe(0.2);
  });
  it('80%, 100% and 120% of the stake are even-ish; 79.99% and 120.01% are not', () => {
    for (const a of [800, 1000, 1200]) expect(isEvenCashout(a, 1000)).toBe(true);
    for (const a of [799.9, 1200.1]) expect(isEvenCashout(a, 1000)).toBe(false);
    // cents at the edges, and a stake whose 80% is not a whole cent
    expect(isEvenCashout(799.99, 1000)).toBe(false);
    expect(isEvenCashout(1200.01, 1000)).toBe(false);
    expect(isEvenCashout(80, 100)).toBe(true);
    expect(isEvenCashout(26.67, 33.33)).toBe(true);
    expect(isEvenCashout(26.66, 33.33)).toBe(false);
  });
  it('BT-161: the exact stake is "Even", a cent off is "Even-ish", past 20% is neither', () => {
    expect(cashoutWord(1000, 1000)).toBe('Even cash-out');
    for (const a of [1000.01, 999.99, 800, 1200]) expect(cashoutWord(a, 1000)).toBe('Even-ish cash-out');
    for (const a of [799.99, 1200.01]) expect(cashoutWord(a, 1000)).toBe('Cash-out');
    // to the cent, whatever the float says
    expect(cashoutWord(0.1 + 0.2, 0.3)).toBe('Even cash-out');
  });
  it('stake back: "Even cash-out", with the amount and percentage, neutral', () => {
    expect(cashoutLabel(1000, 1000, 1.66, 'hypothetical')).toBe('Even cash-out · H$ 1.000,00 (60.24%)');
    expect(betResultLabel(co(1000))).toBe('Even cash-out');
    expect(betTone(co(1000))).toBe('neutral');
  });
  it('inside the range the real money still shows, and the colour follows it', () => {
    expect(cashoutLabel(850, 1000, 1.66, 'hypothetical')).toBe('Even-ish cash-out · H$ 850,00 (51.2%)');
    expect(betResultLabel(co(850))).toBe('Even-ish cash-out');
    expect(betTone(co(850))).toBe('loss');
    expect(betTone(co(1150))).toBe('win');
  });
  it('outside the range: a normal cash-out', () => {
    for (const a of [799.99, 1200.01, 500]) {
      expect(cashoutLabel(a, 1000, 1.66, 'hypothetical')).toMatch(/^Cash-out · /);
      expect(betResultLabel(co(a))).toBe('Cash-out');
    }
  });
  it('the card (the day panel, copied cards, the whiteboard) says it on its pill', () => {
    expect(rowCard({ kind: 'bet', bet: co(1000) }).pill).toEqual({ label: 'Even cash-out', tone: 'neutral' });
    expect(rowCard({ kind: 'bet', bet: co(850) }).pill.label).toBe('Even-ish cash-out');
    expect(rowCard({ kind: 'bet', bet: co(799.99) }).pill.label).toBe('Cash-out');
  });
  it('other results keep their own label', () => {
    expect(betResultLabel(bet({ result: 'won' }))).toBe('Won');
  });
  it('still counts as a cash-out in the filters', () => {
    const bets = [co(1000), co(800), bet({ result: 'won' })];
    expect(filterBets(bets, { ...NO_FILTERS, result: 'cash-out' })).toHaveLength(2);
  });
});
