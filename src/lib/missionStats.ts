// BT-308: how the missions went: the money of each system, tier by tier what the picks did against their odds, which pick
// killed combinations otherwise complete, per book, and mission by mission over time. Pure; src/components/MissionStats.tsx
// draws it. It adds nothing to the Bets or Analytics totals and takes nothing out of them.

import { normalize } from './autocomplete';
import type { MoneyEntry } from './bankroll';
import { PICK_TIERS, SYSTEM_LABEL, SYSTEMS, TIER_LABEL, type MissionPick, type System } from './missionBuild';
import { bonusPlay, type BonusPlay } from './missionBonus';
import { betCount, missionProgress, ownDeposits, paysBonus, type Mission, type MissionState } from './missions';
import { splitAmount, systemBets } from './missionSystem';
import { oddsFromText, ownStake, profit, profitMoney } from './money';
import type { PPBatch } from './pp';
import { hitRow, type HitRow } from './ppStats';
import type { Bet, Leg, Money, Result } from './types';
import { toWolves } from './wolves';

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The states with nothing left to do: these cards go under "Finished". */
export const isFinished = (s: MissionState) => s === 'claimed' || s === 'nothing' || s === 'expired';

/** Missions that started in a date range ("" = open end). */
export const missionsBetween = (missions: Mission[], from: string, to: string) => missions.filter((m) => (!from || m.startDate >= from) && (!to || m.startDate <= to));

const builtFor = (b: Bet) => (b.source?.kind === 'mission' ? b.source.mission : null);

export interface MissionRun {
  mission: Mission;
  state: MissionState;
  /** The bets its money is made of, void ones left out: those that count for it and those its builder logged. */
  bets: Bet[];
  /** BT-309: what became of the bonus it paid; null with none claimed. */
  play: BonusPlay | null;
}

/**
 * The missions run, oldest first (one still to start is not there). A bet is on one of them only, so that nothing is added
 * twice: the mission it was built for, else the first it counts for. `all`: every mission, whatever the dates.
 */
export function missionRuns(missions: Mission[], bets: Bet[], today: string, entries: MoneyEntry[] = [], all: Mission[] = missions, batches: PPBatch[] = [], now?: string): MissionRun[] {
  const deposits = ownDeposits(entries, all);
  const runs = [...missions]
    .sort((a, b) => (a.startDate === b.startDate ? (a.createdAt < b.createdAt ? -1 : 1) : a.startDate < b.startDate ? -1 : 1))
    .map((mission) => ({ mission, progress: missionProgress(mission, bets, today, deposits, now) }));
  const plays = new Map(runs.map(({ mission }) => [mission.id, bonusPlay(mission, batches, bets)]));
  // BT-311: a bet a bonus was played with is what that bonus paid, never a mission's own bet as well
  const paidWith = new Set([...plays.values()].flatMap((p) => p?.bets.map((b) => b.id) ?? []));
  const owner = new Map<string, string>();
  const ids = new Set(missions.map((m) => m.id));
  for (const b of bets) if (ids.has(builtFor(b) ?? '')) owner.set(b.id, builtFor(b)!);
  for (const { mission, progress } of runs) for (const b of progress.bets) if (!owner.has(b.id)) owner.set(b.id, mission.id);
  const mine = new Map<string, Bet[]>(runs.map((r) => [r.mission.id, []]));
  for (const b of bets) if (b.result !== 'void' && owner.has(b.id) && !paidWith.has(b.id)) mine.get(owner.get(b.id)!)!.push(b);
  return runs.filter((r) => !r.progress.notStarted || mine.get(r.mission.id)!.length).map(({ mission, progress }) => ({ mission, state: progress.state, bets: mine.get(mission.id)!, play: plays.get(mission.id)! }));
}

/** What a net is in: bonus money wins real money. */
export type NetMoney = 'real' | 'hypothetical';

export interface MissionFigures {
  missions: number;
  claimed: number;
  expired: number;
  bets: number;
  won: number;
  pending: number;
  staked: Record<Money, number>;
  /** The settled bets' net; null with none settled. H$ is never added to the rest. */
  net: Record<NetMoney, number> | null;
  /** The rewards claimed, at their face value: never added to real money. */
  bonus: Record<Money, number>;
  /** BT-309: what those were worth: a bonus is what its PP batch's bonus PPs, or the bets it was played with, paid, once all settled; a reward in real money or H$ cash is itself. Null with none yet. */
  paid: Record<NetMoney, number> | null;
  /** The bonus claimed that is in no sum yet: on no PP batch or bet, or on one still running. */
  unplayed: number;
  /** BT-354: the same of hypothetical bonus, in H$. */
  unplayedHypo: number;
  /** The net and `paid`; null with nothing settled and nothing paid. */
  plus: Record<NetMoney, number> | null;
}

