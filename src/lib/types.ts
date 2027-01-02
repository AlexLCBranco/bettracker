// The data model. Dates are local calendar dates as "YYYY-MM-DD" strings: never Date objects, never UTC.

import type { BetSource, WinSource } from './betSource';
import type { GamePart } from './part';
import type { OvertimeMark } from './overtime';
import type { PictureCounts } from './pictures';

export const RESULTS = ['pending', 'won', 'lost', 'void', 'cash-out', 'half-won', 'half-lost'] as const;
export type Result = (typeof RESULTS)[number];

export const BET_TYPES = ['solo', 'combination'] as const;
export type BetType = (typeof BET_TYPES)[number];

export const SITUATIONS = ['pregame', 'live'] as const;

/**
 * BT-14: real money (R$) or hypothetical money (H$, "hypothetical dollars"): picks tracked but not placed.
 * BT-33: bonus money (B$), a book's bonus: a lost bonus bet costs no real money, a won one pays its winnings (never the
 * stake) as REAL money (src/lib/money.ts).
 */
export const MONEY = ['real', 'bonus', 'hypothetical'] as const;
export type Money = (typeof MONEY)[number];

export type Situation = (typeof SITUATIONS)[number];

export interface Leg {
  id: string;
  sport: string;
  game: string;
  market: string;
  selection: string;
  /** Leg odds; for a solo bet always equal to the bet's odds. */
  odds: number | null;
  result: Result;
  /** BT-27: what actually happened on this leg (a stat line "11", a score "111-112"); empty = not entered. */
  actual: string;
  /** BT-94: the part of the game this leg is on; missing = Full game. */
  part?: GamePart;
  /** BT-94: with part More, the time that was left, as typed; empty = not given. */
  timeLeft?: string;
  /** BT-207: what the player had when a bet on part of a game was placed, in the line's stat (src/lib/had.ts); missing / null = not given. */
  had?: number | null;
  /** BT-337: the score when a football bet on part of a match was placed, "1-0", home first (src/lib/footballScore.ts); BT-362: on any sport for a pick on a team, away first outside football; a solo's is here too; missing / null = not given. */
  scoreIn?: string | null;
  /** BT-281: with part More, the minutes the player had played when it was placed, as typed (src/lib/minutes.ts); a solo's is here too; missing / null = not given. */
  minIn?: number | null;
  /** BT-301: the league, as typed or filled in (src/lib/league.ts); missing = not given. */
  league?: string;
  /** BT-333: the kind of situation it was, a short tag of his own list (src/lib/spot.ts); a solo's is here too; missing = none. */
  spot?: string;
  /** BT-104: the game went to overtime: what it did to this leg (src/lib/overtime.ts); missing / null = no mark. */
  overtime?: OvertimeMark | null;
  /** The leg is a no brainer; missing = no. The bet's own mark follows its legs (src/lib/noBrainer.ts). */
  noBrainer?: boolean;
  /** BT-256: what became known of it after the game (src/lib/facts.ts); missing / null = nothing. */
  facts?: LegFacts | null;
}

/** BT-256: what is known of a leg after its game, beside its result. */
export interface LegFacts {
  /** A pregame moneyline won by an early lead (src/lib/earlyLead.ts); only on a leg that is won. */
  lead?: true;
  /** BT-257: the numbers behind it, from the box score, a line each (src/lib/extras.ts); [] = read, nothing to say; missing = not read. */
  box?: string[];
  /** BT-257: the box score's own number, as "What happened" says it ("26 pts"). */
  says?: string;
  /** BT-343: that number was corrected after it was read. */
  fixed?: true;
  /** BT-257: the number he typed and kept against that one: not asked about again. */
  kept?: number;
  /** BT-257: potential assists, typed by hand, never fetched. */
  pot?: number;
  /** BT-281: the player's minutes, from the box score (src/lib/minutes.ts). */
  min?: MinutesFact;
  /** BT-342: what he had when the bet was placed, as typed and as the box score had it then (src/lib/badInfo.ts); the leg's own `had` is the true number. */
  had?: HadFact;
  score?: ScoreFact;
  /** BT-342: marked WRONG INFO by hand, with his words for it ('' = none). */
  wrong?: string;
}

/** BT-362: the same of the score coming in, for a pick on a team: "48-52", away first. */
export interface ScoreFact {
  typed: string;
  box: string;
  at?: number;
  kept?: true;
}

