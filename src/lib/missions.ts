// BT-76: missions. A bookmaker sets a task ("bet R$ 100 on NBA for a R$ 20 bonus"); a mission tracks how far along it
// is from the bets already logged, and its reward goes into the bankroll once, when claimed.
//
// A bet counts by itself when it is in the money the mission counts (`counts`, BT-300: real unless told), at its book, placed from the start to the end date (both
// included; BT-310: each with an hour of its own, or the whole day), not void, and meets every condition set (`matchesMission`, each one's words in `conditionsText`). Bookmaker
// rules are often odd, so any bet can be added to or taken off a mission by hand: `added` and `removed` are bet ids,
// and the hand always wins over the rule.
// BT-312: a hypothetical mission (`counts`) is the other way round: only bets made for it count (`madeFor`), never one by the
// rule alone, and the rule says which of those fit (`notCounting`: the others). Those bets are out of the log: src/lib/missionLog.ts.

import { normalize } from './autocomplete';
import type { EntryInput, MoneyEntry } from './bankroll';
import { addDays, DAY_START_HOUR, formatDate, formatGameDay, isValidISODate, localMoment } from './dates';
import { leagueMark } from './league';
import { readBuild, type MissionBuild } from './missionBuild';
import { formatMoney, formatOdds, ownProfit, ownStake, profitMoney } from './money';
import { situationOf } from './situation';
import { BET_TYPES, MONEY, SITUATIONS, type Bet, type BetType, type Money, type Situation } from './types';
import { isVoid } from './voidLegs';
import { legsGames, watchKey } from './watched';

export const TARGET_KINDS = ['stake', 'bets', 'won', 'streak', 'deposit', 'loss-back'] as const;
/** stake: an amount staked in all; bets: a number of bets; won: how many of them won (BT-302);
 * streak: days in a row with one (BT-303); deposit: real money he put into the book, no bet at all (BT-304);
 * loss-back: no target: part of what he lost on them comes back when it ends (BT-305). */
export type TargetKind = (typeof TARGET_KINDS)[number];

/** BT-300: which bets count by their money. BT-312: a hypothetical one only on a mission that is itself in H$. */
export const MISSION_COUNTS = ['real', 'bonus', 'both', 'hypothetical'] as const;
export type MissionCounts = (typeof MISSION_COUNTS)[number];
export const COUNTS_LABEL: Record<MissionCounts, string> = { real: 'Real money', bonus: 'Bonus money', both: 'Real and bonus', hypothetical: 'Hypothetical (H$)' };
/** Can a bet in this money count toward the mission? */
export const countsMoney = (m: Pick<Mission, 'counts'>, money: Money): boolean => (m.counts === 'both' ? money !== 'hypothetical' : m.counts === money);

/** BT-311: a bonus that can only be played on one game, on its date, and only live or only pregame ("" = either). */
export interface OnlyOn {
  game: string;
  date: string;
  situation: Situation | '';
}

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
  /** BT-310: "HH:MM" on the owner's clock, on those dates; null = the whole day (every mission from before). */
  startTime: string | null;
  endTime: string | null;
  /** On a loss-back mission: 0 until it is claimed, then what was claimed. */
  rewardAmount: number;
  rewardMoney: Money;
  /** BT-354: on a hypothetical mission: that H$ reward is hypothetical bonus, not H$ cash; missing = cash, as on every one from before. */
  hypoBonus?: boolean;
  /** BT-305, on a loss-back mission only: the percentage of the loss that comes back, and at most how much (null = no limit). */
  backPct: number | null;
  backUpTo: number | null;
  /** BT-311: what the reward can be played on, for one in bonus money; null = anything. */
  only: OnlyOn | null;
  /** BT-311: the bonus bets it was played with (ids; one that is gone is simply not found). */
  bonusBets: string[];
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

/** An hour as it is kept: "HH:MM", null when there is none; undefined when it is no hour. */
const hourOf = (v: unknown): string | null | undefined => (v == null || v === '' ? null : typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : undefined);

type Dates = Pick<Mission, 'startDate' | 'endDate' | 'startTime' | 'endTime'>;

