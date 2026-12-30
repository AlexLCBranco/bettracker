// BT-323: the bets behind the "At stake" and "If all win" of the panel's day, a short line each, for the pop-up of the
// number. The lines are the figure's own items (`moneyItems`), so they always add up to it. Pure;
// src/components/DayStakes.tsx draws them.

import type { NbaSchedule } from './boxScore';
import { nameOf } from './cards';
import { betGames, byKind, chainMisses, moneyItems, type MoneyItem } from './dayRail';
import { rowKey } from './dutch';
import { dutchWord, isDutchIsh } from './dutchName';
import { gameMatchKey } from './gamesInvolved';
import { formatOdds } from './money';
import { asRung, chainLegs, chainSummary, isLadder, ridesNow } from './rollover';
import { tidyText, type NameCasing } from './tidy';
import type { Bet, Money } from './types';
import { asUnitBets } from './units';

/** An amount in the bets' money, and in units when the figure is. */
export interface Amount {
  money: number;
  units: number | null;
}

export interface StakeLine {
  text: string;
  odds: string;
  stake: Amount;
  /** What it adds to "If all win". */
  adds: Amount;
}

/** One bet of the log: a plain one, a dutch with a line per side still open, a rollover or ladder. */
export interface StakeBlock {
  /** The row of the Bets table it opens. */
  key: string;
  /** "Dutch", "Ladder rung 3", "Rollover"; '' for a plain bet. */
  tag: string;
  lines: StakeLine[];
  /** A dutch: which of its cases "If all win" counts ("both sides win"), and what it adds then; '' for any other. */
  wins: string;
  adds: Amount;
  /** A rollover or ladder: what is on its bet now, when that is not the stake counted. */
  rides: (Amount & { in: Money }) | null;
}

export interface StakeGroup {
  /** The game, "More than one game" or "No game". */
  name: string;
  blocks: StakeBlock[];
}

export interface DayStakes {
  groups: StakeGroup[];
  /** Some dutch of the list is counted with more than one side winning. */
  everySide: boolean;
}

const sidesWin = (n: number) => (n === 1 ? 'the side still open wins' : n === 2 ? 'both sides win' : `all ${n} sides win`);
const sum = (all: Amount[]): Amount => ({ money: Math.round(all.reduce((s, a) => s + a.money, 0) * 100) / 100, units: all.some((a) => a.units == null) ? null : all.reduce((s, a) => s + a.units!, 0) });

