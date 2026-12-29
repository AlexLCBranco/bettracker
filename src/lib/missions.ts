// BT-76: missions. A bookmaker sets a task ("bet R$ 100 on NBA for a R$ 20 bonus"); a mission tracks how far along it
// is from the bets already logged, and its reward goes into the bankroll once, when claimed.
//
// A bet counts by itself when it is in the money the mission counts (`counts`, BT-300: real unless told), at its book, placed from the start to the end date (both
// included), not void, and meets every condition set (`matchesMission`, each one's words in `conditionsText`). Bookmaker
// rules are often odd, so any bet can be added to or taken off a mission by hand: `added` and `removed` are bet ids,
// and the hand always wins over the rule.

import { normalize } from './autocomplete';
import type { EntryInput, MoneyEntry } from './bankroll';
import { formatDate, isValidISODate } from './dates';
import { leagueMark } from './league';
import { readBuild, type MissionBuild } from './missionBuild';
import { formatMoney, formatOdds, ownProfit, ownStake } from './money';
import { situationOf } from './situation';
import { BET_TYPES, MONEY, SITUATIONS, type Bet, type BetType, type Money, type Situation } from './types';
import { isVoid } from './voidLegs';
import { legsGames, watchKey } from './watched';

export const TARGET_KINDS = ['stake', 'bets', 'won', 'streak', 'deposit', 'loss-back'] as const;
/** stake: an amount staked in all; bets: a number of bets; won: how many of them won (BT-302);
 * streak: days in a row with one (BT-303); deposit: real money he put into the book, no bet at all (BT-304);
 * loss-back: no target: part of what he lost on them comes back when it ends (BT-305). */
export type TargetKind = (typeof TARGET_KINDS)[number];

/** BT-300: which bets count by their money. Never a hypothetical one. */
export const MISSION_COUNTS = ['real', 'bonus', 'both'] as const;
export type MissionCounts = (typeof MISSION_COUNTS)[number];
export const COUNTS_LABEL: Record<MissionCounts, string> = { real: 'Real money', bonus: 'Bonus money', both: 'Real and bonus' };

export interface Mission {
  id: string;
  book: string;
  counts: MissionCounts;
  /** What to do, in the owner's own words. */
  task: string;
  targetKind: TargetKind;
  target: number;
  /** Conditions, each optional: "" / null = none. */
  sport: string;
  /** BT-301: every selection in this league. */
  league: string;
  minOdds: number | null;
  betType: BetType | null;
  /** BT-296: a cashed-out bet does not count (false on every mission from before). */
  noCashOut: boolean;
  /** BT-297: a bet under this stake does not count. */
  minStake: number | null;
  /** BT-298: at least this many selections not void, and each of those at these odds or more. */
  minLegs: number | null;
  minLegOdds: number | null;
  /** BT-299: only live or only pregame bets ("" = any), as src/lib/situation.ts says it of the whole bet. */
  situation: Situation | '';
  /** BT-299: every selection on this market; every one on this game, on this date ("" = whatever its date). */
  market: string;
  game: string;
  gameDate: string;
  startDate: string;
  endDate: string;
  /** On a loss-back mission: 0 until it is claimed, then what was claimed. */
  rewardAmount: number;
  rewardMoney: Money;
  /** BT-305, on a loss-back mission only: the percentage of the loss that comes back, and at most how much (null = no limit). */
  backPct: number | null;
  backUpTo: number | null;
  /** Bet ids put on / taken off by hand. */
  added: string[];
  removed: string[];
  /** The money entry the claim inserted; null = not claimed. */
  claimEntryId: string | null;
  /** BT-306: the picks in its system builder, and the systems logged; null = never built. */
  build: MissionBuild | null;
  createdAt: string;
  updatedAt: string;
}

export type MissionInput = Omit<Mission, 'id' | 'createdAt' | 'updatedAt'>;