/** A mission, or the part of one a system has: its bets and its share of the reward claimed and of what that paid (null: not yet). */
type Part = MissionRun & { bonus: number; paid: number | null };
const bonusOf = (r: MissionRun) => (r.state === 'claimed' ? r.mission.rewardAmount : 0);
function paidOf(r: MissionRun): number | null {
  if (r.state !== 'claimed') return null;
  if (!paysBonus(r.mission)) return r.mission.rewardAmount;
  return r.play?.state === 'paid' ? r.play.paid : null;
}
const whole = (r: MissionRun): Part => ({ ...r, bonus: bonusOf(r), paid: paidOf(r) });

function figures(parts: Part[]): MissionFigures {
  const bets = parts.flatMap((p) => p.bets);
  const settled = bets.filter((b) => b.result !== 'pending');
  const staked: Record<Money, number> = { real: 0, bonus: 0, hypothetical: 0 };
  const bonus: Record<Money, number> = { real: 0, bonus: 0, hypothetical: 0 };
  const net: Record<NetMoney, number> = { real: 0, hypothetical: 0 };
  for (const b of bets) staked[b.money] = round2(staked[b.money] + ownStake(b));
  for (const b of settled) {
    const m = profitMoney(b.money) as NetMoney;
    net[m] = round2(net[m] + profit(b));
  }
  const paid: Record<NetMoney, number> = { real: 0, hypothetical: 0 };
  let unplayed = 0;
  let unplayedHypo = 0;
  for (const p of parts) {
    const money = p.mission.rewardMoney;
    bonus[money] = round2(bonus[money] + p.bonus);
    if (p.paid == null) {
      // one not claimed adds 0
      if (money === 'hypothetical') unplayedHypo = round2(unplayedHypo + p.bonus);
      else unplayed = round2(unplayed + p.bonus);
    }
    else paid[profitMoney(money) as NetMoney] = round2(paid[profitMoney(money) as NetMoney] + p.paid);
  }
  const anyPaid = parts.some((p) => p.paid != null);
  return {
    missions: parts.length,
    claimed: parts.filter((p) => p.state === 'claimed').length,
    expired: parts.filter((p) => p.state === 'expired').length,
    bets: betCount(bets),
    won: betCount(bets.filter((b) => b.result === 'won')),
    pending: betCount(bets.filter((b) => b.result === 'pending')),
    staked,
    net: settled.length ? net : null,
    bonus,
    paid: anyPaid ? paid : null,
    unplayed,
    unplayedHypo,
    plus: settled.length || anyPaid ? { real: round2(net.real + paid.real), hypothetical: round2(net.hypothetical + paid.hypothetical) } : null,
  };
}

export const missionTotal = (runs: MissionRun[]): MissionFigures => figures(runs.map(whole));

/** A plus/minus as a card says it: one amount per kind of money, never added up; the mission's own kind when it is 0. */
export interface CardAmount {
  money: NetMoney;
  amount: number;
}

/** BT-356: a mission's own line of the Stats, for its card. `net` null: no bet settled; `plus` null: no reward claimed, or a bonus not played yet. */
export function cardMoney(run: MissionRun): { net: CardAmount[] | null; plus: CardAmount[] | null } {
  const f = missionTotal([run]);
  const own: NetMoney = run.mission.counts === 'hypothetical' ? 'hypothetical' : 'real';
  const amounts = (of: Record<NetMoney, number>): CardAmount[] => {
    const some = (['real', 'hypothetical'] as const).filter((m) => of[m]);
    return (some.length ? some : [own]).map((money) => ({ money, amount: of[money] }));
  };
  return { net: f.net && amounts(f.net), plus: f.paid && f.plus && amounts(f.plus) };
}

export interface SystemRow extends MissionFigures {
  key: System | 'none';
  label: string;
}

