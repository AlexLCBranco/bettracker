// BT-340: going back to a player (or a team) and a stat he already won on in the same game. What was won when a bet was saved is
// kept on it (`Bet.again`, the ids of the won bets: only that moment knows it); everything else is worked out each time: which
// bets are a chain, "AGAIN ×2", how going back does. A won bet that is gone, or no won bet on it any more, links nothing.
//
// The line and the part of the game may differ. Only after a win. No total reads any of it. Drawn by src/components/GoingBack.tsx.

import { sidesOf } from './bigSwings';
import { groupOutcome } from './dutch';
import { settledProfit } from './labelTally';
import { netsOf, pastBet, type RecordNet } from './marketRecord';
import { profit, profitMoney } from './money';
import { collapseRollovers } from './rollover';
import { readPick, resultOf, sameNight, type PickBet, type ReadPick } from './samePick';
import type { SameNames } from './sameNames';
import { isBadSpot } from './spotWarning';
import { loggedAs, pickName } from './stacked';
import type { NameCasing } from './tidy';
import type { Bet } from './types';
import { figures, type Behind, type BehindLine } from './who';

export const AGAIN = 'Again';
/** "Again" on the bet he went back for, "Again ×2" on the next one. */
export const againText = (n: number) => (n > 1 ? `${AGAIN} ×${n}` : AGAIN);

const dayOf = (b: Pick<Bet, 'gameDate' | 'placedDate'>) => b.gameDate || b.placedDate;

/** The picks of these bets that name a player or a team. */
const picksOf = (b: PickBet, teams: Map<string, string>, sides: Set<string>, same: SameNames) =>
  b.legs.flatMap((l) => {
    const pick = readPick(b, l, teams, sides, same);
    return pick?.who ? [{ leg: l, pick }] : [];
  });

/** The picks already won on what a bet not saved yet is on, oldest first. */
export function wonBefore(input: PickBet, bets: Bet[], teams: Map<string, string>, same: SameNames = {}): { bet: Bet; leg: Bet['legs'][number] }[] {
  const day = dayOf(input);
  const won = bets.filter((b) => dayOf(b) === day && b.id !== input.id && b.legs.some((l) => resultOf(b, l) === 'won'));
  if (!won.length) return [];
  const sides = sidesOf([...bets, input]);
  const mine = picksOf(input, teams, sides, same);
  if (!mine.length) return [];
  return won
    .flatMap((bet) => picksOf(bet, teams, sides, same).flatMap(({ leg, pick }) => (resultOf(bet, leg as Bet['legs'][number]) === 'won' && mine.some((m) => m.pick.about === pick.about && sameNight(m.pick, pick)) ? [{ bet, leg: leg as Bet['legs'][number] }] : [])))
    .sort((a, b) => a.bet.createdAt.localeCompare(b.bet.createdAt));
}

/** New bets with what was won when they are saved. */
export const withAgain = <T extends PickBet & { again?: string[] | null }>(inputs: T[], bets: Bet[], teams: Map<string, string>, same: SameNames = {}): T[] =>
  inputs.map((i) => {
    const { again: _a, ...rest } = i;
    void _a;
    const ids = [...new Set(wonBefore(i, bets, teams, same).map((w) => w.bet.id))];
    return (ids.length ? { ...rest, again: ids } : rest) as T;
  });

/** One player or team and one stat in one game: what he won first, and the bets he went back for. A dutch is one, with all its splits. */
export interface Chain {
  key: string;
  first: Bet[][];
  back: Bet[][];
}

export interface GoneBack {
  chains: Chain[];
  /** Which one in its chain a bet is: 1 = the first time back. */
  times: Map<string, number>;
}

