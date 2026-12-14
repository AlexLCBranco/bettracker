// BT-104: the overtime mark: which marks fit a result, a bet's mark from its legs, the Analytics line, and that
// settling or saving the T editor keeps every leg field (the fix found while building it: BT-94's leg part was lost).
import { describe, expect, it } from 'vitest';
import { overtimeChoices, overtimeOf, readOvertime } from '@/lib/overtime';
import { overtimeSummary } from '@/lib/overtimeSummary';
import { settleAt, settleQueue } from '@/lib/settle';
import { planActuals } from '@/lib/actuals';
import { validateBet } from '@/lib/validate';
import { betCards } from '@/lib/cards';
import { toCSV } from '@/lib/transfer';
import { bet, dutchBets, leg } from './helpers';

describe('which marks are offered', () => {
  it('pending: all three; a win: won it / decided; a loss: lost it / decided', () => {
    expect(overtimeChoices('pending')).toEqual(['won', 'lost', 'decided']);
    expect(overtimeChoices('won')).toEqual(['won', 'decided']);
    expect(overtimeChoices('half-won')).toEqual(['won', 'decided']);
    expect(overtimeChoices('lost')).toEqual(['lost', 'decided']);
    expect(overtimeChoices('void')).toEqual(['decided']);
  });
  it('a mark that does not fit the result is dropped', () => {
    expect(readOvertime('won', 'lost')).toBeNull();
    expect(readOvertime('won', 'won')).toBe('won');
    expect(readOvertime('nope', 'won')).toBeNull();
    const v = validateBet({ stake: 10, odds: 2, result: 'lost', placedDate: '2026-12-10', betText: 'x', overtime: 'won' });
    expect(v.ok && v.value.overtime).toBeNull();
    const w = validateBet({ stake: 10, odds: 2, result: 'won', placedDate: '2026-12-10', betText: 'x', overtime: 'won' });
    expect(w.ok && w.value.overtime).toBe('won');
  });
  it('a combination leg keeps its own mark', () => {
    const v = validateBet({ stake: 10, odds: 4, result: 'won', type: 'combination', placedDate: '2026-12-10', betText: 'a + b', legs: [{ selection: 'a', odds: 2, result: 'won', overtime: 'won' }, { selection: 'b', odds: 2, result: 'won' }] });
    expect(v.ok && v.value.legs.map((l) => l.overtime)).toEqual(['won', undefined]);
  });
});

describe("a bet's mark", () => {
  it('its own, else from its legs', () => {
    expect(overtimeOf(bet({ overtime: 'decided' }))).toBe('decided');
    expect(overtimeOf(bet({ type: 'combination', result: 'lost', legs: [leg({ overtime: 'lost' }), leg()] }))).toBe('lost');
    expect(overtimeOf(bet({ type: 'combination', result: 'won', legs: [leg({ overtime: 'won' }), leg({ overtime: 'decided' })] }))).toBe('won');
    expect(overtimeOf(bet())).toBeNull();
  });
});

describe('the Analytics line', () => {
  it('counts a dutch once and takes the OT bets out of the net', () => {
    const won = bet({ result: 'won', stake: 100, odds: 2, overtime: 'won' }); // +100
    const lost = bet({ result: 'lost', stake: 50, odds: 2, overtime: 'lost' }); // -50
    const plain = bet({ result: 'won', stake: 10, odds: 3 }); // +20
    const d = dutchBets('d1', [{ result: 'won', stake: 10, odds: 2, overtime: 'decided' }, { result: 'lost', stake: 10, odds: 2, overtime: 'decided' }]); // +10 -10
    const s = overtimeSummary([won, lost, plain, ...d]);
    expect(s).toEqual({ bets: 3, won: 1, lost: 1, decided: 1, net: 70, netWithoutOtWins: -30, netWithoutOtLosses: 120 });
  });
  it('nothing marked: zero bets', () => {
    expect(overtimeSummary([bet({ result: 'won' })]).bets).toBe(0);
  });
});

describe('settling and the T editor keep every leg field', () => {
  const combo = () => bet({ type: 'combination', placedDate: '2000-01-01', gameDate: '2000-01-01', legs: [leg({ part: '2h', overtime: 'won' }), leg({ part: 'more', timeLeft: '5 min', selection: 'B' })] });
  it('settle as won keeps part, time left and the overtime mark', () => {
    const b = combo();
    const r = settleAt(settleQueue([b], '2026-12-14'), { cursor: 0, undo: [] }, 'won')!;
    const legs = r.changes[0]!.legs!;
    expect(legs.map((l) => [l.result, l.part, l.timeLeft, l.overtime])).toEqual([
      ['won', '2h', '', 'won'],
      ['won', 'more', '5 min', undefined],
    ].map(([r, p, t, o]) => [r, p, t || undefined, o]));
  });
  it('saving an actual keeps them too', () => {
    const b = combo();
    const plan = planActuals([b], { legs: [{ betId: b.id, index: 0, actual: '24' }] });
    expect(plan[0]!.patch.legs!.map((l) => [l.actual, l.part, l.overtime])).toEqual([
      ['24', '2h', 'won'],
      ['', 'more', undefined],
    ]);
  });
});

describe('cards and export carry the mark', () => {
  it('a card and its leg lines', () => {
    const b = bet({ type: 'combination', result: 'won', overtime: 'won', legs: [leg({ overtime: 'decided' }), leg()] });
    const [c] = betCards([{ kind: 'bet', bet: b, key: `bet:${b.id}` } as never]);
    expect(c!.overtime).toBe('won');
    expect(c!.lines.map((l) => l.overtime)).toEqual(['decided', undefined]);
  });
  it('the CSV has an overtime column', () => {
    const csv = toCSV([bet({ result: 'won', overtime: 'won' })]);
    const [head, row] = csv.replace('﻿', '').split('\r\n');
    expect(row!.split(',')[head!.split(',').indexOf('overtime')]).toBe('won');
  });
});