/** The app's day a date's hour is on: 02:00 is still the day before's (BT-43). */
const dayAt = (date: string, time: string | null) => (time && Number(time.slice(0, 2)) < DAY_START_HOUR ? addDays(date, -1) : date);
const firstDay = (m: Dates) => dayAt(m.startDate, m.startTime);
const lastDay = (m: Dates) => dayAt(m.endDate, m.endTime);
/** The moment it starts and the moment it is due, as `localMoment` writes them; null = no hour. */
const startOf = (m: Dates) => (m.startTime ? `${m.startDate} ${m.startTime}` : null);
const dueOf = (m: Dates) => (m.endTime ? `${m.endDate} ${m.endTime}` : null);

/** When something was saved, on the owner's clock; a bet not saved yet is saved now. */
const savedAt = (createdAt: string | undefined): string | null => {
  const t = createdAt ? Date.parse(createdAt) : Date.now();
  return Number.isNaN(t) ? null : localMoment(t);
};

/**
 * BT-310: on the day it starts, what was saved before its hour is before it; on the day it is due, what was saved from its
 * hour on is after it. The days in between are whole, and so is a day with no hour. A deposit goes by the same.
 */
function beforeStart(m: Dates, date: string, createdAt: string | undefined): boolean {
  const from = startOf(m);
  if (!from || date !== firstDay(m)) return date < firstDay(m);
  return (savedAt(createdAt) ?? from) < from;
}
function afterEnd(m: Dates, date: string, createdAt: string | undefined): boolean {
  const due = dueOf(m);
  if (!due || date !== lastDay(m)) return date > lastDay(m);
  return (savedAt(createdAt) ?? '') >= due;
}

/** BT-311: as sent, stored or in a file: null = no limit; a text = what is wrong with it. */
export function readOnlyOn(raw: unknown): OnlyOn | null | string {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const game = str(r.game).slice(0, 100);
  const date = str(r.date);
  if (!game) return date ? 'Say which game the bonus is for, or take its date off' : null;
  if (!isValidISODate(date)) return 'The game the bonus is for needs its date';
  const situation = (r.situation ?? '') as Situation | '';
  if (situation && !SITUATIONS.includes(situation)) return 'The bonus must be for live or pregame bets, or either';
  return { game, date, situation };
}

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
  if (!MISSION_COUNTS.includes(counts)) return { ok: false, error: 'The bets that count must be real money, bonus money, both or hypothetical' };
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
  const startTime = hourOf(r.startTime);
  const endTime = hourOf(r.endTime);
  if (startTime === undefined || endTime === undefined) return { ok: false, error: 'The hours must be like 18:00' };
  const dates = { startDate, endDate, startTime, endTime };
  if (lastDay(dates) < firstDay(dates) || (startTime && endTime && dueOf(dates)! <= startOf(dates)!)) return { ok: false, error: 'The end is before the start' };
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
  // BT-312: a rehearsal pays in H$
  const rewardMoney = (counts === 'hypothetical' ? 'hypothetical' : (r.rewardMoney ?? 'bonus')) as Money;
  if (!MONEY.includes(rewardMoney)) return { ok: false, error: 'Reward must be real, bonus or hypothetical money' };
  const hypoBonus = counts === 'hypothetical' && r.hypoBonus === true;
  const only = rewardMoney === 'bonus' || hypoBonus ? readOnlyOn(r.only) : null;
  if (typeof only === 'string') return { ok: false, error: only };
  const removed = ids(r.removed);
  const added = ids(r.added).filter((id) => !removed.includes(id));
  return {
    ok: true,
    value: { book, counts, task, targetKind, target: isAmount(targetKind) ? round2(target) : target, sport: str(r.sport), league: leagueMark(r.league).league ?? '', minOdds, betType, noCashOut: r.noCashOut === true, minStake, minLegs, minLegOdds, situation, market: str(r.market), game, gameDate, startDate, endDate, startTime, endTime, rewardAmount: round2(rewardAmount), rewardMoney, ...(hypoBonus ? { hypoBonus } : {}), backPct, backUpTo, only, bonusBets: ids(r.bonusBets), added, removed, claimEntryId, build: readBuild(r.build) },
  };
}

