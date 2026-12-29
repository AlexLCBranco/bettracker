// BT-203: the order of a day's bets in the table. Drawing only: what moves is a whole block (a dutch with the shots it
// started, the parts of a split shot, the two of a bet logged twice), and no count, total or picture of cards reads the order.

import { betGames, hasStarted } from './dayRail';
import { countRows, rowBets, type BetRow } from './dutch';
import { gameMatchKey } from './gamesInvolved';
import type { NbaSchedule } from './boxScore';
import { situationOf } from './situation';
import { blockAt, tiedRows, type DayGroup } from './table';
import type { NameCasing } from './tidy';
import type { Bet } from './types';

export const DAY_ORDERS = ['added', 'newest', 'oldest', 'game', 'start', 'wins', 'losses', 'pending', 'pregame', 'live', 'nb'] as const;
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
  pregame: 'Pregame first',
  live: 'Live first',
  nb: 'No brainers first',
};
export const readOrder = (v: unknown, usual: DayOrder = 'added'): DayOrder => (DAY_ORDERS.includes(v as DayOrder) ? (v as DayOrder) : usual);

export interface OrderContext {
  schedule: NbaSchedule;
  teams: Map<string, string>;
  names?: NameCasing;
  /** BT-313: what each bet counts as (`situationOf` over all the bets); not given, the rows' own bets decide. */
  situation?: ReturnType<typeof situationOf>;
}

/** BT-253: the line over a game's bets with the order on "By game". */
export interface GameHead {
  /** "Blazers @ Wizards", "More than one game" or "No game". */
  name: string;
  /** UTC ISO; '' when not known, or for no one game. */
  start: string;
  /** The game has a final score. */
  final: boolean;
  /** The bets under it, a dutch or a rollover once (a ladder too). */
  count: number;
}

/** An NBA game is still on this long after its start, for sure. */
const SURELY_ON = 2 * 3_600_000;
/** What a game's heading says of it now: only what is known ("started" = on or over). */
export const gameState = (g: Pick<GameHead, 'start' | 'final'>, now: number): 'final' | 'live' | 'started' | '' =>
  g.final ? 'final' : !hasStarted(g.start, now) ? '' : now - Date.parse(g.start) < SURELY_ON ? 'live' : 'started';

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

/**
 * BT-253: a day's rows by game: each game with its bets, by start time (not known: after), then what is on more than one
 * game (a combination, a dutch, a rollover or ladder across games, on whatever day), then what names no game.
 */
export function gameGroups(rows: BetRow[], ctx: OrderContext): { head: GameHead; rows: BetRow[] }[] {
  const groups = new Map<string, { name: string; start: string; final: boolean; rows: BetRow[] }>();
  for (const block of blocks(rows)) {
    const games = new Map(betGames(block.flatMap(rowBets), ctx.schedule, ctx.teams, ctx.names).map((g) => [g.id ?? gameMatchKey(g.name), g]));
    const [one] = games;
    const key = games.size === 1 ? `game:${one![0]}` : games.size ? 'many' : 'none';
    const game = games.size === 1 ? one![1] : undefined;
    const group = groups.get(key) ?? { name: game?.name ?? (games.size ? 'More than one game' : 'No game'), start: game?.start ?? '', final: !!game?.id && !!ctx.schedule.games.find((x) => x[0] === game.id)?.[6], rows: [] };
    group.rows.push(...block);
    groups.set(key, group);
  }
  const last = ['many', 'none'].flatMap((k) => groups.get(k) ?? []);
  const games = byText([...groups.values()].filter((g) => !last.includes(g)), (g) => g.start);
  return [...games, ...last].map(({ rows: own, ...g }) => ({ head: { ...g, count: countRows([...new Map(own.flatMap(rowBets).map((b) => [b.id, b])).values()]).count }, rows: own }));
}

/** A day's rows in the order picked. Within any choice, the rest keep the order they came in. */
export function orderRows(rows: BetRow[], order: DayOrder, date: string, ctx: OrderContext): BetRow[] {
  if (order === 'game') return gameGroups(rows, ctx).flatMap((g) => g.rows);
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
      case 'start': {
        // the games of this day only (all of them when it has none here); a bet on several stands at its first one
        const at = new Map(
          all.map((b) => {
            const mine = b.bets.filter(played);
            const games = byText(betGames(mine.length ? mine : b.bets, ctx.schedule, ctx.teams), (g) => g.start);
            return [b, games[0]?.start ?? ''] as const;
          }),
        );
        return byText(all, (b) => at.get(b)!);
      }
      case 'wins':
        return first((b) => countRows(b.bets).wins > 0);
      case 'losses':
        return first((b) => countRows(b.bets).losses > 0);
      case 'pending':
        return first((b) => countRows(b.bets).pending > 0);
      case 'pregame':
      case 'live': {
        // a block is one bet, whichever of its bets is asked
        const of = ctx.situation ?? situationOf(all.flatMap((b) => b.bets));
        return first((b) => of(b.bets[0]!) === order);
      }
      case 'nb':
        // only a pick played this day: a rollover's no brainer of another day does not count here
        return first((b) => b.bets.some((x) => played(x) && (x.noBrainer || x.legs.some((l) => l.noBrainer))));
    }
  };
  return sorted().flatMap((b) => b.rows);
}

/** Every day in the order picked; a day drawn without its band (the Today tab's list) has no menu, so it stays as it is. */
export const orderDays = (days: DayGroup[], order: DayOrder, ctx: OrderContext): DayGroup[] =>
  order === 'added'
    ? days
    : days.map((d) => {
        if (d.flat) return d;
        if (order !== 'game') return { ...d, rows: orderRows(d.rows, order, d.date, ctx), asAdded: d.rows };
        const groups = gameGroups(d.rows, ctx);
        return { ...d, rows: groups.flatMap((g) => g.rows), asAdded: d.rows, heads: new Map(groups.map((g) => [g.rows[0]!, g.head])) };
      });
