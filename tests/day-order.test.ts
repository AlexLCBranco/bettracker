// BT-203: the order of a day's bets in the table.
import { describe, expect, it } from 'vitest';
import { teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { DAY_ORDERS, gameState, orderDays, orderRows, readOrder, type DayOrder } from '@/lib/dayOrder';
import { rowKey } from '@/lib/dutch';
import { situationOf } from '@/lib/situation';
import type { Bet, Leg } from '@/lib/types';
import { rowKeys, tabDays } from '@/lib/view';

const DAY = '2026-11-20';
const BEFORE = '2026-11-18';
let n = 0;
const bet = (id: string, over: Partial<Bet> & { game?: string } = {}): Bet => {
  const { game = '', ...rest } = over;
  return {
    id, noBrainer: false, book: '', placedDate: DAY, gameDate: DAY, type: 'solo', situation: 'pregame', stake: 10, odds: 2, result: 'pending', cashout: null,
    preAnalysis: '', liveAnalysis: '', postAnalysis: '', betText: '', legs: [{ id: `l-${id}`, selection: id, game, sport: 'NBA', market: '', odds: 2, result: 'pending' } as unknown as Leg],
    money: 'real', label: '', dutchId: null, rolloverId: null, banked: false, wouldHave: null, unitSize: null, ladder: null, createdAt: `${rest.placedDate ?? DAY}T12:00:${String(++n).padStart(2, '0')}Z`, updatedAt: '', ...rest,
  } as Bet;
};
const schedule: NbaSchedule = {
  teams: [],
  games: [
    ['1', DAY, 'CLE', 'PHI', '2026-11-20T23:00:00Z'],
    ['2', DAY, 'DEN', 'OKC', '2026-11-21T01:30:00Z'],
  ],
};
const ctx = { schedule, teams: teamIndex() };
const LATE = 'Nuggets @ Thunder';
const EARLY = 'Cavaliers @ 76ers';

// made first to last; the app has the newest first
const made = [
  bet('ro1', { placedDate: BEFORE, gameDate: BEFORE, rolloverId: 'r', banked: true, result: 'won', noBrainer: true, odds: 1.3 }),
  bet('late1', { game: LATE }),
  bet('won', { game: EARLY, result: 'won' }),
  bet('nb', { game: LATE, noBrainer: true, result: 'lost' }),
  bet('ro2', { game: EARLY, rolloverId: 'r', odds: 1.3 }),
  bet('none', { result: 'void' }),
  bet('early2', { game: '76ers vs Cavs' }),
];
const day = (bets: Bet[]) => tabDays([...bets].reverse(), 'all', DAY).find((d) => d.date === DAY)!;
const keys = (order: DayOrder, bets = made) => orderRows(day(bets).rows, order, DAY, ctx).map((r) => rowKey(r).replace(/^bet:/, ''));
const RO = 'rollover:r';

describe('the order of a day', () => {
  it('as added is today’s order; newest and oldest go by when a bet was made', () => {
    expect(keys('added')).toEqual(['early2', 'none', RO, 'nb', 'won', 'late1']);
    expect(keys('newest')).toEqual(['early2', 'none', RO, 'nb', 'won', 'late1']);
    expect(keys('oldest')).toEqual(['late1', 'won', 'nb', RO, 'none', 'early2']);
  });

  it('by game: a game’s bets together however it was typed, games by start, no game last', () => {
    expect(keys('game')).toEqual(['early2', RO, 'won', 'nb', 'late1', 'none']);
    // two games at the same time are not mixed
    const same = { ...ctx, schedule: { teams: [], games: schedule.games.map((g) => [g[0], g[1], g[2], g[3], '2026-11-20T23:00:00Z']) as NbaSchedule['games'] } };
    const mixed = [bet('a', { game: LATE }), bet('b', { game: EARLY }), bet('c', { game: LATE }), bet('d', { game: EARLY })];
    expect(orderRows(day(mixed).rows, 'game', DAY, same).map(rowKey)).toEqual(['bet:d', 'bet:b', 'bet:c', 'bet:a']);
    expect(orderRows(day(mixed).rows, 'start', DAY, same).map(rowKey)).toEqual(['bet:d', 'bet:c', 'bet:b', 'bet:a']);
  });

  it('BT-253: a heading per game with its start and its bets, then more than one game, then no game', () => {
    const legs = [EARLY, LATE].map((game, i) => ({ id: `c${i}`, selection: 'x', game, sport: 'NBA', market: '', odds: 2, result: 'pending' }) as unknown as Leg);
    const bets = [
      bet('none'),
      bet('combo', { type: 'combination', legs }),
      bet('late', { game: LATE }),
      bet('early', { game: EARLY }),
      bet('early2', { game: '76ers vs Cavs' }),
      bet('across1', { placedDate: BEFORE, gameDate: BEFORE, game: LATE, rolloverId: 'x', banked: true, result: 'won' }),
      bet('across2', { game: EARLY, rolloverId: 'x' }),
      bet('unknown', { game: 'Arsenal x Chelsea' }),
    ];
    const over = { ...ctx, schedule: { ...schedule, games: schedule.games.map((g) => (g[0] === '1' ? [...g, '', '112-118'] : g)) as NbaSchedule['games'] } };
    const [d] = orderDays([day(bets)], 'game', over);
    const heads = [...d!.heads!].map(([r, h]) => [h.name, h.start, h.final, h.count, rowKey(r)]);
    expect(heads).toEqual([
      ['76ers @ Cavs', '2026-11-20T23:00:00Z', true, 2, 'bet:early2'],
      [LATE, '2026-11-21T01:30:00Z', false, 1, 'bet:late'],
      ['Arsenal @ Chelsea', '', false, 1, 'bet:unknown'],
      ['More than one game', '', false, 2, 'rollover:x'],
      ['No game', '', false, 1, 'bet:none'],
    ]);
    expect(d!.rows.map(rowKey)).toEqual(['bet:early2', 'bet:early', 'bet:late', 'bet:unknown', 'rollover:x', 'bet:combo', 'bet:none']);
    // one bet has its heading too; no other order has any
    expect(orderDays([day([bet('a', { game: LATE })])], 'game', ctx)[0]!.heads!.size).toBe(1);
    for (const o of DAY_ORDERS) if (o !== 'game') expect(orderDays([day(bets)], o, ctx)[0]!.heads, o).toBeUndefined();
  });

  it('BT-253: live only while it surely is; then "started" until there is a final score', () => {
    const start = '2026-11-20T23:00:00Z';
    const at = (h: number) => Date.parse(start) + h * 3_600_000;
    expect([-1, 0, 1.9, 2, 30].map((h) => gameState({ start, final: false }, at(h)))).toEqual(['', 'live', 'live', 'started', 'started']);
    expect(gameState({ start, final: true }, at(1))).toBe('final');
    expect(gameState({ start: '', final: false }, at(1))).toBe('');
  });

  it('by start time: a start not known goes last', () => {
    expect(keys('start')).toEqual(['early2', RO, 'won', 'nb', 'late1', 'none']);
  });

  it('wins, losses, pending: those first, the rest in the order they had', () => {
    expect(keys('wins')).toEqual(['won', 'early2', 'none', RO, 'nb', 'late1']);
    expect(keys('losses')).toEqual(['nb', 'early2', 'none', RO, 'won', 'late1']);
    expect(keys('pending')).toEqual(['early2', RO, 'late1', 'none', 'nb', 'won']);
  });

  it('no brainers: not a rollover whose marked bet was on another day', () => {
    expect(keys('nb')).toEqual(['nb', 'early2', 'none', RO, 'won', 'late1']);
    const today = made.map((b) => (b.id === 'ro2' ? { ...b, noBrainer: true } : b));
    expect(keys('nb', today).slice(0, 2)).toEqual([RO, 'nb']);
  });

  it('BT-313: pregame or live first: a dutch with one live split is live, a ladder goes by its first bet', () => {
    const ladder = { rolloverId: 'l', ladder: { goal: null, goalRungs: null } as unknown as Bet['ladder'] };
    const bets = [
      bet('l1', { ...ladder, placedDate: BEFORE, gameDate: BEFORE, result: 'won' }),
      bet('pre'),
      bet('d1', { dutchId: 'd' }),
      bet('d2', { dutchId: 'd', situation: 'live' }),
      bet('live', { situation: 'live' }),
      bet('l2', { ...ladder, situation: 'live' }),
      bet('pre2'),
    ];
    expect(keys('added', bets)).toEqual(['pre2', 'rollover:l', 'live', 'dutch:d', 'pre']);
    expect(keys('pregame', bets)).toEqual(['pre2', 'rollover:l', 'pre', 'live', 'dutch:d']);
    expect(keys('live', bets)).toEqual(['live', 'dutch:d', 'pre2', 'rollover:l', 'pre']);
    // a shot whose dutch is on another day goes by that dutch
    const away = [bet('a1', { dutchId: 'a', rolloverId: 's', placedDate: BEFORE, gameDate: BEFORE, result: 'won', banked: true }), bet('a2', { dutchId: 'a', placedDate: BEFORE, gameDate: BEFORE, situation: 'live' })];
    const shot = [...away, bet('x', { rolloverId: 's' }), bet('y')];
    const ordered = orderRows([{ kind: 'rollover', rolloverId: 's', bets: [shot[2]!] }, { kind: 'bet', bet: shot[3]! }], 'pregame', DAY, { ...ctx, situation: situationOf(shot) });
    expect(ordered.map(rowKey)).toEqual(['bet:y', 'rollover:s']);
  });

  it('a dutch and the shot it started move together, as the one bet they are', () => {
    const block = [
      bet('d1', { dutchId: 'd', result: 'won', odds: 3, rolloverId: 's', banked: true }),
      bet('d2', { dutchId: 'd', result: 'lost' }),
      bet('s2', { rolloverId: 's', result: 'won', stake: 30 }),
      bet('last', { result: 'lost' }),
    ];
    expect(keys('added', block)).toEqual(['last', 'dutch:d', 'rollover:s']);
    expect(keys('wins', block)).toEqual(['dutch:d', 'rollover:s', 'last']);
    expect(keys('oldest', block)).toEqual(['dutch:d', 'rollover:s', 'last']);
  });

  it('every order keeps every row, the counts and the order things were added in', () => {
    const days = tabDays([...made].reverse(), 'all', DAY);
    for (const o of DAY_ORDERS) {
      const out = orderDays(days, o, ctx);
      expect([...rowKeys(out)].sort(), o).toEqual([...rowKeys(days)].sort());
      expect(out.map((d) => [d.count, d.record, d.nets, d.asAdded ?? d.rows]), o).toEqual(days.map((d) => [d.count, d.record, d.nets, d.rows]));
    }
  });

  it('the Today tab’s list, which has no band, stays as it is; an unknown choice is today’s order', () => {
    const today = tabDays([...made].reverse(), 'today', DAY);
    expect(rowKeys(orderDays(today, 'oldest', ctx))).toEqual(rowKeys(today));
    expect(readOrder('x')).toBe('added');
    expect(readOrder(null)).toBe('added');
  });
});
