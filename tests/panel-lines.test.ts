// BT-314: the Calendar's day panel as rows: what they say, and in which order.
import { describe, expect, it } from 'vitest';
import { teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { rowsWidth, panelLines, panelRows, readLook } from '@/lib/dayPanel';
import { readOrder, type DayOrder } from '@/lib/dayOrder';
import type { Bet } from '@/lib/types';
import { bet, dutchBets, leg } from './helpers';

const DAY = '2026-11-20';
const LATE = 'Nuggets @ Thunder';
const EARLY = 'Cavaliers @ 76ers';
const schedule: NbaSchedule = {
  teams: [],
  games: [
    ['1', DAY, 'CLE', 'PHI', '2026-11-20T23:00:00Z'],
    ['2', DAY, 'DEN', 'OKC', '2026-11-21T01:30:00Z'],
  ],
};
let n = 0;
const at = () => `2026-11-20T12:00:${String(++n).padStart(2, '0')}.000Z`;
const on = (game: string, over: Partial<Bet>) => bet({ legs: [leg({ game, odds: over.odds ?? 2, result: over.result ?? 'pending' })], createdAt: at(), ...over });

const twins = ([1, 2] as const).map((n) => on(LATE, { betText: 'twin', pair: { id: 'p', n }, result: 'won', noBrainer: true }));
const dutch = dutchBets('d', [
  { betText: 'split a', result: 'won', odds: 3, createdAt: at(), legs: [leg({ game: EARLY, selection: 'split a', odds: 3, result: 'won' })] },
  { betText: 'split b', result: 'lost', createdAt: at(), legs: [leg({ game: EARLY, selection: 'split b', result: 'lost' })] },
]);
const ladder = [
  on(LATE, { betText: 'rung 1', rolloverId: 'l', ladder: { goal: null, goalRungs: null } as unknown as Bet['ladder'], result: 'won' }),
  on(LATE, { betText: 'rung 2', rolloverId: 'l', ladder: { goal: null, goalRungs: null } as unknown as Bet['ladder'], stake: 200 }),
];
const banked = on(EARLY, { betText: 'shot', rolloverId: 's', banked: true, result: 'won', odds: 1.5 });
const plain = on('', { betText: 'plain', result: 'lost' });
const all = [...twins, ...dutch, ...ladder, banked, plain].reverse();
const lines = (order: DayOrder) => panelLines(panelRows(all, DAY, all), DAY, all, order, { schedule, teams: teamIndex() });
const said = (order: DayOrder) => lines(order).map((l) => l.card.title);
const nb = (s?: string) => s?.replace(/\s/g, ' ');

describe('the day panel as rows', () => {
  it('a twin is one row with ×2, a dutch and a ladder one row each with what is in them, a banked shot says what waits', () => {
    const of = (key: string) => lines('start').find((l) => l.card.key === key)!;
    const twin = lines('start').find((l) => l.card.title === 'twin')!;
    expect([twin.card.times, twin.card.pill.label, twin.card.stake.replace(/\s/g, ' '), nb(twin.amounts.net?.text)]).toEqual([2, 'Won', 'R$ 100,00', '+R$ 100,00 ×2']);
    const d = of('dutch:d');
    expect([d.card.pill.label, d.card.count, d.card.lines.map((l) => `${l.text} ${l.pill.label}`).sort(), nb(d.amounts.net?.text)]).toEqual(['Won', '×2', ['split a Won', 'split b Lost'], '+R$ 100,00']);
    const l = of('rollover:l');
    expect([nb(l.card.pill.label), l.card.lines.map((x) => x.pill.label), l.amounts]).toEqual(['Alive R$ 200,00', ['Lives', 'Pending'], {}]);
    const s = lines('start').find((x) => x.card.title === 'shot')!;
    expect(nb(s.amounts.banked)).toBe('R$ 150,00 banked');
    // every bet of the day is there once
    expect(lines('start')).toHaveLength(5);
  });

  it('opens by start time, earliest game first; by game has a line over each game', () => {
    expect(said('start')).toEqual(['shot', 'split a / split b', 'Ladder ×2', 'twin', 'plain']);
    expect(lines('start').some((l) => l.head)).toBe(false);
    expect(lines('game').flatMap((l) => (l.head ? [[l.head.name, l.head.start]] : []))).toEqual([
      ['Cavaliers @ 76ers', '2026-11-20T23:00:00Z'],
      ['Nuggets @ Thunder', '2026-11-21T01:30:00Z'],
      ['No game', ''],
    ]);
    expect(said('losses')[0]).toBe('plain');
  });

  it('what is not kept, or not known, is rows by start time; the width leaves the calendar in view', () => {
    expect([readLook(null), readLook('x'), readLook('cards')]).toEqual(['rows', 'rows', 'cards']);
    expect([readOrder(null, 'start'), readOrder('wins', 'start')]).toEqual(['start', 'wins']);
    expect([1920, 1366, 1100, 700].map(rowsWidth)).toEqual([1040, 966, 880, 700]);
  });
});