/** `day`: the day's bets (betsOfDay), as `dayMoney` gets them; `all`: every bet, for a dutch's settled sides. */
export function dayStakes(day: Bet[], money: Money, { all, schedule, teams, names }: { all: Bet[]; schedule: NbaSchedule; teams: Map<string, string>; names?: NameCasing }): DayStakes {
  const mine = byKind(day)(money);
  const units = asUnitBets(mine);
  const scaled = units && moneyItems(units.bets);
  const items = moneyItems(mine).flatMap((x, i) => {
    const amount = (k: 'stake' | 'ifAllWin'): Amount => ({ money: x[k], units: scaled && scaled[i]![k] / units.per });
    return x.pending ? [{ ...x, stakeOf: amount('stake'), addsOf: amount('ifAllWin') }] : [];
  });
  type Item = MoneyItem & { stakeOf: Amount; addsOf: Amount };
  const line = (x: Item, text: string, odds: number, decimals?: number): StakeLine => ({ text, odds: formatOdds(odds, decimals), stake: x.stakeOf, adds: x.addsOf });

  let everySide = false;
  const chain = (x: Item): StakeBlock => {
    const s = chainSummary(x.bets, day);
    const legs = chainLegs(x.bets);
    const at = legs.findIndex((l) => l.some((b) => b.result === 'pending'));
    const leg = legs[at]!;
    const ladder = isLadder(x.bets);
    const missed = chainMisses(x.bets);
    const winning = leg.filter((b) => b.result === 'pending' && !missed.has(b.id));
    if (leg.length > 1 && !missed.size && winning.length > 1) everySide = true;
    const now = ladder ? ridesNow(s) : { amount: Math.round(leg.reduce((t, b) => t + b.stake, 0) * 100) / 100, money: leg[0]!.money };
    return {
      key: `bet:${leg.find((b) => b.result === 'pending')!.id}`,
      tag: [ladder ? `Ladder rung ${at + 1}` : 'Rollover', leg.length > 1 && dutchWord(isDutchIsh(leg))].filter(Boolean).join(' · '),
      lines: [line(x, leg.length > 1 ? tidyText(leg.map((b) => nameOf(b)).join(' or '), names) : nameOf(leg[0]!, names), asRung(leg).odds, leg.length > 1 ? 2 : undefined)],
      wins: leg.length < 2 ? '' : missed.size ? `only its best side wins (${winning.map((b) => nameOf(b, names)).join(', ')})` : sidesWin(winning.length),
      adds: x.addsOf,
      rides: now && now.amount !== x.stake ? { money: now.amount, units: units && leg[0]!.unitSize ? now.amount / leg[0]!.unitSize : null, in: now.money } : null,
    };
  };

  const blocks: { block: StakeBlock; bets: Bet[] }[] = [];
  const dutches = new Map<string, Item[]>();
  for (const x of items) {
    const [bet] = x.bets as [Bet];
    if (bet.rolloverId) blocks.push({ block: chain(x), bets: x.bets.filter((b) => b.result === 'pending') });
    else if (!bet.dutchId) blocks.push({ block: { key: rowKey({ kind: 'bet', bet }), tag: '', lines: [line(x, nameOf(bet, names), bet.odds)], wins: '', adds: x.addsOf, rides: null }, bets: x.bets });
    else if (dutches.has(bet.dutchId)) dutches.get(bet.dutchId)!.push(x);
    else {
      const sides = [x];
      dutches.set(bet.dutchId, sides);
      // filled in below, once all its sides are known
      blocks.push({ block: { key: `dutch:${bet.dutchId}`, tag: '', lines: [], wins: '', adds: x.addsOf, rides: null }, bets: [] });
    }
  }
  for (const b of blocks) {
    const id = b.block.lines.length ? '' : b.block.key.slice('dutch:'.length);
    const sides = dutches.get(id);
    if (!sides) continue;
    const whole = all.filter((x) => x.dutchId === id);
    if (sides.length > 1) everySide = true;
    b.bets = sides.flatMap((x) => x.bets);
    b.block.tag = dutchWord(isDutchIsh(whole.length ? whole : b.bets));
    b.block.lines = sides.map((x) => line(x, nameOf(x.bets[0]!, names), x.bets[0]!.odds));
    b.block.wins = `${sidesWin(sides.length)}${sides.length === 1 && whole.length > 1 ? ' (the rest is in So far)' : ''}`;
    b.block.adds = sum(sides.map((x) => x.addsOf));
  }

  // by game, by start time; then what is on several, then what names none
  const groups = new Map<string, StakeGroup & { order: string }>();
  for (const { block, bets } of blocks) {
    const games = new Map(betGames(bets, schedule, teams, names).map((g) => [g.id ?? gameMatchKey(g.name), g]));
    const [one] = games;
    const single = games.size === 1 ? one! : null;
    const key = single ? single[0] : games.size ? 'many' : 'none';
    const group = groups.get(key) ?? { name: single ? single[1].name : games.size ? 'More than one game' : 'No game', order: single ? (single[1].start ? `0${single[1].start}` : '1') : games.size ? '2' : '3', blocks: [] };
    group.blocks.push(block);
    groups.set(key, group);
  }
  return { groups: [...groups.values()].sort((a, b) => a.order.localeCompare(b.order)).map(({ name, blocks }) => ({ name, blocks })), everySide };
}
