import { describe, expect, it } from 'vitest';
import { headline, moneyGroups, otherParts, otherText, sparkPath, vsText } from '@/lib/headline';
import { filterBets, NO_FILTERS } from '@/lib/filters';
import { openParts, tabBets, tabDays } from '@/lib/view';
import { byMoney } from '@/lib/scope';
import { bet } from './helpers';

const real = () => byMoney(bets, 'real');
const today = '2026-11-25';
const bets = [
  bet({ result: 'won', stake: 100, odds: 2, gameDate: '2026-11-20' }),
  bet({ result: 'lost', stake: 50, gameDate: '2026-11-21' }),
  bet({ result: 'pending', stake: 30, gameDate: '2026-11-24' }), // to settle
  bet({ result: 'pending', stake: 20, gameDate: '2026-12-01' }), // upcoming
  bet({ result: 'won', stake: 10, odds: 3, money: 'hypothetical' }),
];

describe('BT-55 headline', () => {
  it('counts the filtered bets, the same whichever tab the table shows', () => {
    const filtered = filterBets(real(), { ...NO_FILTERS });
    const [g] = headline(filtered, 'real', false);
    expect(g!.summary.netProfit).toBe(50);
    expect(g!.summary.pendingCount).toBe(2);
    expect(g!.summary.pendingAmount).toBe(50);
    // a tab's bets would give different figures: the headline never takes them
    const settleTab = headline(tabBets(openParts(filtered, today).ready), 'real', false)[0]!;
    expect(settleTab.summary.netProfit).not.toBe(g!.summary.netProfit);
  });

  it('follows the filters', () => {
    const [g] = headline(filterBets(real(), { ...NO_FILTERS, result: 'lost' }), 'real', false);
    expect(g!.summary.netProfit).toBe(-50);
  });

  it('scope All: real and hypothetical side by side, never summed', () => {
    const groups = headline(bets, 'both', false);
    expect(groups.map((g) => [g.money, g.summary.netProfit])).toEqual([
      ['real', 50],
      ['hypothetical', 20],
    ]);
  });

  it('scope All without hypothetical bets: the real group alone; bonus bets count with real', () => {
    const groups = moneyGroups([bet({ money: 'bonus' }), bet()], 'both');
    expect(groups.map((g) => [g.money, g.bets.length])).toEqual([['real', 2]]);
  });

  it('units view: units when every bet has a unit size, money otherwise', () => {
    const withUnits = [bet({ result: 'won', stake: 100, odds: 2, unitSize: 50 })];
    expect(headline(withUnits, 'real', true)[0]).toMatchObject({ units: true, summary: { netProfit: 2 } });
    expect(headline([...withUnits, bet({ result: 'lost' })], 'real', true)[0]).toMatchObject({ units: false });
  });

  it('the sparkline follows cumulative profit', () => {
    expect(headline(real(), 'real', false)[0]!.curve).toEqual([100, 50]);
    expect(sparkPath([], 10, 10)).toBe('');
    expect(sparkPath([10, -10], 20, 20)).toBe('M0.0,10.0 L10.0,0.0 L20.0,20.0');
  });
});

describe('BT-63 vs previous', () => {
  const s = (over: Partial<ReturnType<typeof headline>[number]['summary']>) => ({ ...headline([], 'real', false)[0]!.summary, ...over });
  it('money, points and counts against the previous period', () => {
    const g = { money: 'real' as const, units: false, summary: s({ netProfit: 120, roi: 0.25, winRate: 0.6, betCount: 7 }), previous: s({ netProfit: 100, roi: 0.3, winRate: 0.6, betCount: 4 }) };
    expect(vsText(g, 'net')).toMatchObject({ text: '▲ +R$ 20,00 vs previous', title: 'Previous period: R$ 100,00' });
    expect(vsText(g, 'roi')).toMatchObject({ text: '▼ -5.0 pp vs previous', title: 'Previous period: 30.0%' });
    expect(vsText(g, 'winRate')?.text).toBe('= 0.0 pp vs previous');
    expect(vsText(g, 'bets')?.text).toBe('▲ +3 vs previous');
  });
  it('nothing to compare: none', () => {
    expect(vsText({ money: 'real', units: false, summary: s({}), previous: null }, 'net')).toBeNull();
    expect(vsText({ money: 'real', units: false, summary: s({ roi: null }), previous: s({ roi: 0.1 }) }, 'roi')).toBeNull();
  });
});

