// BT-76: missions. A bookmaker sets a task ("bet R$ 100 on NBA for a R$ 20 bonus"); a mission tracks how far along it
// is from the bets already logged, and its reward goes into the bankroll once, when claimed.
//
// A bet counts by itself when it is REAL money at the mission's book, placed from the start to the end date (both
// included), not void, and meets every condition set (`matchesMission`, each one's words in `conditionsText`). Bookmaker
// rules are often odd, so any bet can be added to or taken off a mission by hand: `added` and `removed` are bet ids,
// and the hand always wins over the rule.

import { normalize } from './autocomplete';
import type { EntryInput } from './bankroll';
import { isValidISODate } from './dates';
import { formatMoney, ownStake } from './money';
import { BET_TYPES, MONEY, type Bet, type BetType, type Money } from './types';
import { isVoid } from './voidLegs';

export const TARGET_KINDS = ['stake', 'bets'] as const;
/** stake: an amount staked in all; bets: a number of bets. */
export type TargetKind = (typeof TARGET_KINDS)[number];

export interface Mission {
  id: string;
  book: string;
  /** What to do, in the owner's own words. */
  task: string;
  targetKind: TargetKind;
  target: number;
  /** Conditions, each optional: "" / null = none. */
  sport: string;
  minOdds: number | null;
  betType: BetType | null;
  /** BT-296: a cashed-out bet does not count (false on every mission from before). */
  noCashOut: boolean;
  /** BT-297: a bet under this stake does not count. */
  minStake: number | null;
  /** BT-298: at least this many selections not void, and each of those at these odds or more. */
  minLegs: number | null;
  minLegOdds: number | null;
  startDate: string;
  endDate: string;
  rewardAmount: number;
  rewardMoney: Money;
  /** Bet ids put on / taken off by hand. */
  added: string[];
  removed: string[];
  /** The money entry the claim inserted; null = not claimed. */
  claimEntryId: string | null;
  createdAt: string;
  updatedAt: string;
}

export type MissionInput = Omit<Mission, 'id' | 'createdAt' | 'updatedAt'>;

export const MISSION_STATES = ['active', 'done', 'claimed', 'expired'] as const;
export type MissionState = (typeof MISSION_STATES)[number];
export const STATE_LABEL: Record<MissionState, string> = { active: 'Active', done: 'Done', claimed: 'Claimed', expired: 'Expired' };

const ID = /^[A-Za-z0-9_-]{1,100}$/;
const round2 = (n: number) => Math.round(n * 100) / 100;
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const ids = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && ID.test(x)))] : []);

export type ValidatedMission = { ok: true; value: MissionInput } | { ok: false; error: string };

export function validateMission(raw: unknown): ValidatedMission {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Mission must be an object' };
  const r = raw as Record<string, unknown>;
  const book = str(r.book);
  if (!book) return { ok: false, error: 'A mission needs a book' };
  const task = str(r.task).slice(0, 200);
  if (!task) return { ok: false, error: 'Say what the mission asks for' };
  const targetKind = (r.targetKind ?? 'stake') as TargetKind;
  if (!TARGET_KINDS.includes(targetKind)) return { ok: false, error: 'Target must be an amount staked or a number of bets' };
  const target = num(r.target);
  if (target == null || target <= 0) return { ok: false, error: 'Target must be a number above 0' };
  if (targetKind === 'bets' && !Number.isInteger(target)) return { ok: false, error: 'A number of bets must be a whole number' };
  let minOdds: number | null = null;
  if (r.minOdds != null && r.minOdds !== '') {
    minOdds = num(r.minOdds);
    if (minOdds == null || minOdds <= 1) return { ok: false, error: 'Minimum total odds must be a decimal above 1' };
  }
  let minStake: number | null = null;
  if (r.minStake != null && r.minStake !== '') {
    minStake = num(r.minStake);
    if (minStake == null || minStake <= 0) return { ok: false, error: 'Minimum stake must be a number above 0' };
    minStake = round2(minStake);
  }
  let minLegs: number | null = null;
  if (r.minLegs != null && r.minLegs !== '') {
    minLegs = num(r.minLegs);
    if (minLegs == null || minLegs < 2 || !Number.isInteger(minLegs)) return { ok: false, error: 'The number of selections must be a whole number, 2 or more' };
  }
  let minLegOdds: number | null = null;
  if (r.minLegOdds != null && r.minLegOdds !== '') {
    minLegOdds = num(r.minLegOdds);
    if (minLegOdds == null || minLegOdds <= 1) return { ok: false, error: "Each selection's odds must be a decimal above 1" };
  }
  let betType: BetType | null = null;
  if (r.betType != null && r.betType !== '') {
    if (!BET_TYPES.includes(r.betType as BetType)) return { ok: false, error: 'Bet type must be solo or combination' };
    betType = r.betType as BetType;
  }
  const startDate = str(r.startDate);
  const endDate = str(r.endDate);
  if (!isValidISODate(startDate)) return { ok: false, error: 'Start must be a valid date' };
  if (!isValidISODate(endDate)) return { ok: false, error: 'End must be a valid date' };
  if (endDate < startDate) return { ok: false, error: 'The end is before the start' };
  const rewardAmount = num(r.rewardAmount);
  if (rewardAmount == null || rewardAmount <= 0) return { ok: false, error: 'Reward must be a number above 0' };
  const rewardMoney = (r.rewardMoney ?? 'bonus') as Money;
  if (!MONEY.includes(rewardMoney)) return { ok: false, error: 'Reward must be real, bonus or hypothetical money' };
  const removed = ids(r.removed);
  const added = ids(r.added).filter((id) => !removed.includes(id));
  const claimEntryId = typeof r.claimEntryId === 'string' && ID.test(r.claimEntryId) ? r.claimEntryId : null;
  return {
    ok: true,
    value: { book, task, targetKind, target: targetKind === 'stake' ? round2(target) : target, sport: str(r.sport), minOdds, betType, noCashOut: r.noCashOut === true, minStake, minLegs, minLegOdds, startDate, endDate, rewardAmount: round2(rewardAmount), rewardMoney, added, removed, claimEntryId },
  };
}