export const MISSION_STATES = ['active', 'waiting', 'done', 'claimed', 'nothing', 'expired'] as const;
export type MissionState = (typeof MISSION_STATES)[number];
export const STATE_LABEL: Record<MissionState, string> = { active: 'Active', waiting: 'Waiting for results', done: 'Done', claimed: 'Claimed', nothing: 'Nothing to claim', expired: 'Expired' };

const ID = /^[A-Za-z0-9_-]{1,100}$/;
const round2 = (n: number) => Math.round(n * 100) / 100;
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const ids = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && ID.test(x)))] : []);

export type ValidatedMission = { ok: true; value: MissionInput } | { ok: false; error: string };

/** BT-304: a deposit mission has no bets, so nothing that says which ones count is kept on it. */
function withoutBets(r: Record<string, unknown>): Record<string, unknown> {
  const out = { ...r };
  for (const k of ['counts', 'sport', 'league', 'minOdds', 'betType', 'noCashOut', 'minStake', 'minLegs', 'minLegOdds', 'situation', 'market', 'game', 'gameDate', 'added', 'removed']) delete out[k];
  return out;
}

/** The targets that are amounts of money; the others are whole numbers. */
const isAmount = (k: TargetKind) => k === 'stake' || k === 'deposit';

export function validateMission(raw: unknown): ValidatedMission {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Mission must be an object' };
  const r = (raw as { targetKind?: unknown }).targetKind === 'deposit' ? withoutBets(raw as Record<string, unknown>) : (raw as Record<string, unknown>);
  const book = str(r.book);
  if (!book) return { ok: false, error: 'A mission needs a book' };
  const task = str(r.task).slice(0, 200);
  if (!task) return { ok: false, error: 'Say what the mission asks for' };
  const counts = (r.counts ?? 'real') as MissionCounts;
  if (!MISSION_COUNTS.includes(counts)) return { ok: false, error: 'The bets that count must be real money, bonus money or both' };
  const targetKind = (r.targetKind ?? 'stake') as TargetKind;
  if (!TARGET_KINDS.includes(targetKind)) return { ok: false, error: 'Target must be an amount staked, a number of bets, a number of bets won, a number of days in a row, an amount deposited or a loss-back' };
  const lossBack = targetKind === 'loss-back';
  const target = lossBack ? 0 : num(r.target);
  if (target == null || (!lossBack && target <= 0)) return { ok: false, error: 'Target must be a number above 0' };
  if (!isAmount(targetKind) && !Number.isInteger(target)) return { ok: false, error: `A number of ${targetKind === 'streak' ? 'days' : 'bets'} must be a whole number` };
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
  const situation = (r.situation ?? '') as Situation | '';
  if (situation && !SITUATIONS.includes(situation)) return { ok: false, error: 'Situation must be pregame or live' };
  const game = str(r.game);
  const gameDate = str(r.gameDate);
  if (gameDate && !isValidISODate(gameDate)) return { ok: false, error: 'The game date must be a valid date' };
  if (gameDate && !game) return { ok: false, error: 'Say which game, or take the game date off' };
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
  const claimEntryId = typeof r.claimEntryId === 'string' && ID.test(r.claimEntryId) ? r.claimEntryId : null;
  let backPct: number | null = null;
  let backUpTo: number | null = null;
  if (lossBack) {
    backPct = num(r.backPct);
    if (backPct == null || backPct <= 0 || backPct > 100) return { ok: false, error: 'Back % must be a number above 0, up to 100' };
    if (r.backUpTo != null && r.backUpTo !== '') {
      backUpTo = num(r.backUpTo);
      if (backUpTo == null || backUpTo <= 0) return { ok: false, error: 'Up to must be a number above 0' };
      backUpTo = round2(backUpTo);
    }
  }
  const rewardAmount = lossBack ? (claimEntryId ? (num(r.rewardAmount) ?? 0) : 0) : num(r.rewardAmount);
  if (rewardAmount == null || (!lossBack && rewardAmount <= 0)) return { ok: false, error: 'Reward must be a number above 0' };
  const rewardMoney = (r.rewardMoney ?? 'bonus') as Money;
  if (!MONEY.includes(rewardMoney)) return { ok: false, error: 'Reward must be real, bonus or hypothetical money' };
  const removed = ids(r.removed);
  const added = ids(r.added).filter((id) => !removed.includes(id));
  return {
    ok: true,
    value: { book, counts, task, targetKind, target: isAmount(targetKind) ? round2(target) : target, sport: str(r.sport), league: leagueMark(r.league).league ?? '', minOdds, betType, noCashOut: r.noCashOut === true, minStake, minLegs, minLegOdds, situation, market: str(r.market), game, gameDate, startDate, endDate, rewardAmount: round2(rewardAmount), rewardMoney, backPct, backUpTo, added, removed, claimEntryId, build: readBuild(r.build) },
  };
}