export interface HadFact {
  /** What he believed. */
  typed: number;
  /** What the box score said when it was saved. */
  box: number;
  /** How many periods were over at that point of the game. */
  at?: number;
  /** "Keep 33": the box score can still come round to his number. BT-343: a correction he said no to. */
  kept?: true;
  /** BT-343: what the scorer corrected it to since (typed = box then: he had it right). */
  now?: number;
  /** BT-343: that correction would turn a settled bet round: `now` is only offered, the leg's `had` is still the old number. */
  offer?: true;
}

/** BT-281: missing = not known, so nothing is said. */
export interface MinutesFact {
  /** In the whole game. */
  game: number;
  /** On a "More" bet: before the bet, by the time it was saved. */
  in?: number;
  /** On a bet on a quarter, a half or overtime: in that part, after the bet. */
  after?: number;
  /** It was saved with that part already on: `after` is by the time it was saved. */
  est?: true;
  /** BT-290: seconds played when the bet was saved; null = read, and it says nothing of that. Missing = read before this was kept. */
  at?: number | null;
}

/** BT-289: each one optional. `left`: "Q2 4:10"; `box`: that was read from the box score, not typed. */
export interface LabelInjury {
  who?: string;
  left?: string;
  box?: true;
  words?: string;
}

export interface Bet {
  id: string;
  book: string;
  placedDate: string;
  gameDate: string;
  type: BetType;
  situation: Situation;
  stake: number;
  /** Total decimal odds, entered by the user (never computed from legs; the Betting Tool only prefills an editable estimate). */
  odds: number;
  /** With a void leg: the total it was placed at, all legs in (`odds` has the void ones taken off, src/lib/voidLegs.ts); missing / null = none void. */
  fullOdds?: number | null;
  result: Result;
  /** Amount returned by a cash-out; null unless result is cash-out. */
  cashout: number | null;
  /** BT-52: the bet's three notes: Pre (before, BT-47's "Before"), Live (during), Post (after, BT-47's "After"). */
  preAnalysis: string;
  liveAnalysis: string;
  postAnalysis: string;
  betText: string;
  /** Solo: exactly 1. Combination: 0 (not entered) or 2+. */
  legs: Leg[];
  /** Real (R$), bonus (B$, BT-33) or hypothetical (H$) money; hypothetical bets never mix into real totals (BT-14). */
  money: Money;
  /** BT-354: H$ only: it was played on hypothetical bonus, so it pays as a bonus bet does, in H$ (`paidByBonus`, src/lib/money.ts); missing = plain H$. */
  hypoBonus?: boolean;
  /** Bets logged together as one dutch share this id (see src/lib/dutch.ts); null = not part of a dutch. */
  dutchId: string | null;
  /** BT-29: bets of one rollover shot share this id (see src/lib/rollover.ts); null = not part of one. */
  rolloverId: string | null;
  /** BT-29: a won bet kept open so a later bet can roll its payout on (only the last bet of a chain counts). */
  banked: boolean;
  /**
   * BT-35: set on every rung of a ladder (a rollover chain planned from its first bet, no odds target): its optional
   * goal, and whether the money was taken (closed). Null on everything else, shots included.
   */
  ladder: Ladder | null;
  /**
   * BT-37: on a cashed-out bet, what would have happened without the cash-out: 'won' / 'lost', null = not set. Only
   * kept while the result is cash-out.
   */
  wouldHave: WouldHave | null;
  /**
   * BT-38: the unit size (money per unit) of this bet's money type when it was placed; null for bets placed before a
   * unit size was set. Later changes of the unit size never rewrite it.
   */
  unitSize: number | null;
  /** BT-27: one short free-text label ("lost by one"), shown uppercase as a chip; empty = none. */
  label: string;
  /** BT-86: a web address carried by this bet's label (its chip opens it); empty or missing = none. */
  labelLink?: string;
  /** BT-110: one short line saying why this bet got its label (shown on hovering the chip); empty or missing = none. */
  labelWhy?: string;
  /** BT-216: the reasons ticked under UNDENIABLE BULLSHIT (src/lib/labelReasons.ts); empty or missing = none. */
  labelReasons?: string[];
  /** BT-289: who got hurt and when he left, under the INJURY label (src/lib/injuryInfo.ts); null or missing = nothing said. */
  labelInjury?: LabelInjury | null;
  /** BT-87: "Bank it if it wins": banked for a rollover by itself once it is settled as won; false / missing = off. */
  bankOnWin?: boolean;
  /** BT-44: marked as a "no brainer" (its own on/off mark, separate from the label); false on older bets. A combination's: every leg is one. */
  noBrainer: boolean;
  /** BT-157: how sure he was, 1 to 5 (src/lib/confidence.ts), and when that was last set (ISO); null / missing = none. */
  confidence?: number | null;
  confidenceAt?: string | null;
  /** BT-368: when it was settled (ISO; the server sets it, `settledTime` in src/lib/settledAt.ts); missing = open, or settled before this was kept. */
  settledAt?: string | null;
  /** BT-380: when a bet logged on its own was put on its rollover (ISO): its place in the chain goes by it (`chainOrder`); missing / null = logged as part of it. */
  joinedAt?: string | null;
  /** BT-120: the game is on (US national) TV; false / missing = off. */
  tvGame?: boolean;
  /** BT-120: the "Special game" mark and its occasions ("Christmas Day", "NBA Cup"); null / missing = not ticked, [] = ticked with none chosen. */
  special?: string[] | null;
  /** BT-94: the part of the game the bet is on (src/lib/part.ts); missing = Full game. */
  part?: GamePart;
  /** BT-94: with part More, the time that was left when it was placed, as typed; empty = not given. */
  timeLeft?: string;
  /** BT-207: a solo's leg's `had`; a combination has it on its legs only. */
  had?: number | null;
  /** BT-104: the game went to overtime: whether that won the bet, lost it, or it was already decided; missing / null = no mark. */
  overtime?: OvertimeMark | null;
  /** BT-136: what in the app the bet was made from (a PP batch's legs; BT-137: a ladder's rungs, the win it started from); missing / null = nothing. */
  source?: BetSource | null;
  /** BT-183: what the planned pick it was placed from said (src/lib/angle.ts); missing / null = placed from none, or from one made by hand. */
  angle?: BetAngle | null;
  /** One part of a banked shot that was split (src/lib/splitShot.ts); missing / null = never split. */
  splitFrom?: SplitFrom | null;
  /** BT-212: one of two identical bets logged with one save, and which (src/lib/twice.ts); missing / null = a bet by itself. */
  pair?: Pair | null;
  /** BT-264: the ladders it was in that were cancelled (src/lib/ladderCancel.ts), oldest first; missing / null = none. It only links: no total reads it. */
  cancelled?: CancelledLadder[] | null;
  /** BT-340: the bets already won, when this one was saved, on the same player or team and stat in the same game (src/lib/goingBack.ts); missing / null = none. */
  again?: string[] | null;
  /** BT-344: a cash-out below its stake: the banked wins that covered what was missing, and how much each gave (src/lib/cover.ts); missing / null = none. */
  cover?: Cover[] | null;
  /** BT-344: worked out too, never saved: `covered`, on that cash-out, what it really got; `gave`, on the banked win, how much went and to which cash-outs. `ownProfit` counts both. */
  covered?: number;
  gave?: { amount: number; to: string[] };
  /**
   * BT-138: worked out from all the bets, never saved (src/lib/ladderMoney.ts). `toLadder`: on a won dutch split (BT-250: or a plain won bet), how much
   * of its payout went to a ladder; `fromWin`: on that ladder's first rung (BT-180: or the rung it was added to), how much of its stake came from there.
   * `profit` counts them, so the money is in one place only. Missing = none.
   */
  toLadder?: { amount: number; ladder: string };
  fromWin?: number;
  /** BT-180: worked out too, never saved: on a running ladder's last rung, the money added that waits for its next one (src/lib/ladderSeed.ts). */
  waits?: number;
  /** BT-251: worked out too, never saved: the ladder a won bet became the first rung of, on the copy of it that the normal record counts (`recordBets`, src/lib/dutch.ts). */
  rungOf?: string;
  /** BT-111: how many pictures each description slot holds (read from the database, never written with the bet); missing = none. */
  pictures?: PictureCounts;
  /** ISO timestamps, used for "most recent" ordering. */
  createdAt: string;
  updatedAt: string;
}