type MatchBet = Pick<Bet, 'id' | 'money' | 'book' | 'placedDate' | 'result' | 'odds' | 'type' | 'stake' | 'legs' | 'fromWin' | 'splitFrom'>;
type Rule = Pick<Mission, 'book' | 'startDate' | 'endDate' | 'sport' | 'minOdds' | 'betType' | 'noCashOut' | 'minStake' | 'minLegs' | 'minLegOdds'>;
/** What a bet is as a whole, which the bet alone does not say; left out: the bet is all there is. */
export interface WholeBet {
  /** BT-297: a split shot's parts added up. */
  stake?: number;
}

/** The rule alone (no hand changes): does this bet count toward the mission? */
export function matchesMission(m: Rule, b: MatchBet, whole: WholeBet = {}): boolean {
  if (b.money !== 'real' || b.result === 'void') return false;
  if (m.noCashOut && b.result === 'cash-out') return false;
  if (normalize(b.book) !== normalize(m.book)) return false;
  if (b.placedDate < m.startDate || b.placedDate > m.endDate) return false;
  if (m.minOdds != null && b.odds < m.minOdds) return false;
  if (m.minStake != null && (whole.stake ?? b.stake) < m.minStake) return false;
  const live = b.legs.filter((l) => !isVoid(l));
  if (m.minLegs != null && live.length < m.minLegs) return false;
  // a selection with no odds typed is not known to be at them
  if (m.minLegOdds != null && !(live.length > 0 && live.every((l) => ((b.type === 'solo' ? b.odds : l.odds) ?? 0) >= m.minLegOdds!))) return false;
  if (m.betType && b.type !== m.betType) return false;
  if (m.sport && !(b.legs.length > 0 && b.legs.every((l) => normalize(l.sport) === normalize(m.sport)))) return false;
  return true;
}

/** Each bet as a whole, among all the bets. */
function wholeBets(bets: MatchBet[]): (b: MatchBet) => WholeBet {
  const parts = new Map<string, number>();
  for (const b of bets) if (b.splitFrom) parts.set(b.splitFrom.bet, round2((parts.get(b.splitFrom.bet) ?? 0) + b.stake));
  return (b) => (b.splitFrom ? { stake: parts.get(b.splitFrom.bet) } : {});
}

/** The bets that count: the rule's, minus those taken off by hand, plus those added by hand. Oldest first. */
export function missionBets<B extends MatchBet>(m: Mission, bets: B[]): B[] {
  const added = new Set(m.added);
  const removed = new Set(m.removed);
  const whole = wholeBets(bets);
  return bets
    // a part of a split shot follows what was done by hand with the bet it was
    .filter((b) => !removed.has(b.id) && (added.has(b.id) || (!removed.has(b.splitFrom?.bet ?? '') && (added.has(b.splitFrom?.bet ?? '') || matchesMission(m, b, whole(b))))))
    .sort((a, b) => (a.placedDate < b.placedDate ? -1 : a.placedDate > b.placedDate ? 1 : 0));
}

/** Whole days from one local date to another, by calendar arithmetic (no time zones involved). */
export function daysBetween(from: string, to: string): number {
  const day = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
    return Date.UTC(y, m - 1, d) / 86_400_000;
  };
  return Math.round(day(to) - day(from));
}