type MatchBet = Bet;
type Conditions = 'counts' | 'sport' | 'league' | 'minOdds' | 'betType' | 'noCashOut' | 'minStake' | 'minLegs' | 'minLegOdds' | 'situation' | 'market' | 'game' | 'gameDate';
type Rule = Pick<Mission, 'book' | 'startDate' | 'endDate' | Conditions>;
/** What a bet is as a whole, which the bet alone does not say; left out: the bet is all there is. */
export interface WholeBet {
  /** BT-297: a split shot's parts added up. */
  stake?: number;
  /** BT-299: with the rest of its dutch, or by its chain's first bet. */
  situation?: Situation;
}

/** Every selection of a bet is on one game, however its teams are typed; one that names two games is not. */
function onGame(m: Pick<Mission, 'game' | 'gameDate'>, b: MatchBet): boolean {
  const date = b.gameDate || b.placedDate;
  return b.legs.length > 0 && b.legs.every((l) => {
    const games = legsGames([l], date);
    return games.length === 1 && games[0]!.key === watchKey(m.game, l.sport, m.gameDate || date);
  });
}

/**
 * THE rule (no hand changes): each condition this bet does not meet, in a few words that also read after a count ("3 of 8
 * under odds 3.00"). None = it counts. One at a time, so `matchesMission` stops at the first.
 */
function* misses(m: Rule, b: MatchBet, whole: WholeBet): Generator<string> {
  if (b.money === 'hypothetical' || (m.counts !== 'both' && b.money !== m.counts)) yield 'in money it does not count';
  if (b.result === 'void') yield 'void';
  if (m.noCashOut && b.result === 'cash-out') yield 'cashed out';
  if (normalize(b.book) !== normalize(m.book)) yield 'at another book';
  if (b.placedDate < m.startDate) yield 'placed before it starts';
  if (b.placedDate > m.endDate) yield 'placed after it ends';
  if (m.minOdds != null && b.odds < m.minOdds) yield `under odds ${formatOdds(m.minOdds)}`;
  if (m.minStake != null && (whole.stake ?? b.stake) < m.minStake) yield `with a stake under ${formatMoney(m.minStake, amountMoney(m))}`;
  const live = b.legs.filter((l) => !isVoid(l));
  if (m.minLegs != null && live.length < m.minLegs) yield `under ${m.minLegs} selections`;
  // a selection with no odds typed is not known to be at them
  if (m.minLegOdds != null && !(live.length > 0 && live.every((l) => ((b.type === 'solo' ? b.odds : l.odds) ?? 0) >= m.minLegOdds!))) yield `with a selection under ${formatOdds(m.minLegOdds)}`;
  if (m.betType && b.type !== m.betType) yield `not ${m.betType}`;
  const all = (ok: (l: MatchBet['legs'][number]) => boolean) => b.legs.length > 0 && b.legs.every(ok);
  if (m.sport && !all((l) => normalize(l.sport) === normalize(m.sport))) yield `not all ${m.sport}`;
  if (m.league && !all((l) => normalize(l.league ?? '') === normalize(m.league))) yield `not all in ${m.league}`;
  if (m.situation && (whole.situation ?? b.situation) !== m.situation) yield `not ${m.situation}`;
  if (m.market && !all((l) => normalize(l.market) === normalize(m.market))) yield `not all on ${m.market}`;
  if (m.game && !onGame(m, b)) yield `not all on ${m.game}`;
}

