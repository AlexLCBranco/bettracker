// BT-119: the day panel's columns, width, card order and nets.
import { describe, expect, it } from 'vitest';
import { CARD_GAP, CARD_WIDTH } from '@/lib/cardLayout';
import { netText, panelColumns, panelRows, panelWidth } from '@/lib/dayPanel';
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
