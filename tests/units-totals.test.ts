// BT-190: a units total is the money total in units: the owner's 22 Dec 2026, where a day of +0,75u, +0,75u and -1u said +0,48u.
import { describe, expect, it } from 'vitest';
import { bet, leg } from './helpers';
import { calendarMonth } from '@/lib/calendar';
import { panelRows, netText } from '@/lib/dayPanel';
import { betsOfDay, dayMoney } from '@/lib/dayRail';
import { groupRows } from '@/lib/dutch';
import { headline } from '@/lib/headline';
import { withLadderWins } from '@/lib/ladderMoney';
import { formatMoney } from '@/lib/money';
import { summarizeUnits } from '@/lib/stats';
import { dayGroups, weekTotals } from '@/lib/table';
import type { Bet } from '@/lib/types';
import { asUnitBets, formatUnits } from '@/lib/units';

const DAY = '2026-12-22';
const h = (over: Partial<Bet>) => bet({ money: 'hypothetical', unitSize: 1000, placedDate: DAY, gameDate: DAY, ...over });
const dutch = (id: string, result: 'won' | 'lost') => [h({ dutchId: id, stake: 453.9, odds: 3.85, result }), h({ dutchId: id, stake: 546.1, odds: 3.2, result })];
/** The extra of a double win, on the first rung of a ladder still to play the day after. */
const rung = (id: string) =>
  h({ rolloverId: `L${id}`, ladder: { goalRungs: null, goalAmount: null, taken: false }, source: { kind: 'dutch-win', dutch: id }, stake: 1747.52, placedDate: '2026-12-23', gameDate: '2026-12-23', legs: [leg()] });
const all = withLadderWins([...dutch('A', 'won'), ...dutch('B', 'won'), ...dutch('C', 'lost'), rung('A'), rung('B')]);

describe('22 Dec: two double wins with the extra on a ladder, and a lost dutch', () => {
  it('the cards, in units and in money', () => {
    const rows = panelRows(all, DAY, all);
    expect(rows.map((r) => netText(r.row, r.net, true)).sort()).toEqual(['+0,75u', '+0,75u', '-1u']);
    expect(rows.reduce((s, r) => s + r.net, 0)).toBeCloseTo(495.04, 6);
  });
  it('the day, its week and its month on the Bets page and the Calendar', () => {
    const days = dayGroups(groupRows(all));
    const day = days.find((d) => d.date === DAY)!.nets[0]!;
    expect([formatUnits(day.units!, true), day.value]).toEqual(['+0,5u', 495.04]);
    expect([...weekTotals(days).values()].map((w) => formatUnits(w.nets[0]!.units!, true))).toEqual(['+0,5u']);
    const month = calendarMonth(all, '2026-12', DAY, true);
    const week = month.weeks.find((w) => w.from === '2026-12-21')!;
    expect([month.net, week.net, week.days[1]!.net].map((n) => formatUnits(n!, true))).toEqual(['+0,5u', '+0,5u', '+0,5u']);
    expect(calendarMonth(all, '2026-12', DAY).net).toBe(495.04);
  });
  it('the net header and Tonight', () => {
    const [g] = headline(all, 'hypothetical', true);
    expect([formatUnits(g!.summary.netProfit, true), g!.moneySummary!.netProfit]).toEqual(['+0,5u', 495.04]);
    const [m] = dayMoney(betsOfDay(all, DAY));
    expect([formatUnits(m!.units!.soFar, true), m!.soFar]).toEqual(['+0,5u', 495.04]);
    expect(formatMoney(m!.soFar, 'hypothetical', true).replace(/\s/g, ' ')).toBe('+H$ 495,04');
  });
});

describe('unit sizes that differ', () => {
  const thirds = [100, 300, 700].map((unitSize) => bet({ stake: unitSize * 0.334, odds: 2, result: 'won', unitSize }));
  it('each bet adds its unrounded units, and the total is rounded once', () => {
    expect(formatUnits(summarizeUnits(thirds)!.netProfit)).toBe('1u'); // 0,33u three times would be 0,99u
    expect(dayGroups(groupRows(thirds))[0]!.nets[0]!.units).toBeCloseTo(1.002, 6);
  });
  it('a dutch that broke even to the cent still counts as neither', () => {
    const even = [bet({ dutchId: 'E', stake: 33.33, odds: 2.0001, result: 'won', unitSize: 100 }), bet({ dutchId: 'E', stake: 33.33, odds: 3, result: 'lost', unitSize: 50 })];
    expect(summarizeUnits([...even, bet({ result: 'won', unitSize: 100 })])).toMatchObject({ wins: 1, losses: 0 });
  });
  it('a ladder goal stays on the same scale as its money', () => {
    const l = { goalRungs: null, goalAmount: 200, taken: false };
    const u = asUnitBets([bet({ rolloverId: 'L', ladder: l, unitSize: 100 }), bet({ unitSize: 50 })])!;
    expect(u.bets[0]!.ladder!.goalAmount! / u.per).toBe(2);
  });
});