/** BT-344: a banked bet a cash-out took money from. */
export interface Cover {
  bet: string;
  amount: number;
}

/** BT-264: a cancelled ladder, as each bet that was in it keeps it. */
export interface CancelledLadder {
  ladder: string;
  /** The day it was cancelled. */
  on: string;
  /** What started it, as its rungs said it: the win, or the plain bets, or a typed amount. */
  source?: WinSource;
  from?: string[];
  anyAmount?: true;
  /** What started it in words, for when that is deleted. */
  name?: string;
  /** A bet had been placed for it. */
  placed?: true;
}

/** BT-212: the tie between a bet and its twin: the same `id` on both. Every split of a dutch has its own. */
export interface Pair {
  id: string;
  /** 1 is the one drawn. */
  n: 1 | 2;
}

/** What a bet of a split shot was part of. The first part keeps its ids; every mark names the originals. */
export interface SplitFrom {
  /** The split: the shot's rollover id before it. */
  id: string;
  /** The part it is in, 1 up; a part split again gives the next number. */
  n: number;
  /** The bet it was, and the dutch that was in. */
  bet: string;
  dutch?: string;
  /** The shot's odds when it was split. */
  odds: number;
}

export const WOULD_HAVE = ['won', 'lost'] as const;
export type WouldHave = (typeof WOULD_HAVE)[number];