export interface MissionProgress<B = MatchBet> {
  bets: B[];
  /** Staked so far, or bets so far. */
  value: number;
  /** What is still missing (0 once met). */
  left: number;
  /** 0 to 1. */
  ratio: number;
  state: MissionState;
  /** Days until the end date: 0 = ends today, negative = over. */
  daysLeft: number;
  /** The start date is still ahead. */
  notStarted: boolean;
}

export function missionProgress<B extends MatchBet>(m: Mission, bets: B[], today: string): MissionProgress<B> {
  const mine = missionBets(m, bets);
  // BT-138: a dutch's win put on a ladder is not staked a second time
  const value = m.targetKind === 'stake' ? round2(mine.reduce((s, b) => s + ownStake(b), 0)) : new Set(mine.map((b) => b.splitFrom?.bet ?? b.id)).size;
  const met = value >= m.target;
  const state: MissionState = m.claimEntryId ? 'claimed' : met ? 'done' : today > m.endDate ? 'expired' : 'active';
  return {
    bets: mine,
    value,
    left: met ? 0 : m.targetKind === 'stake' ? round2(m.target - value) : m.target - value,
    ratio: Math.min(1, value / m.target),
    state,
    daysLeft: daysBetween(today, m.endDate),
    notStarted: today < m.startDate,
  };
}

/** "3 days left", "ends today", "ended 2 days ago", "starts in 4 days". */
export function timeLeftText(p: Pick<MissionProgress, 'daysLeft' | 'notStarted'>, m: Pick<Mission, 'startDate'>, today: string): string {
  if (p.notStarted) {
    const n = daysBetween(today, m.startDate);
    return n === 1 ? 'starts tomorrow' : `starts in ${n} days`;
  }
  if (p.daysLeft < 0) return p.daysLeft === -1 ? 'ended yesterday' : `ended ${-p.daysLeft} days ago`;
  if (p.daysLeft === 0) return 'ends today';
  return p.daysLeft === 1 ? '1 day left' : `${p.daysLeft} days left`;
}

/** A mission is "close to its end" from this many days before its end date. */
export const ENDING_SOON_DAYS = 2;

/** Active missions already running whose end is near and whose target is not met. Soonest first. */
export function endingSoon(missions: Mission[], bets: MatchBet[], today: string, within = ENDING_SOON_DAYS): { mission: Mission; progress: MissionProgress }[] {
  return missions
    .map((mission) => ({ mission, progress: missionProgress(mission, bets, today) }))
    .filter((x) => x.progress.state === 'active' && !x.progress.notStarted && x.progress.daysLeft <= within)
    .sort((a, b) => a.progress.daysLeft - b.progress.daysLeft);
}

/** Bet id → the ACTIVE missions it counts toward (the Bets table's mark). */
export function missionMarks(missions: Mission[], bets: MatchBet[], today: string): Map<string, Mission[]> {
  const out = new Map<string, Mission[]>();
  for (const m of missions) {
    const p = missionProgress(m, bets, today);
    if (p.state !== 'active') continue;
    for (const b of p.bets) out.set(b.id, [...(out.get(b.id) ?? []), m]);
  }
  return out;
}

/** The bankroll entry a claim inserts: the reward, at the mission's book, as its money type. */
export function claimEntry(m: Pick<Mission, 'book' | 'task' | 'rewardAmount' | 'rewardMoney'>, date: string): EntryInput {
  return { money: m.rewardMoney, direction: 'in', amount: m.rewardAmount, book: m.book, date, note: `Mission: ${m.task}`.slice(0, 200), expiry: null };
}

/** "R$ 60,00 of R$ 100,00" or "2 of 5 bets". */
export function progressText(m: Pick<Mission, 'targetKind' | 'target'>, p: Pick<MissionProgress, 'value'>): string {
  if (m.targetKind === 'bets') return `${p.value} of ${m.target} ${m.target === 1 ? 'bet' : 'bets'}`;
  return `${formatMoney(p.value)} of ${formatMoney(m.target)}`;
}

/** The conditions in words ("Basketball · odds 1.5 or more · solo bets"); "" when there are none. */
export function conditionsText(m: Pick<Mission, 'sport' | 'minOdds' | 'betType' | 'noCashOut' | 'minStake' | 'minLegs' | 'minLegOdds'>): string {
  return [
    m.sport,
    m.minOdds != null ? `odds ${m.minOdds} or more` : '',
    m.minStake != null ? `${formatMoney(m.minStake)} or more a bet` : '',
    m.minLegs != null ? `${m.minLegs}+ selections` : '',
    m.minLegOdds != null ? `each ${m.minLegOdds} or more` : '',
    m.betType ? `${m.betType} bets` : '',
    m.noCashOut ? 'no cash-outs' : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