export function goneBack(bets: Bet[], teams: Map<string, string>, same: SameNames = {}): GoneBack {
  const marked = bets.filter((b) => b.again?.length);
  const times = new Map<string, number>();
  if (!marked.length) return { chains: [], times };
  const byId = new Map(bets.map((b) => [b.id, b]));
  const sides = sidesOf(bets);
  const read = new Map<string, { result: string; pick: ReadPick }[]>();
  const picks = (b: Bet) => {
    if (!read.has(b.id)) read.set(b.id, picksOf(b, teams, sides, same).map(({ leg, pick }) => ({ result: resultOf(b, leg as Bet['legs'][number]), pick })));
    return read.get(b.id)!;
  };
  const found = new Map<string, { won: Set<Bet>; back: Set<Bet> }>();
  for (const b of marked)
    for (const { pick } of picks(b)) {
      const won = b.again!.flatMap((id) => byId.get(id) ?? []).filter((w) => picks(w).some((p) => p.result === 'won' && p.pick.about === pick.about && sameNight(p.pick, pick)));
      if (!won.length) continue;
      const c = found.get(pick.about) ?? { won: new Set(), back: new Set() };
      won.forEach((w) => c.won.add(w));
      c.back.add(b);
      found.set(pick.about, c);
    }
  const logged = loggedAs(bets);
  const wholes = (of: Bet[]) => {
    const out = new Map<string, Bet[]>();
    for (const b of of) if (!out.has(ownOf(b))) out.set(ownOf(b), b.dutchId ? bets.filter((x) => x.dutchId === b.dutchId) : [b]);
    return [...out.values()];
  };
  const chains = [...found].map(([key, c]): Chain => {
    const back = [...c.back].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const saves = [...new Set(back.map(logged))];
    for (const b of back) times.set(b.id, Math.max(times.get(b.id) ?? 0, saves.indexOf(logged(b)) + 1));
    return { key, first: wholes([...c.won].filter((w) => !c.back.has(w))), back: wholes(back) };
  });
  return { chains, times };
}
const ownOf = (b: Bet) => b.dutchId ?? b.id;

/** A bet, or a dutch as one. */
export function outcomeOf(unit: Bet[]): 'won' | 'lost' | 'pending' | 'even' {
  if (unit.length > 1) return groupOutcome(unit);
  const r = unit[0]!.result;
  return r === 'won' || r === 'lost' || r === 'pending' ? r : 'even';
}

export interface Side {
  units: Bet[][];
  won: number;
  lost: number;
  pending: number;
  /** What the settled ones made. */
  net: number;
}

export interface GoingBack {
  first: Side;
  back: Side;
  /** The chains where what came after lost at least what the first one had won, of the ones that are over. */
  gave: Chain[];
  over: Chain[];
}

const sideOf = (units: Bet[][]): Side => {
  const how = units.map(outcomeOf);
  const count = (o: string) => how.filter((x) => x === o).length;
  return { units, won: count('won'), lost: count('lost'), pending: count('pending'), net: settledProfit(units.flat()) };
};

/** Of `bets` only (the page's, on its scale); a chain is always read whole. */
export function goingBack({ chains }: Pick<GoneBack, 'chains'>, bets: Bet[]): GoingBack {
  const shown = new Map(bets.map((b) => [b.id, b]));
  const mine = (units: Bet[][]) => {
    const out = new Map<string, Bet[]>();
    for (const u of units) if (u.every((b) => shown.has(b.id))) out.set(ownOf(u[0]!), u.map((b) => shown.get(b.id)!));
    return [...out.values()];
  };
  const on = chains.filter((c) => mine(c.back).length > 0);
  const over = on.filter((c) => [...c.first, ...c.back].flat().every((b) => b.result !== 'pending'));
  return { first: sideOf(mine(on.flatMap((c) => c.first))), back: sideOf(mine(on.flatMap((c) => c.back))), gave: over.filter(gaveBack), over };
}

/** In any one kind of money: real is never set against hypothetical. */
function gaveBack(c: Chain): boolean {
  const made = (units: Bet[][], paid: string) => units.flat().reduce((s, b) => s + (profitMoney(b.money) === paid ? profit(b) : 0), 0);
  return ['real', 'hypothetical'].some((paid) => {
    const won = made(c.first, paid);
    return won > 0 && made(c.back, paid) <= -won + 0.005;
  });
}

export type GoingFigure = 'first' | 'back' | 'gave';
export const GOING_NAME: Record<GoingFigure, string> = { first: 'First bets', back: 'Went back', gave: 'Gave it back' };