/** BT-35: a ladder's goal and whether the money was taken. A goal is an amount; `goalRungs` is only on ladders from before v0.185.0. */
export interface Ladder {
  goalRungs: number | null;
  goalAmount: number | null;
  taken: boolean;
  /** Picks he means to add, not placed: they count nowhere (src/lib/ladderPlan.ts); missing = none. */
  planned?: PlannedPick[];
  /** BT-170: the plain bets it was started from, by id (a won bet, or the bets its picks were copied from); missing = none, or a ladder from before v0.226.0. */
  from?: string[];
  /** BT-249: it was started with a typed amount, from no win and no bet; missing = no record of that. */
  anyAmount?: true;
  /** BT-180: the money added to it, and what its start was joined from, up to this rung (src/lib/ladderAdds.ts); missing = none. */
  added?: LadderAdd[];
}

/** BT-180: one piece of money put into a ladder, in the ladder's own money. */
export interface LadderAdd {
  id: string;
  amount: number;
  /** The book of the win it came from; '' = none. */
  book: string;
  /** The win it came from; null = a typed amount. */
  source: WinSource | null;
  createdAt: string;
}

/** BT-142: a bet he means to make, written down before it is placed (src/lib/plannedBets.ts). */
export interface PlannedBet extends PlannedPick, PickAngle {
  createdAt: string;
}

export const CHOICES = ['ML', 'Edge', 'Both'] as const;
export type AngleChoice = (typeof CHOICES)[number];

/** BT-183: what a pick from the whiteboard's Angle card also says (src/lib/angle.ts); every one missing on a pick made by hand. */
export interface PickAngle {
  game?: string;
  /** Why he likes it, one line. */
  reason?: string;
  /** "Both": one of two picks, never joined. */
  choice?: AngleChoice;
  /** 1 to 5, as on a bet. */
  confidence?: number;
  /** The address of the game board it came from. */
  board?: string;
}

/** BT-183: what of it a bet keeps, and the id of the pick. */
export interface BetAngle extends Pick<PickAngle, 'reason' | 'choice' | 'board'> {
  pick: string;
  /** BT-185: which of the two bets of a "Both" it is; missing on one placed before BT-185 (src/lib/angle.ts works it out). */
  side?: 'ML' | 'Edge';
  /** BT-184: after the game, did the reason hold; missing = not answered. */
  held?: boolean;
}

export interface PlannedPick {
  id: string;
  selection: string;
  /** Rough odds; null = not known yet. */
  odds: number | null;
  /** Its game day, "YYYY-MM-DD"; empty = not given. */
  date: string;
  /** BT-291: why he likes it, for a pick made by hand (an angle pick has its `reason`); the bet's Pre note once placed. */
  why?: string;
  /** BT-333: its spot, which the bet's pick has once placed. */
  spot?: string;
  /** On a ladder that is over: how the pick did, never placed (src/lib/ladderAfter.ts); missing = not known yet. */
  result?: PickResult;
}

export const PICK_RESULTS = ['won', 'lost', 'void'] as const;
export type PickResult = (typeof PICK_RESULTS)[number];

/** What a client sends to create a bet. */
export type BetInput = Omit<Bet, 'id' | 'createdAt' | 'updatedAt' | 'legs' | 'pictures' | 'toLadder' | 'fromWin' | 'waits' | 'rungOf' | 'covered' | 'gave'> & { legs: Omit<Leg, 'id'>[] };

export const RESULT_LABEL: Record<Result, string> = {
  pending: 'Pending',
  won: 'Won',
  lost: 'Lost',
  void: 'Void',
  'cash-out': 'Cash-out',
  'half-won': 'Half-won',
  'half-lost': 'Half-lost',
};