/** The rule alone (no hand changes): does this bet count toward the mission? */
export const matchesMission = (m: Rule, b: MatchBet, whole: WholeBet = {}): boolean => !!misses(m, b, whole).next().done;
/** BT-306: every reason it does not; [] = it counts. */
export const missReasons = (m: Rule, b: MatchBet, whole: WholeBet = {}): string[] => [...misses(m, b, whole)];

/** Each bet as a whole, among all the bets. */
function wholeBets(m: Rule, bets: MatchBet[]): (b: MatchBet) => WholeBet {
  const parts = new Map<string, number>();
  for (const b of bets) if (b.splitFrom) parts.set(b.splitFrom.bet, round2((parts.get(b.splitFrom.bet) ?? 0) + b.stake));
  const situation = m.situation ? situationOf(bets) : null;
  return (b) => ({ stake: b.splitFrom ? parts.get(b.splitFrom.bet) : undefined, situation: situation?.(b) });
}

/** The bets that count: the rule's, minus those taken off by hand, plus those added by hand. Oldest first. */
export function missionBets<B extends MatchBet>(m: Mission, bets: B[]): B[] {
  const added = new Set(m.added);
  const removed = new Set(m.removed);
  const whole = wholeBets(m, bets);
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
  /** So far, in what the target counts: staked, bets, bets won, days in a row, deposited. */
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
  /** BT-303: the run the bar shows ended yesterday, and no bet of today carries it on yet. */
  keepToday: boolean;
  /** BT-305: a loss-back mission's money; null on every other one. */
  back: LossBack | null;
}

export interface LossBack {
  /** What the counting bets already settled made, real money. */
  net: number;
  /** The reward that net gives: 0 when he is not down. */
  pays: number;
  /** Counting bets still to settle. */
  pending: number;
}

/** BT-305: `pays` = the percentage of the net loss, at most `backUpTo`. */
export function lossBackOf(m: Pick<Mission, 'backPct' | 'backUpTo'>, mine: MatchBet[]): LossBack {
  const net = round2(mine.reduce((s, b) => s + (b.result === 'pending' ? 0 : ownProfit(b)), 0));
  return { net, pays: round2(Math.min((Math.max(0, -net) * (m.backPct ?? 0)) / 100, m.backUpTo ?? Infinity)), pending: betCount(mine.filter((b) => b.result === 'pending')) };
}

/** Where a loss-back mission stands: worked out once it is over and nothing on it is pending. */
function lossBackState(m: Mission, back: LossBack, today: string): MissionState {
  if (m.claimEntryId) return 'claimed';
  if (today <= m.endDate) return 'active';
  return back.pending ? 'waiting' : back.pays > 0 ? 'done' : 'nothing';
}

/** What a claim puts in the bankroll. */
export const rewardOf = (m: Pick<Mission, 'rewardAmount'>, p: Pick<MissionProgress, 'back' | 'state'>): number => (p.back && p.state !== 'claimed' ? p.back.pays : m.rewardAmount);

/** How many bets these are: the parts of a split shot are one. */
export const betCount = (bets: MatchBet[]) => new Set(bets.map((b) => b.splitFrom?.bet ?? b.id)).size;

/** How the note of a claim's entry starts: how one is known once its mission is deleted. */
const CLAIM_NOTE = 'Mission: ';

/** BT-304: the real money he put in himself, among the bankroll's entries: a claim is the one entry the app makes. */
export function ownDeposits(entries: MoneyEntry[], missions: Pick<Mission, 'claimEntryId'>[]): MoneyEntry[] {
  const claims = new Set(missions.map((m) => m.claimEntryId));
  return entries.filter((e) => e.money === 'real' && e.direction === 'in' && !claims.has(e.id) && !e.note.startsWith(CLAIM_NOTE));
}