/** A mission by system: one that used two is in both, its bonus and what that paid shared by what was staked on each. */
function partsOf(r: MissionRun): { key: System | 'none'; part: Part }[] {
  const systemOf = (b: Bet) => (b.source?.kind === 'mission' && b.source.mission === r.mission.id ? (b.source.system ?? 'none') : 'none');
  const logged = new Set<string>(r.mission.build?.logged.map((l) => l.system));
  const groups: { key: System | 'none'; bets: Bet[] }[] = [...SYSTEMS, 'none' as const].map((key) => ({ key, bets: r.bets.filter((b) => systemOf(b) === key) })).filter((g) => g.bets.length || logged.has(g.key));
  if (!groups.length) groups.push({ key: 'none', bets: [] });
  const stakes = groups.map((g) => g.bets.reduce((s, b) => s + ownStake(b), 0));
  const share = (amount: number) => splitAmount(amount, stakes.some((s) => s > 0) ? stakes : groups.map(() => 1));
  const bonus = share(bonusOf(r));
  const all = paidOf(r);
  const paid = all == null ? null : share(all);
  return groups.map((g, i) => ({ key: g.key, part: { ...r, bets: g.bets, bonus: bonus[i]!, paid: paid && paid[i]! } }));
}

/** The systems used, best plus/minus first. */
export function systemStats(runs: MissionRun[]): SystemRow[] {
  const parts = runs.flatMap(partsOf);
  const rows = [...SYSTEMS, 'none' as const].flatMap((key): SystemRow[] => {
    const mine = parts.filter((p) => p.key === key).map((p) => p.part);
    return mine.length ? [{ key, label: key === 'none' ? 'No system' : SYSTEM_LABEL[key], ...figures(mine) }] : [];
  });
  return orderRows(rows, 'plus', true);
}

export type FigureKey = keyof MissionFigures;

/** The figures of one column, in the order they are compared: real money first; null = "-". */
function valueOf(r: MissionFigures, key: FigureKey): number[] | null {
  const v = r[key];
  if (v == null) return null;
  if (typeof v === 'number') return [v];
  return [v.real, 'bonus' in v ? v.bonus : 0, v.hypothetical];
}

/** Ordered by one column; a "-" is always last. */
export function orderRows<R extends MissionFigures>(rows: R[], key: FigureKey, desc: boolean): R[] {
  return [...rows].sort((a, b) => {
    const [x, y] = [valueOf(a, key), valueOf(b, key)];
    if (!x || !y) return x ? -1 : y ? 1 : 0;
    const d = x.map((n, i) => n - y[i]!).find((n) => n) ?? 0;
    return desc ? -d : d;
  });
}

/** The best and the worst system by plus/minus, once two of them have settled bets ("No system" is not one). */
export function bestAndWorst(rows: SystemRow[]): { best: System; worst: System } | null {
  const settled = orderRows(rows.filter((r) => r.key !== 'none' && r.net), 'plus', true);
  const [a, z] = [settled[0], settled.at(-1)];
  if (!a || !z || a === z || (a.plus!.real === z.plus!.real && a.plus!.hypothetical === z.plus!.hypothetical)) return null;
  return { best: a.key as System, worst: z.key as System };
}

export interface PickResult {
  pick: MissionPick;
  odds: number;
  /** Null: no bet has it any more. */
  result: Result | null;
}

/** The pick a leg was made from (a leg has no id of it): its selection says so, or, edited since, all the rest. */
function pickOf(leg: Leg, picks: MissionPick[]): MissionPick | null {
  const same = (a: string, b: string) => normalize(toWolves(a)) === normalize(toWolves(b));
  let best: { pick: MissionPick | null; score: number } = { pick: null, score: 0 };
  for (const pick of picks) {
    const [game, market, odds] = [same(pick.game, leg.game), same(pick.market, leg.market), oddsFromText(pick.odds) === leg.odds];
    const score = same(pick.selection, leg.selection) ? 4 + Number(game) + Number(market) + Number(odds) : Number(game && market && odds && !!pick.game.trim());
    if (score > best.score) best = { pick, score };
  }
  return best.pick;
}

/** These picks, each once however many bets it is on, with how it went. */
function pickResults(picks: MissionPick[], bets: Bet[]): PickResult[] {
  const once = [...new Map(picks.map((p) => [`${p.id} ${normalize(p.selection)}`, p])).values()];
  const legs = new Map<MissionPick, { odds: number | null; result: Result }[]>(once.map((p) => [p, []]));
  for (const b of bets)
    for (const l of b.legs) {
      const pick = pickOf(l, once);
      // a bet marked won as a whole says it of every leg not marked
      if (pick) legs.get(pick)!.push({ odds: l.odds, result: l.result === 'pending' && b.result === 'won' ? 'won' : l.result });
    }
  return once.map((pick) => {
    const on = legs.get(pick)!;
    const said = on.find((l) => l.result === 'won' || l.result === 'lost') ?? on.find((l) => l.result !== 'pending') ?? on[0];
    return { pick, odds: said?.odds ?? oddsFromText(pick.odds) ?? 1, result: said?.result ?? null };
  });
}

