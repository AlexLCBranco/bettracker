// BT-119: the day panel's columns, width, card order and nets.
import { describe, expect, it } from 'vitest';
import { CARD_GAP, CARD_WIDTH } from '@/lib/cardLayout';
import { cardAmounts, netText, panelColumns, panelRows, panelWidth } from '@/lib/dayPanel';
import { bet } from './helpers';

const at = (n: number) => `2026-12-14T12:00:${String(n).padStart(2, '0')}.000Z`;
const day = { placedDate: '2026-12-14', gameDate: '2026-12-14' };

describe('the day panel layout', () => {
  it('3 columns where they fit beside a piece of the calendar, else 2; never more than the cards', () => {
    expect(panelColumns(1366, 13)).toBe(3);
    expect(panelColumns(1920, 13)).toBe(3);
    expect(panelColumns(1200, 13)).toBe(2);
    expect(panelColumns(1920, 2)).toBe(2);
    expect(panelColumns(1920, 1)).toBe(1);
    expect(panelColumns(1920, 0)).toBe(2);
    // as wide as the cards need, plus padding and the scrollbar's room
    expect(panelWidth(3)).toBeGreaterThanOrEqual(3 * CARD_WIDTH + 2 * CARD_GAP + 24 + 17);
    expect(panelWidth(3)).toBeLessThan(1366);
  });

  it('open bets first, then in the order placed; settled ones carry their net', () => {
    const won = bet({ ...day, betText: 'won', result: 'won', odds: 1.56, stake: 1000, createdAt: at(1) });
    const open1 = bet({ ...day, betText: 'open 1', createdAt: at(2) });
    const lost = bet({ ...day, betText: 'lost', result: 'lost', createdAt: at(3) });
    const d1 = bet({ ...day, dutchId: 'd', betText: 'split 1', createdAt: at(4) });
    const d2 = bet({ ...day, dutchId: 'd', betText: 'split 2', createdAt: at(5) });
    const all = [lost, d2, won, open1, d1];
    const rows = panelRows(all, '2026-12-14', all);
    expect(rows.map((r) => (r.row.kind === 'bet' ? r.row.bet.betText : 'dutch'))).toEqual(['open 1', 'dutch', 'won', 'lost']);
    expect(rows.map((r) => [r.settled, r.net])).toEqual([
      [false, 0],
      [false, 0],
      [true, 560],
      [true, -100],
    ]);
    expect(netText(rows[2]!.row, 560, false)).toBe('+R$ 560,00');
    expect(netText({ kind: 'bet', bet: bet({ money: 'hypothetical' }) }, -1000, false)).toBe('-H$ 1.000,00');
    expect(netText({ kind: 'bet', bet: bet({ unitSize: 100 }) }, 50, true)).toBe('+0,5u');
  });
});

describe('what a card made, lost or has banked', () => {
  const D = '2026-12-14';
  const on = (over: Partial<Parameters<typeof bet>[0]>) => bet({ gameDate: D, placedDate: D, unitSize: 100, stake: 100, ...over });
  const amounts = (bets: ReturnType<typeof bet>[], units = true, date = D) => Object.fromEntries(panelRows(bets, date, bets).map((r) => [r.row.kind, cardAmounts(r, bets, units)]));

  it('an open shot says what is banked, in units or money, with no net', () => {
    const s = [on({ rolloverId: 'r', result: 'won', banked: true, odds: 1.75 })];
    expect(amounts(s)).toEqual({ rollover: { banked: '1,75u banked' } });
    expect(amounts(s, false).rollover!.banked).toMatch(/^R\$\s175,00 banked$/);
  });

  it('a pending bet, a shot being played and a ladder between two rungs say nothing', () => {
    expect(amounts([on({ result: 'pending' })])).toEqual({ bet: {} });
    expect(amounts([on({ rolloverId: 'r', result: 'won', banked: true, odds: 1.5, createdAt: '2026-12-01T10:00:00Z' }), on({ rolloverId: 'r', result: 'pending', stake: 150, createdAt: '2026-12-02T10:00:00Z' })])).toEqual({ rollover: {} });
    expect(amounts([on({ rolloverId: 'l', result: 'won', ladder: { goalRungs: null, goalAmount: null, taken: false } })])).toEqual({ rollover: {} });
  });

  const dutch = [
    on({ dutchId: 'd', result: 'won', odds: 3.5, createdAt: '2026-12-01T10:00:00Z' }),
    on({ dutchId: 'd', result: 'won', odds: 3.4, rolloverId: 'r', banked: true, createdAt: '2026-12-01T10:01:00Z' }),
  ];
  it('a dutch with a split banked: what the other split made, and what is banked', () => {
    expect(amounts(dutch)).toEqual({ dutch: { net: { value: 250, text: '+2,5u' }, banked: '3,4u banked' }, rollover: { banked: '3,4u banked' } });
  });
  it('once that shot closes, the dutch has all of it and the shot says so', () => {
    const closed = [...dutch, on({ rolloverId: 'r', result: 'lost', stake: 340, createdAt: '2026-12-02T10:00:00Z' })];
    expect(amounts(closed)).toEqual({ dutch: { net: { value: 150, text: '+1,5u' } }, rollover: { net: { value: 0, text: 'in its dutch' } } });
  });
});