/** What went into the mission's book inside its dates. */
const depositedOf = (m: Mission, deposits: MoneyEntry[]) =>
  round2(deposits.filter((e) => normalize(e.book) === normalize(m.book) && e.date >= m.startDate && e.date <= m.endDate).reduce((s, e) => s + e.amount, 0));

/**
 * BT-303: the longest run of days, inside the mission's dates, with a counting bet placed on each. `open`: a run that
 * long goes up to yesterday, with nothing on today.
 */
function streakOf(m: Pick<Mission, 'startDate' | 'endDate'>, mine: MatchBet[], today: string): { days: number; open: boolean } {
  const days = [...new Set(mine.map((b) => b.placedDate))].filter((d) => d >= m.startDate && d <= m.endDate).sort();
  let best = 0;
  let run = 0;
  let last = '';
  let toYesterday = 0;
  for (const d of days) {
    run = last && daysBetween(last, d) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    if (daysBetween(d, today) === 1) toYesterday = run;
    last = d;
  }
  return { days: best, open: toYesterday > 0 && toYesterday === best && !days.includes(today) };
}

/** What the counting bets add to the target. Won is a plain win only: no half win, no cash-out. */
function valueOf(kind: Exclude<TargetKind, 'streak' | 'deposit' | 'loss-back'>, mine: MatchBet[]): number {
  if (kind === 'bets') return betCount(mine);
  if (kind === 'won') return betCount(mine.filter((b) => b.result === 'won'));
  // BT-138: a dutch's win put on a ladder is not staked a second time
  return round2(mine.reduce((s, b) => s + ownStake(b), 0));
}

