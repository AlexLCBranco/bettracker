// BT-203: the order of a day's bets in the table. Drawing only: what moves is a whole block (a dutch with the shots it
// started, the parts of a split shot, the two of a bet logged twice), and no count, total or picture of cards reads the order.

import { betGames } from './dayRail';
import { countRows, rowBets, type BetRow } from './dutch';
import { gameMatchKey } from './gamesInvolved';
import type { NbaSchedule } from './boxScore';
import { blockAt, tiedRows, type DayGroup } from './table';
import type { Bet } from './types';

export const DAY_ORDERS = ['added', 'newest', 'oldest', 'game', 'start', 'wins', 'losses', 'pending', 'nb'] as const;
export type DayOrder = (typeof DAY_ORDERS)[number];
export const ORDER_LABEL: Record<DayOrder, string> = {
  added: 'As added',
  newest: 'Newest first',
  oldest: 'Oldest first',
  game: 'By game',
  start: 'By start time',
  wins: 'Wins first',
  losses: 'Losses first',
  pending: 'Pending first',
  nb: 'No brainers first',
};
export const readOrder = (v: unknown): DayOrder => (DAY_ORDERS.includes(v as DayOrder) ? (v as DayOrder) : 'added');

export interface OrderContext {
  schedule: NbaSchedule;
  teams: Map<string, string>;
}

const partOf = (r: BetRow) => rowBets(r).find((b) => b.splitFrom)?.splitFrom?.id;

/** A day's rows cut into the blocks that stay together, in the order given. */
function blocks(rows: BetRow[]): BetRow[][] {
  const out: BetRow[][] = [];
  rows.forEach((r, i) => {
    const part = partOf(r);
    if (i > 0 && (blockAt(rows, i) || (part && part === partOf(rows[i - 1]!)))) out.at(-1)!.push(r);
    else out.push([r]);
  });
  // BT-252: the two of a bet logged twice are next to each other already, and stay so
  return out.reduce<BetRow[][]>((all, b) => (all.length && tiedRows(all.at(-1)!, b) ? [...all.slice(0, -1), [...all.at(-1)!, ...b]] : [...all, b]), []);
}

/** Sorted by a text, '' last; equal ones keep their order. */
const byText = <T>(xs: T[], of: (x: T) => string): T[] => {
  const keyed = xs.map((x) => ({ x, k: of(x) }));
  return keyed.sort((a, b) => (a.k === b.k ? 0 : !a.k ? 1 : !b.k ? -1 : a.k < b.k ? -1 : 1)).map((y) => y.x);
};

/** A day's rows in the order picked. Within any choice, the rest keep the order they came in. */
export function orderRows(rows: BetRow[], order: DayOrder, date: string, ctx: OrderContext): BetRow[] {
  if (order === 'added' || rows.length < 2) return rows;
  const all = blocks(rows).map((b) => ({ rows: b, bets: [...new Map(b.flatMap(rowBets).map((x) => [x.id, x])).values()] }));
  type Block = (typeof all)[number];
  const first = (yes: (b: Block) => boolean) => [...all.filter(yes), ...all.filter((b) => !yes(b))];
  const played = (b: Bet) => (b.gameDate || b.placedDate) === date;
  const sorted = (): Block[] => {
    switch (order) {
      case 'newest':
      case 'oldest': {
        // when its newest bet was made, as the database orders them
        const made = (b: Block) => b.bets.map((x) => `${x.placedDate} ${x.createdAt}`).sort().at(-1)!;
        const old = byText(all, made);
        return order === 'oldest' ? old : byText([...all].reverse(), made).reverse();
      }
      case 'start':
      case 'game': {
        // the games of this day only (all of them when it has none here); a bet on several stands at its first one
        const at = new Map(
          all.map((b) => {
            const mine = b.bets.filter(played);
            const games = byText(betGames(mine.length ? mine : b.bets, ctx.schedule, ctx.teams), (g) => g.start);
            return [b, games[0] ? { start: games[0].start, key: games[0].id ?? gameMatchKey(games[0].name) } : { start: '', key: '' }] as const;
          }),
        );
        const timed = byText(all, (b) => at.get(b)!.start);
        if (order === 'start') return timed;
        const games = new Map<string, Block[]>();
        for (const b of timed) games.set(at.get(b)!.key, [...(games.get(at.get(b)!.key) ?? []), b]);
        // bets with no game go last
        const none = games.get('') ?? [];
        games.delete('');
        return [...[...games.values()].flat(), ...none];
      }
      case 'wins':
        return first((b) => countRows(b.bets).wins > 0);
      case 'losses':
        return first((b) => countRows(b.bets).losses > 0);
      case 'pending':
        return first((b) => countRows(b.bets).pending > 0);
      case 'nb':
        // only a pick played this day: a rollover's no brainer of another day does not count here
        return first((b) => b.bets.some((x) => played(x) && (x.noBrainer || x.legs.some((l) => l.noBrainer))));
    }
  };
  return sorted().flatMap((b) => b.rows);
}

/** Every day in the order picked; a day drawn without its band (the Today tab's list) has no menu, so it stays as it is. */
export const orderDays = (days: DayGroup[], order: DayOrder, ctx: OrderContext): DayGroup[] =>
  order === 'added' ? days : days.map((d) => (d.flat ? d : { ...d, rows: orderRows(d.rows, order, d.date, ctx), asAdded: d.rows }));