/** The bets behind one of the numbers, newest first. `bets`: as saved. */
export function behindGoing(figure: GoingFigure, gone: Pick<GoneBack, 'chains'>, bets: Bet[], names: NameCasing): Behind {
  const g = goingBack(gone, bets);
  const units = figure === 'gave' ? [...new Map(g.gave.flatMap((c) => [...c.first, ...c.back]).map((u) => [ownOf(u[0]!), u])).values()] : g[figure].units;
  const chains = figure === 'gave' ? `${g.gave.length} of ${g.over.length} · ` : '';
  return behindUnits(`${GOING_NAME[figure]} · ${chains}${units.length} ${units.length === 1 ? 'bet' : 'bets'}`, units, names);
}

/** Bets as the popup lists them, newest first: each unit is one bet, or a dutch with all its splits. */
export function behindUnits(title: string, units: Bet[][], names: NameCasing, note: (u: Bet[]) => string = () => ''): Behind {
  const side = sideOf(units);
  const settled = units.filter((u) => outcomeOf(u) !== 'pending').flat();
  const stakeOf = (of: Bet[]) => figures(collapseRollovers(of), of).money.map((m) => ({ money: m.money, amount: m.wagered }));
  const lines = units
    .map((u): BehindLine & { at: string } => {
      const b = u[0]!;
      const key = b.dutchId ? `dutch:${b.dutchId}` : b.rolloverId ? `rollover:${b.rolloverId}` : `bet:${b.id}`;
      return { ...pastBet([key, u], names), id: ownOf(b), game: '', odds: 1 / u.reduce((n, x) => n + 1 / x.odds, 0), net: outcomeOf(u) === 'pending' ? [] : netsOf(u), stake: stakeOf(u), ids: u.map((x) => x.id), chains: [], ...(note(u) ? { note: note(u) } : {}), at: b.createdAt };
    })
    .sort((a, b) => b.at.localeCompare(a.at))
    .map(({ at: _at, ...l }) => (void _at, l));
  const all = figures(units.flat(), units.flat());
  const nets = netsOf(settled);
  return {
    title,
    lines,
    all: { ...all, bets: units.length, settled: units.length - side.pending, pending: side.pending, wins: side.won, losses: side.lost, winRate: side.won + side.lost ? side.won / (side.won + side.lost) : null, over: settled.length > 0, money: all.money.map((m) => ({ ...m, ...nets.find((n) => n.money === m.money) })) },
    stake: stakeOf(units.flat()),
  };
}

export interface GoingNote {
  /** "Sengun 2 pts and Sengun 4 pts". */
  won: string;
  record: { won: number; lost: number; nets: RecordNet[] } | null;
  /** A losing record: enough of them (BT-335's number), won less often than their odds need (`isBadSpot`; no "level", unlike a spot's note). */
  bad: boolean;
}

/** What the bet window says of a bet being typed; null when nothing was won on it. `shown`: the bets the money switch shows. */
export function goingNote(input: PickBet, all: Bet[], shown: Bet[], gone: Pick<GoneBack, 'chains'>, teams: Map<string, string>, same: SameNames = {}, names?: NameCasing): GoingNote | null {
  const won = wonBefore(input, all, teams, same);
  if (!won.length) return null;
  const { back } = goingBack(gone, shown);
  const over = back.units.filter((u) => ['won', 'lost'].includes(outcomeOf(u)));
  const settled = over.length;
  const odds = settled ? over.reduce((s, u) => s + 1 / u.reduce((n, b) => n + 1 / b.odds, 0), 0) / settled : null;
  return {
    won: [...new Set(won.map((w) => pickName(w.bet, w.leg, names)))].join(' and '),
    record: settled ? { won: back.won, lost: back.lost, nets: netsOf(back.units.filter((u) => outcomeOf(u) !== 'pending').flat()) } : null,
    bad: isBadSpot({ settled, won: back.won, lost: back.lost, winRate: settled ? back.won / settled : null, odds, needs: odds && 1 / odds }),
  };
}