/** `deposits`: what `ownDeposits` gives; only a deposit mission reads it. */
export function missionProgress<B extends MatchBet>(m: Mission, bets: B[], today: string, deposits: MoneyEntry[] = []): MissionProgress<B> {
  const mine = m.targetKind === 'deposit' ? [] : missionBets(m, bets);
  const days = { daysLeft: daysBetween(today, m.endDate), notStarted: today < m.startDate };
  if (m.targetKind === 'loss-back') {
    const back = lossBackOf(m, mine);
    return { bets: mine, value: back.net, left: 0, ratio: 0, state: lossBackState(m, back, today), ...days, keepToday: false, back };
  }
  const streak = streakOf(m, mine, today);
  const value = m.targetKind === 'deposit' ? depositedOf(m, deposits) : m.targetKind === 'streak' ? streak.days : valueOf(m.targetKind, mine);
  const met = value >= m.target;
  const state: MissionState = m.claimEntryId ? 'claimed' : met ? 'done' : today > m.endDate ? 'expired' : 'active';
  return {
    bets: mine,
    value,
    left: met ? 0 : round2(m.target - value),
    ratio: Math.min(1, value / m.target),
    state,
    ...days,
    keepToday: state === 'active' && m.targetKind === 'streak' && streak.open,
    back: null,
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

/** Active missions already running whose end is near and whose target is not met (a loss-back has none). Soonest first. */
export function endingSoon(missions: Mission[], bets: MatchBet[], today: string, entries: MoneyEntry[] = [], within = ENDING_SOON_DAYS): { mission: Mission; progress: MissionProgress }[] {
  const deposits = ownDeposits(entries, missions);
  return missions
    .filter((m) => m.targetKind !== 'loss-back')
    .map((mission) => ({ mission, progress: missionProgress(mission, bets, today, deposits) }))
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
  return { money: m.rewardMoney, direction: 'in', amount: m.rewardAmount, book: m.book, date, note: `${CLAIM_NOTE}${m.task}`.slice(0, 200), expiry: null };
}

/** What a mission's amounts are written in: B$ when only bonus bets count. */
export const amountMoney = (m: Pick<Mission, 'counts'>): Money => (m.counts === 'bonus' ? 'bonus' : 'real');

/** "R$ 60,00 of R$ 100,00", "2 of 5 bets", "2 of 3 bets won", "2 of 3 days in a row" or "R$ 60,00 of R$ 100,00 deposited". */
export function progressText(m: Pick<Mission, 'targetKind' | 'target' | 'counts'>, p: Pick<MissionProgress, 'value'>): string {
  if (m.targetKind === 'streak') return `${p.value} of ${m.target} ${m.target === 1 ? 'day' : 'days'} in a row`;
  if (m.targetKind === 'bets' || m.targetKind === 'won') return `${p.value} of ${m.target} ${m.target === 1 ? 'bet' : 'bets'}${m.targetKind === 'won' ? ' won' : ''}`;
  return `${formatMoney(p.value, amountMoney(m))} of ${formatMoney(m.target, amountMoney(m))}${m.targetKind === 'deposit' ? ' deposited' : ''}`;
}

/** What fills these missions, for the page's own sentence: "real-money bets", "real-money bets and deposits". */
export function countsText(missions: (Pick<Mission, 'counts'> & { targetKind?: TargetKind })[]): string {
  const onBets = missions.filter((m) => m.targetKind !== 'deposit');
  if (onBets.length < missions.length) return onBets.length ? `${countsText(onBets)} and deposits` : 'deposits';
  const any = (c: MissionCounts) => missions.some((m) => m.counts === c);
  if (any('both') || (any('bonus') && any('real'))) return 'real-money and bonus-money bets';
  return any('bonus') ? 'bonus-money bets' : 'real-money bets';
}

/** The reward in words: an amount, or "10% of what you lose, up to R$ 50,00". */
export const rewardText = (m: Pick<Mission, 'rewardAmount' | 'rewardMoney' | 'backPct' | 'backUpTo'>): string =>
  m.backPct == null ? formatMoney(m.rewardAmount, m.rewardMoney) : `${m.backPct}% of what you lose${m.backUpTo == null ? '' : `, up to ${formatMoney(m.backUpTo, m.rewardMoney)}`}`;

/** BT-305: "Net so far -R$ 100,00 · would pay B$ 10,00 now", and how it ended. */
export function lossBackText(m: Pick<Mission, 'rewardAmount' | 'rewardMoney'>, p: Pick<MissionProgress, 'state'> & { back: LossBack }): string {
  const { net, pays, pending } = p.back;
  const amount = (n: number) => formatMoney(n, m.rewardMoney);
  const so = `Net${p.state === 'active' || p.state === 'waiting' ? ' so far' : ''} ${formatMoney(net, 'real', true)}`;
  if (p.state === 'claimed') return `${so} · paid ${amount(m.rewardAmount)}`;
  if (p.state === 'done') return `${so} · pays ${amount(pays)}`;
  if (p.state === 'nothing') return `${so} · nothing to claim`;
  return `${so} · would pay ${amount(pays)} now${pending ? ` · ${pending} pending` : ''}`;
}

/** The conditions in words ("Basketball · odds 1.5 or more · solo bets"); "" when there are none. */
export function conditionsText(m: Pick<Mission, Conditions>): string {
  return [
    m.counts === 'bonus' ? 'bonus-money bets' : m.counts === 'both' ? 'real-money and bonus-money bets' : '',
    m.sport,
    m.league,
    m.market,
    m.game && (m.gameDate ? `${m.game} (${formatDate(m.gameDate)})` : m.game),
    m.minOdds != null ? `odds ${m.minOdds} or more` : '',
    m.minStake != null ? `${formatMoney(m.minStake, amountMoney(m))} or more a bet` : '',
    m.minLegs != null ? `${m.minLegs}+ selections` : '',
    m.minLegOdds != null ? `each ${m.minLegOdds} or more` : '',
    m.situation ? `${m.situation} bets` : '',
    m.betType ? `${m.betType} bets` : '',
    m.noCashOut ? 'no cash-outs' : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