describe('headline: hypothetical in units with money beside (2026-11-28)', () => {
  it('counts H$ in units whatever the view, keeping the money figures; real stays money', async () => {
    const { headline } = await import('@/lib/headline');
    const { bet } = await import('./helpers');
    const bets = [bet({ money: 'hypothetical', unitSize: 100, stake: 150, odds: 2, result: 'won' }), bet({ money: 'real', unitSize: 100, stake: 80, odds: 2, result: 'won' })];
    const [real, hypo] = headline(bets, 'both', false);
    expect(real).toMatchObject({ money: 'real', units: false, moneySummary: null });
    expect(hypo).toMatchObject({ money: 'hypothetical', units: true });
    expect(hypo!.summary.netProfit).toBe(1.5);
    expect(hypo!.moneySummary!.netProfit).toBe(150);
  });
  it('an H$ bet with no unit size keeps the group in money only', async () => {
    const { headline } = await import('@/lib/headline');
    const { bet } = await import('./helpers');
    const [hypo] = headline([bet({ money: 'hypothetical', unitSize: null, stake: 100, result: 'won' })], 'hypothetical', false);
    expect(hypo).toMatchObject({ units: false, moneySummary: null });
  });
});

describe('the bets that are neither a win, a loss nor pending, by name', () => {
  it('counts them per result, a break-even dutch once', () => {
    const { summary: s } = headline(
      [
        bet({ result: 'won' }),
        bet({ result: 'lost' }),
        bet({ result: 'pending' }),
        bet({ result: 'void' }),
        bet({ result: 'void' }),
        bet({ result: 'cash-out', cashout: 80 }),
        bet({ result: 'half-won' }),
        bet({ result: 'half-lost' }),
        bet({ result: 'won', stake: 50, odds: 2, dutchId: 'even' }),
        bet({ result: 'lost', stake: 50, odds: 2, dutchId: 'even' }),
      ],
      'real',
      false,
    )[0]!;
    expect(s.other).toEqual({ void: 2, 'cash-out': 1, 'half-won': 1, 'half-lost': 1, even: 1 });
    // they are exactly the bets the record leaves out
    expect(Object.values(s.other).reduce((a, b) => a + b, 0)).toBe(s.betCount - s.wins - s.losses - s.pendingCount);
    expect(otherText(s.other)).toBe('2 void · 1 cash-out · 1 half-won · 1 half-lost · 1 break-even');
  });

  it('a name picked from the record leaves exactly the bets it counted', () => {
    const solo = bet({ result: 'void' });
    // a dutch with a void split is a win or a loss, never "1 void"
    const dutch = [bet({ result: 'void', dutchId: 'd' }), bet({ result: 'won', stake: 50, odds: 3, dutchId: 'd' })];
    const even = [bet({ result: 'won', stake: 50, odds: 2, dutchId: 'even' }), bet({ result: 'lost', stake: 50, odds: 2, dutchId: 'even' })];
    const all = [bet({ result: 'won' }), solo, ...dutch, ...even, bet({ result: 'cash-out', cashout: 80 })];
    expect(headline(all, 'real', false)[0]!.summary.other).toEqual({ void: 1, even: 1, 'cash-out': 1 });
    expect(filterBets(all, { ...NO_FILTERS, other: 'void' })).toEqual([solo]);
    expect(filterBets(all, { ...NO_FILTERS, other: 'even' })).toEqual(even);
    expect(filterBets(all, { ...NO_FILTERS, other: 'half-won' })).toEqual([]);
    // the wins and the losses too: a dutch that made money is a win, whole
    expect(filterBets(all, { ...NO_FILTERS, other: 'won' })).toEqual([all[0], ...dutch]);
    expect(filterBets(all, { ...NO_FILTERS, other: 'lost' })).toEqual([]);
    // the record of what is left is that name alone
    const left = headline(filterBets(all, { ...NO_FILTERS, other: 'even' }), 'real', false)[0]!.summary;
    expect([left.betCount, left.wins, left.losses, left.other]).toEqual([1, 0, 0, { even: 1 }]);
    expect(otherParts(left.other)).toEqual([{ key: 'even', text: '1 break-even' }]);
  });

  it('has nothing to say when every bet is a win, a loss or pending', () => {
    const { summary: s } = headline([bet({ result: 'won' }), bet({ result: 'pending' })], 'real', false)[0]!;
    expect(s.other).toEqual({});
    expect(otherText(s.other)).toBe('');
  });
});