const picksOf = (m: Mission, system?: System) => (m.build?.logged ?? []).filter((l) => !system || l.system === system).flatMap((l) => l.picks);
const built = (m: Mission, bets: Bet[]) => bets.filter((b) => builtFor(b) === m.id);

/** What a mission's card keeps, for good: each system logged, its bets that are still there, its picks and how they went. */
export function cardSystems(m: Mission, bets: Bet[]): { system: System; bets: Bet[]; picks: PickResult[] }[] {
  const there = new Map(systemBets(m, bets).map((x) => [x.system, x.bets]));
  return SYSTEMS.flatMap((system) => {
    const picks = picksOf(m, system);
    const mine = there.get(system) ?? [];
    return picks.length || mine.length ? [{ system, bets: mine, picks: pickResults(picks, mine) }] : [];
  });
}

/** Per tier, against what the odds implied, as the PP stats' table; a pick once per mission. "No tier" only when there is one. */
export function missionTiers(runs: MissionRun[], bets: Bet[]): HitRow[] {
  const all = runs.flatMap((r) => pickResults(picksOf(r.mission), built(r.mission, bets))).flatMap((p) => (p.result ? [{ tier: p.pick.tier, odds: p.odds, result: p.result }] : []));
  const none = all.filter((p) => !p.tier);
  return [...PICK_TIERS.map((t) => hitRow(t, TIER_LABEL[t], all.filter((p) => p.tier === t))), ...(none.length ? [hitRow('none', 'No tier', none)] : [])];
}

export interface MissionLostByOne {
  key: string;
  mission: Mission;
  name: string;
  /** Combinations where it was the only one lost and every other won (or was void). */
  count: number;
}

/** "Barcelona ML killed 4", per mission, most first. */
export function missionLostByOne(runs: MissionRun[], bets: Bet[]): MissionLostByOne[] {
  const out = new Map<string, MissionLostByOne>();
  for (const { mission } of runs) {
    // the halves of a split shot are one bet
    const combos = new Map(built(mission, bets).map((b) => [b.splitFrom?.bet ?? b.id, b]));
    for (const { legs } of combos.values()) {
      const lost = legs.filter((l) => l.result === 'lost');
      if (lost.length !== 1 || legs.some((l) => l.result === 'pending') || !legs.some((l) => l.result === 'won')) continue;
      const leg = lost[0]!;
      const key = `${mission.id} ${pickOf(leg, picksOf(mission))?.id ?? normalize(leg.selection)}`;
      out.set(key, { key, mission, name: leg.selection, count: (out.get(key)?.count ?? 0) + 1 });
    }
  }
  return [...out.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export interface BookRow extends MissionFigures {
  key: string;
  label: string;
}

/** Per book, best plus/minus first. */
export function missionBooks(runs: MissionRun[]): BookRow[] {
  const by = new Map<string, MissionRun[]>();
  for (const r of runs) by.set(normalize(r.mission.book), [...(by.get(normalize(r.mission.book)) ?? []), r]);
  return orderRows([...by].map(([key, mine]) => ({ key, label: mine[0]!.mission.book, ...figures(mine.map(whole)) })), 'plus', true);
}

export interface MissionPoint {
  id: string;
  name: string;
  date: string;
  /** Hit rate per tier; null = none of its picks settled. */
  rates: Record<(typeof PICK_TIERS)[number], number | null>;
  /** The plus/minus of every mission up to this one. */
  running: Record<NetMoney, number>;
}

/** One point per mission, oldest first. */
export function missionPoints(runs: MissionRun[], bets: Bet[]): MissionPoint[] {
  return runs.map((r, i) => {
    const tiers = missionTiers([r], bets);
    const rate = (t: string) => tiers.find((x) => x.key === t)?.hitRate ?? null;
    return {
      id: r.mission.id,
      name: `${r.mission.book}: ${r.mission.task}`,
      date: r.mission.startDate,
      rates: { 'major-major': rate('major-major'), major: rate('major') },
      running: missionTotal(runs.slice(0, i + 1)).plus ?? { real: 0, hypothetical: 0 },
    };
  });
}