type MatchBet = Bet;
type Conditions = 'counts' | 'sport' | 'league' | 'minOdds' | 'betType' | 'noCashOut' | 'minStake' | 'minLegs' | 'minLegOdds' | 'situation' | 'market' | 'game' | 'gameDate';
type Rule = Pick<Mission, 'book' | keyof Dates | Conditions>;
/** What a bet is as a whole, which the bet alone does not say; left out: the bet is all there is. */
export interface WholeBet {
  /** BT-297: a split shot's parts added up. */
  stake?: number;
  /** BT-299: with the rest of its dutch, or by its chain's first bet. */
  situation?: Situation;
}

/** Every selection of a bet is on one game, however its teams are typed; one that names two games is not. */
export function onGame(m: Pick<Mission, 'game' | 'gameDate'>, b: MatchBet): boolean {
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
  if (!countsMoney(m, b.money)) yield 'in money it does not count';
  if (b.result === 'void') yield 'void';
  if (m.noCashOut && b.result === 'cash-out') yield 'cashed out';
  if (normalize(b.book) !== normalize(m.book)) yield 'at another book';
  if (beforeStart(m, b.placedDate, b.createdAt)) yield 'placed before it starts';
  if (afterEnd(m, b.placedDate, b.createdAt)) yield 'placed after it ends';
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

const oldestFirst = (a: MatchBet, b: MatchBet) => (a.placedDate < b.placedDate ? -1 : a.placedDate > b.placedDate ? 1 : 0);

/** BT-312: the bets made for a hypothetical mission: its source says so, or one of the log put on it by hand. */
const madeFor = <B extends MatchBet>(m: Mission, bets: B[]): B[] =>
  bets.filter((b) => b.money === 'hypothetical' && ((b.source?.kind === 'mission' && b.source.mission === m.id) || m.added.includes(b.id)));

/** BT-312: the bets made for a hypothetical mission that break one of its conditions, with why; [] on every other mission. */
export function notCounting<B extends MatchBet>(m: Mission, bets: B[]): { bet: B; why: string[] }[] {
  if (m.counts !== 'hypothetical') return [];
  const whole = wholeBets(m, bets);
  return madeFor(m, bets)
    .map((bet) => ({ bet, why: missReasons(m, bet, whole(bet)) }))
    .filter((x) => x.why.length)
    .sort((a, b) => oldestFirst(a.bet, b.bet));
}

/** The bets that count: the rule's, minus those taken off by hand, plus those added by hand. Oldest first. */
export function missionBets<B extends MatchBet>(m: Mission, bets: B[]): B[] {
  const whole = wholeBets(m, bets);
  if (m.counts === 'hypothetical') return madeFor(m, bets).filter((b) => matchesMission(m, b, whole(b))).sort(oldestFirst);
  const added = new Set(m.added);
  const removed = new Set(m.removed);
  return bets
    // a part of a split shot follows what was done by hand with the bet it was
    .filter((b) => !removed.has(b.id) && (added.has(b.id) || (!removed.has(b.splitFrom?.bet ?? '') && (added.has(b.splitFrom?.bet ?? '') || matchesMission(m, b, whole(b))))))
    .sort(oldestFirst);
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
  /** Days until the end date: 0 = ends today (over already or not, see `over`), negative = over. */
  daysLeft: number;
  /** The start is still ahead. */
  notStarted: boolean;
  /** BT-310: the end is behind: the due hour, or the whole end date. */
  over: boolean;
  /** BT-310: minutes to the hour it starts at or is due at, on that day only; null on any other day, and with no hour. */
  startsIn: number | null;
  endsIn: number | null;
  /** BT-303: the run the bar shows ended yesterday, and no bet of today carries it on yet. */
  keepToday: boolean;
  /** BT-305: a loss-back mission's money; null on every other one. */
  back: LossBack | null;
}

export interface LossBack {
  /** What the counting bets already settled made: real money, H$ on a hypothetical mission. */
  net: number;
  /** The reward that net gives: 0 when he is not down. */
  pays: number;
  /** Counting bets still to settle. */
  pending: number;
}

/** BT-305: by what the book paid, whatever covered a cash-out since (BT-344). `pays` = the percentage of the net loss, at most `backUpTo`. */
export function lossBackOf(m: Pick<Mission, 'backPct' | 'backUpTo'>, mine: MatchBet[]): LossBack {
  const net = round2(mine.reduce((s, b) => s + (b.result === 'pending' ? 0 : ownProfit({ ...b, covered: undefined, gave: undefined })), 0));
  return { net, pays: round2(Math.min((Math.max(0, -net) * (m.backPct ?? 0)) / 100, m.backUpTo ?? Infinity)), pending: betCount(mine.filter((b) => b.result === 'pending')) };
}

const minutesBetween = (from: string, to: string) => {
  const at = (moment: string) => Number(moment.slice(11, 13)) * 60 + Number(moment.slice(14, 16));
  return daysBetween(from.slice(0, 10), to.slice(0, 10)) * 1440 + at(to) - at(from);
};

/** Where the clock stands in a mission's dates: `today` is the app's day, `now` the moment on the owner's clock. */
function clockOf(m: Dates, today: string, now: string): Pick<MissionProgress, 'daysLeft' | 'notStarted' | 'over' | 'startsIn' | 'endsIn'> {
  const [start, due] = [startOf(m), dueOf(m)];
  const notStarted = start ? now < start : today < m.startDate;
  const over = due ? now >= due : today > m.endDate;
  const startsIn = start && notStarted && (now.startsWith(m.startDate) || today === firstDay(m)) ? minutesBetween(now, start) : null;
  const endsIn = due && !over && (now.startsWith(m.endDate) || today === lastDay(m)) ? minutesBetween(now, due) : null;
  const days = daysBetween(today, m.endDate);
  // past 02:00 of its last date the app's day is still the one before: it is over, never "1 day left"
  return { daysLeft: endsIn != null ? 0 : due && over ? Math.min(0, days) : days, notStarted, over, startsIn, endsIn };
}

/**
 * The last start or due hour that is behind ("" = none): given as `now` it says who is on and who is over just as the
 * minute itself does, and it changes only when one of them turns.
 */
export const lastTurn = (missions: Dates[], now: string): string => missions.flatMap((m) => [startOf(m), dueOf(m)]).reduce<string>((last, x) => (x && x <= now && x > last ? x : last), '');

/** Where a loss-back mission stands: worked out once it is over and nothing on it is pending. */
function lossBackState(m: Mission, back: LossBack, over: boolean): MissionState {
  if (m.claimEntryId) return 'claimed';
  if (!over) return 'active';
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
  return entries.filter((e) => e.money === 'real' && e.direction === 'in' && !claims.has(e.id) && !e.mission && !e.note.startsWith(CLAIM_NOTE));
}

/** What went into the mission's book inside its dates (and hours). */
const depositedOf = (m: Mission, deposits: MoneyEntry[]) =>
  round2(deposits.filter((e) => normalize(e.book) === normalize(m.book) && !beforeStart(m, e.date, e.createdAt) && !afterEnd(m, e.date, e.createdAt)).reduce((s, e) => s + e.amount, 0));

/**
 * BT-303: the longest run of days, inside the mission's dates, with a counting bet placed on each. `open`: a run that
 * long goes up to yesterday, with nothing on today.
 */
function streakOf(m: Dates, mine: MatchBet[], today: string): { days: number; open: boolean } {
  const days = [...new Set(mine.map((b) => b.placedDate))].filter((d) => d >= firstDay(m) && d <= lastDay(m)).sort();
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

/** `deposits`: what `ownDeposits` gives; only a deposit mission reads it. `now`: `localMoment()`; only one with an hour reads it. */
export function missionProgress<B extends MatchBet>(m: Mission, bets: B[], today: string, deposits: MoneyEntry[] = [], now: string = localMoment()): MissionProgress<B> {
  const mine = m.targetKind === 'deposit' ? [] : missionBets(m, bets);
  const clock = clockOf(m, today, now);
  if (m.targetKind === 'loss-back') {
    const back = lossBackOf(m, mine);
    return { bets: mine, value: back.net, left: 0, ratio: 0, state: lossBackState(m, back, clock.over), ...clock, keepToday: false, back };
  }
  const streak = streakOf(m, mine, today);
  const value = m.targetKind === 'deposit' ? depositedOf(m, deposits) : m.targetKind === 'streak' ? streak.days : valueOf(m.targetKind, mine);
  const met = value >= m.target;
  const state: MissionState = m.claimEntryId ? 'claimed' : met ? 'done' : clock.over ? 'expired' : 'active';
  return {
    bets: mine,
    value,
    left: met ? 0 : round2(m.target - value),
    ratio: Math.min(1, value / m.target),
    state,
    ...clock,
    keepToday: state === 'active' && m.targetKind === 'streak' && streak.open,
    back: null,
  };
}

/** "5 h" (whole hours), "40 min" under one. */
const spanText = (minutes: number) => (minutes >= 60 ? `${Math.floor(minutes / 60)} h` : `${minutes} min`);

/** BT-310: "due Fri 02 Jan · 18:00"; "" when it is due on no hour. */
export const dueText = (m: Pick<Mission, 'endDate' | 'endTime'>, today: string): string => (m.endTime ? `due ${formatGameDay(m.endDate, today).replace(/ (\d) /, ' 0$1 ')} · ${m.endTime}` : '');

/** "3 days left", "ends today", "5 h left", "ended 2 days ago", "starts in 4 days". */
export function timeLeftText(p: Pick<MissionProgress, 'daysLeft' | 'notStarted' | 'over' | 'startsIn' | 'endsIn'>, m: Pick<Mission, 'startDate'>, today: string): string {
  if (p.notStarted) {
    if (p.startsIn != null) return `starts in ${spanText(p.startsIn)}`;
    const n = daysBetween(today, m.startDate);
    return n === 1 ? 'starts tomorrow' : `starts in ${n} days`;
  }
  if (p.daysLeft < 0) return p.daysLeft === -1 ? 'ended yesterday' : `ended ${-p.daysLeft} days ago`;
  if (p.over) return 'ended today';
  if (p.endsIn != null) return `${spanText(p.endsIn)} left`;
  if (p.daysLeft === 0) return 'ends today';
  return p.daysLeft === 1 ? '1 day left' : `${p.daysLeft} days left`;
}

/** A mission is "close to its end" from this many days before its end date. */
export const ENDING_SOON_DAYS = 2;

/** Active missions already running whose end is near and whose target is not met (a loss-back has none). Soonest first. */
export function endingSoon(missions: Mission[], bets: MatchBet[], today: string, entries: MoneyEntry[] = [], within = ENDING_SOON_DAYS, now: string = localMoment()): { mission: Mission; progress: MissionProgress }[] {
  const deposits = ownDeposits(entries, missions);
  return missions
    .filter((m) => m.targetKind !== 'loss-back')
    .map((mission) => ({ mission, progress: missionProgress(mission, bets, today, deposits, now) }))
    .filter((x) => x.progress.state === 'active' && !x.progress.notStarted && x.progress.daysLeft <= within)
    .sort((a, b) => byDue(a.progress, b.progress));
}

/** The nearest end first; on the same day, the ones due at an hour before those with the whole day. */
export const byDue = (a: Pick<MissionProgress, 'daysLeft' | 'endsIn'>, b: Pick<MissionProgress, 'daysLeft' | 'endsIn'>): number => a.daysLeft - b.daysLeft || (a.endsIn ?? 1e6) - (b.endsIn ?? 1e6);

/** Bet id → the ACTIVE missions it counts toward (the Bets table's mark). */
export function missionMarks(missions: Mission[], bets: MatchBet[], today: string, now: string = localMoment()): Map<string, Mission[]> {
  const out = new Map<string, Mission[]>();
  for (const m of missions) {
    const p = missionProgress(m, bets, today, [], now);
    if (p.state !== 'active') continue;
    for (const b of p.bets) out.set(b.id, [...(out.get(b.id) ?? []), m]);
  }
  return out;
}

/** BT-312: what "For mission…" offers a bet in this money: the active missions it can count for, the nearest end first; `keep`: the one it is on already. */
export const missionsFor = (missions: Mission[], bets: MatchBet[], money: Money, today: string, keep = '', now: string = localMoment()): Mission[] =>
  missions
    .filter((m) => m.targetKind !== 'deposit' && countsMoney(m, money) && (m.id === keep || missionProgress(m, bets, today, [], now).state === 'active'))
    .sort((a, b) => a.endDate.localeCompare(b.endDate) || a.createdAt.localeCompare(b.createdAt));

/** BT-311: "only on Brazil x Chile (05/01/2027), live". */
export const onlyText = (o: OnlyOn): string => `only on ${o.game} (${formatDate(o.date)})${o.situation ? `, ${o.situation}` : ''}`;

/** Is the reward a bonus: B$, or hypothetical bonus (BT-354)? */
export const paysBonus = (m: Pick<Mission, 'rewardMoney' | 'hypoBonus'>): boolean => m.rewardMoney === 'bonus' || !!m.hypoBonus;

/**
 * The bankroll entry a claim inserts: the reward, at the mission's book, as its money type. BT-311: one for a game only is
 * gone after that game's date; claimed later than that, it is dated then: he had it by the game.
 */
export function claimEntry(m: Pick<Mission, 'id' | 'book' | 'task' | 'rewardAmount' | 'rewardMoney' | 'hypoBonus' | 'only'>, date: string): EntryInput {
  const only = paysBonus(m) ? m.only : null;
  const limit = only ? ` · ${onlyText(only)}` : '';
  return { money: m.rewardMoney, ...(m.hypoBonus ? { hypoBonus: true } : {}), direction: 'in', amount: m.rewardAmount, book: m.book, date: only && only.date < date ? only.date : date, note: `${CLAIM_NOTE}${m.task}`.slice(0, 200 - limit.length).trimEnd() + limit, expiry: only?.date ?? null, mission: m.id };
}

/** What a mission's amounts are written in: B$ when only bonus bets count, H$ on a hypothetical one. */
export const amountMoney = (m: Pick<Mission, 'counts'>): Money => (m.counts === 'both' ? 'real' : m.counts);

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
  const logged = missions.filter((m) => m.counts !== 'hypothetical');
  if (logged.length < missions.length) return `${logged.length ? `${countsText(logged)} and the ` : ''}hypothetical bets made for them`;
  if (any('both') || (any('bonus') && any('real'))) return 'real-money and bonus-money bets';
  return any('bonus') ? 'bonus-money bets' : 'real-money bets';
}

/** The reward in words: an amount, or "10% of what you lose, up to R$ 50,00". */
export const rewardText = (m: Pick<Mission, 'rewardAmount' | 'rewardMoney' | 'hypoBonus' | 'backPct' | 'backUpTo'>): string =>
  m.backPct == null ? `${formatMoney(m.rewardAmount, m.rewardMoney)}${m.hypoBonus ? ' bonus' : ''}` : `${m.backPct}% of what you lose${m.hypoBonus ? ' in bonus' : ''}${m.backUpTo == null ? '' : `, up to ${formatMoney(m.backUpTo, m.rewardMoney)}`}`;

/** BT-305: "Net so far -R$ 100,00 · would pay B$ 10,00 now", and how it ended. */
export function lossBackText(m: Pick<Mission, 'rewardAmount' | 'rewardMoney' | 'hypoBonus' | 'counts'>, p: Pick<MissionProgress, 'state'> & { back: LossBack }): string {
  const { net, pays, pending } = p.back;
  const amount = (n: number) => `${formatMoney(n, m.rewardMoney)}${m.hypoBonus ? ' bonus' : ''}`;
  const so = `Net${p.state === 'active' || p.state === 'waiting' ? ' so far' : ''} ${formatMoney(net, profitMoney(amountMoney(m)), true)}`;
  if (p.state === 'claimed') return `${so} · paid ${amount(m.rewardAmount)}`;
  if (p.state === 'done') return `${so} · pays ${amount(pays)}`;
  if (p.state === 'nothing') return `${so} · nothing to claim`;
  return `${so} · would pay ${amount(pays)} now${pending ? ` · ${pending} pending` : ''}`;
}

/** The conditions in words ("Basketball · odds 1.5 or more · solo bets"); "" when there are none. */
export function conditionsText(m: Pick<Mission, Conditions>): string {
  return [
    m.counts === 'bonus' ? 'bonus-money bets' : m.counts === 'both' ? 'real-money and bonus-money bets' : m.counts === 'hypothetical' ? 'hypothetical bets made for it' : '',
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
