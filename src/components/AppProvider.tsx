'use client';

import { stripBase, withBase } from '@/lib/base';
import { parseImport } from '@/lib/transfer';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { betNames, buildIndex, lastUsed, openAll, openTop, stakePresets, suggest, type Field, type SuggestIndex } from '@/lib/autocomplete';
import { betLabel, chainDutchIds, rowKeyOf, type DutchDraft } from '@/lib/dutch';
import type { BetForm } from '@/lib/form';
import { latestGate } from '@/lib/latest';
import { loadWhenQuiet, REFRESH_MIN_MS, refreshGate } from '@/lib/refresh';
import { tidyBet, type NameCasing } from '@/lib/tidy';
import { findWolves, wolvesCount } from '@/lib/wolves';
import { asBet, SKIP_RESULT_LABEL, type SkippedBet } from '@/lib/skippedBets';
import { formFromSkip } from '@/lib/skipForm';
import type { Bet, BetInput, Ladder, LadderAdd, Money, PlannedBet, PlannedPick } from '@/lib/types';
import { bankroll as computeBankroll, type Bankroll, type EntryInput, type MoneyEntry } from '@/lib/bankroll';
import { todayISO } from '@/lib/dates';
import { withTone, type LabelTone, type LabelTones } from '@/lib/labelTone';
import { actualFills, sameTyped } from '@/lib/sameActual';
import { changesBack, withChanges, type SameNames } from '@/lib/sameNames';
import { withWatched, type Watched, type WatchedChanges } from '@/lib/watched';
import { NO_SETTINGS, type AppSettings } from '@/lib/appSettings';
import { withLowest, type LowestBets } from '@/lib/ppSize';
import { ticketMoney, type BatchInput, type PPBatch, type PPLeg } from '@/lib/pp';
import { revertPatch, UndoHistory, type UndoStep } from '@/lib/undo';
import { atCurrentUnit, NO_UNITS, toStoredPatch, type UnitSettings } from '@/lib/units';
import { addLink, type GameLink } from '@/lib/gameLinks';
import type { PlanEnd } from '@/lib/plannedBets';
import { applyDutchPatch, revertDutchPatch, toDutchNotes, type DutchNote, type DutchNotePatch, type DutchNotes } from '@/lib/dutchNotes';
import { cleanNote, toDayNotes, withNote, type DayNote, type DayNotes } from '@/lib/dayNotes';
import { normalize } from '@/lib/autocomplete';
import { withAgain } from '@/lib/goingBack';
import { NO_SCHEDULE, teamIndex, type NbaSchedule, type PickMark } from '@/lib/boxScore';
import { pickLinks } from '@/lib/pickLinks';
import { splitLog } from '@/lib/missionLog';
import { missionMarks as computeMissionMarks, type Mission, type MissionInput } from '@/lib/missions';
import { useMissionTurn, useToday } from './useNow';
import { bumpCount, pictureCount, shrinkPicture, type Picture, type PictureInput, type Shrunk } from '@/lib/pictures';
import type { Slot } from '@/lib/descriptions';
import { SAVED_NOTICE_MS, savedText } from '@/lib/cards';
import type { BetSource } from '@/lib/betSource';
import type { Swap } from '@/lib/splitShot';
import { betChanges, legFromBet, legsTouched, undoChanges } from '@/lib/ppBets';
import { applyChange, beforeOf, settlePatch, type SettleChange } from '@/lib/settle';
import { ALSO_SET, alsoText, fillChanges, resultFills } from '@/lib/samePick';
import { dutchLadders as laddersOfDutches, withLadderWins } from '@/lib/ladderMoney';
import type { SecondCopy } from '@/lib/secondCopy';
import type { CopiedFrom } from '@/lib/copyBet';
import { editLive } from '@/lib/onlyLive';
import { SPOT } from '@/lib/spot';
import { renamePlanned, renameSpot as renameIn } from '@/lib/spotEdit';
import type { BankAsk } from '@/lib/putOnBank';
import { mirrorPatch, twinGroup, twinRow, twinsOf } from '@/lib/twice';
import { betWins, dutchWins, ppWins, readyWins, type ReadyWin } from '@/lib/ladderReady';
import { addsWaiting, seedWins, waitingSeeds, waitingWins, type LadderSeed } from '@/lib/ladderSeed';
import { laddersByWin } from '@/lib/ladderStart';
import { formatMoney, paidByBonus } from '@/lib/money';
import { correctedNow, hadPicks, MAX_NOW, openHad, questionsOf, saidNow, withSaid, type HadQuestion } from '@/lib/hadCheck';
import type { RosterPlayer } from '@/lib/playerBio';
import { BOX_VERSION, type BoxScores } from '@/lib/playerBox';
import { changedWords, type BadKind } from '@/lib/badInfo';
import { answerAsk, asksRoster, boxesNeeded, gamesToCheck, keepTyped, planFacts, planFixes, planHad, planResults, takeBox, withFound, type Ask, type ResultNote, type ResultsContext } from '@/lib/results';

/** How a write goes into the undo history: false keeps it out (a step recorded elsewhere covers it). */
export type UndoAs = false | { label?: string; key?: string };

/** The bet's text, short, for undo labels. */
const describe = (b: Bet) => (b.betText || betLabel(b) || 'bet').slice(0, 60);
/** The row a bet is shown in (BT-54: a dutch placed as a rollover leg is in its shot's row); `all`: every bet. */
const keyOf = (b: Bet, all: Bet[]) => rowKeyOf(b, chainDutchIds(all));

/** BT-20: names typed "Mccain" saved as "McCain" once that spelling is known (the server tidies games and units). */
function tidyPatch<T extends Partial<BetInput>>(p: T, names: NameCasing): T {
  if (p.betText == null && !p.legs) return p;
  const t = tidyBet({ betText: p.betText ?? '', legs: p.legs ?? [] }, names);
  return { ...p, ...(p.betText != null ? { betText: t.betText } : {}), ...(p.legs ? { legs: t.legs } : {}) };
}

/** BT-29: the new bet is the next bet of an open rollover shot: its stake is the banked payout and its money the shot's. */
export interface RolloverAdd {
  rolloverId: string;
  stake: number;
  money: Money;
  /** BT-35: the next rung of a ladder carries the ladder's goal. */
  ladder?: Ladder;
  /** BT-180: how much of the stake is money added to the ladder since its last rung. */
  more?: number;
  /** It places picks planned for this ladder: no other bet is copied over them. */
  picked?: boolean;
  /** BT-49: a shot (not a ladder): what it is now, for the form's "if it wins" preview, and its unit size. */
  shot?: { odds: number; banked: number; stake: number; unitSize: number | null };
  /** BT-137: the win its ladder started from: every rung keeps it. */
  source?: BetSource | null;
  /** BT-212: the same shot or ladder of its twin: the bet is made on both (the second of `onSaved`'s bets). */
  twin?: Pick<RolloverAdd, 'rolloverId' | 'ladder' | 'source'>;
  /** BT-260: the other banked shots the same bet goes on, each with its own stake and money (src/lib/manyShots.ts). */
  also?: RolloverAdd[];
  /** What the shot is called in that list, and the book its money is at. */
  name?: string;
  book?: string;
  onSaved?(bet: Bet, twin?: Bet): void;
}

/** BT-36: a new bet that starts a ladder (from the Ladder sim), with its goal. `id`: the ladder's, when it was waiting for this bet. */
export type LadderStart = {
  goalRungs: number | null;
  goalAmount: number | null;
  id?: string;
  /** BT-180: what that waiting amount was joined from. */
  added?: LadderAdd[];
  /** Picks planned for it, and what saving its first bet also does (one undo step with it): they come from a ladder that is over. */
  planned?: PlannedPick[];
  onStarted?(): Promise<unknown>;
  /** Said after "Bet saved." */
  note?: string;
};

/** BT-136: what a new bet is made from (BT-137: with the Ladder tick, the win a ladder starts from): the bet keeps `source`; `onSaved` runs once it is saved. */
export interface BetFrom {
  source: BetSource;
  onSaved?(bet: Bet): void;
}

/**
 * BT-136: results just marked on one side of a bet and its PP batch, offered to the other (`to`). Only which legs: what
 * the offer says and does is worked out from how the two are when it is read, so an undone result offers nothing.
 */
export interface PPOffer {
  to: 'bets' | 'batch';
  /** `bet`: only with `to: 'batch'`, the bet marked. */
  refs: { batch: string; leg: string; bet?: string }[];
  at: number;
}

/** BT-146: the form for a skipped bet: `was`, the one being changed. */
export type SkipRequest = { was: SkippedBet };

/** BT-241: what a form filled in elsewhere (the rung on the Ladders page) knows beside its boxes: what was copied into it, and what a bet cashed out gave back per unit staked. */
export interface Carried {
  copied: CopiedFrom[];
  cashed: { rate: number; text: string } | null;
  /** BT-277: the Game date was set by hand over the one of its game. */
  dateHeld?: boolean;
}

export type FormRequest = { mode: 'new'; prefill?: Partial<BetForm>; rollover?: RolloverAdd; ladder?: LadderStart; from?: BetFrom; planned?: PlannedBet; skip?: SkipRequest; carried?: Carried; key: number } | { mode: 'edit'; bet: Bet; key: number };

/** BT-212: "Both or one?", asked before something that can be done to one of two identical bets alone. */
export interface SureAsk {
  lines: string[];
  answer(yes: boolean): void;
}

export type BothAnswer = 'both' | 'one' | null;
export interface BothAsk {
  title: string;
  answer(a: BothAnswer): void;
}

/** `answer`: true takes the box score's. */
export interface HadAsk extends HadQuestion {
  answer(use: boolean): void;
}

export interface SpotAsk {
  bets: Bet[];
  legs?: Bet['legs'];
}
/** BT-342, BT-343: "Wrong info…" or "Stat changed…". */
export interface BadAsk extends SpotAsk {
  kind: BadKind;
}

/** BT-336: the other bets a result was set on too. */
export interface AlsoSet {
  said: string;
  revert(): void;
}

interface AppCtx {
  /** BT-212: the question open now, and asking it (null = cancelled); `useTwice` is the way to use it. */
  bothAsk: BothAsk | null;
  askBoth(title: string): Promise<BothAnswer>;
  /** BT-339: "Are you sure?" open now, with its lines (src/components/Sure.tsx, `useSure` is the way to use it), and asking it. */
  sureAsk: SureAsk | null;
  askSure(lines: string[]): Promise<boolean>;
  /** BT-342: the number that is not the box score's, asked before a save (src/components/BadInfo.tsx). */
  hadAsk: HadAsk | null;
  /** BT-342: these bets with "Had coming in" held against the box score: both numbers kept, and asked about when they differ. `create` and `createMany` do it by themselves; an edit that types a number calls it. */
  checkHad<T extends BetInput | Bet>(inputs: T[], was?: Bet): Promise<T[]>;
  /** BT-342: the picks being marked "Wrong info…". */
  wrongAsk: BadAsk | null;
  askWrong(ask: BadAsk | null): void;
  /** BT-344: the cash-out whose "Cover from banked" window is open. */
  coverAsk: string | null;
  askCover(id: string | null): void;
  /** BT-380: the logged bet (or dutch) waiting for its banked win (src/components/PutOnBank.tsx). */
  bankAsk: BankAsk | null;
  askBank(ask: BankAsk | null): void;
  /** BT-333: the picks whose spot is being asked for (`SpotWindow`); `legs`: only these of them. */
  spotAsk: SpotAsk | null;
  askSpot(ask: SpotAsk | null): void;
  /** Renames a spot on every pick; to one he has already, the two are one. One undo step. */
  renameSpot(from: string, to: string): void;
  /** BT-237: the no brainer whose other copy waits for "Where does it go?" (src/components/SecondCopy.tsx). */
  secondCopy: SecondCopy | null;
  setSecondCopy(ask: SecondCopy | null): void;
  /** BT-311: the bonus bets of the last save (their ids), asked about once: "Played with the mission's bonus?" (src/components/MissionBonus.tsx). */
  bonusSaved: string[];
  setBonusSaved(ids: string[]): void;
  /** The bet log: what every list, count and total reads. */
  bets: Bet[];
  /** BT-312: the H$ bets made for a hypothetical mission, which are in no log (src/lib/missionLog.ts), and both together: only to count a mission or to find a bet by its id. */
  missionBets: Bet[];
  allBets: Bet[];
  loaded: boolean;
  /** Writes not yet answered by the server (sent or waiting their turn). */
  saving: number;
  loadError: string;
  /** Adding and deleting go into the undo history (Ctrl+Z) unless `undo` is false. */
  create(input: BetInput, undo?: UndoAs): Promise<Bet>;
  /** Creates several bets in one request (all or none). */
  createMany(inputs: BetInput[], undo?: UndoAs): Promise<Bet[]>;
  /** Deletes every bet of a dutch. */
  removeDutch(dutchId: string, undo?: UndoAs): Promise<void>;
  /** Splits a banked shot in two halves, or joins every part of a split back (src/lib/splitShot.ts); one undo step each. */
  splitShot(rolloverId: string): Promise<void>;
  joinShot(group: string): Promise<void>;
  /** Takes a dutch apart: its bets stay as they are, each one on its own again (one undo step). */
  ungroupDutch(bets: Bet[]): Promise<void>;
  /** The "log as bets" form for a dutch (from the Betting Tool, or Duplicate on a dutch). */
  /** `edit`: editing a logged dutch (BT-12), its id and bets as they were when the form opened. */
  dutchForm: { draft: DutchDraft; key: number; onSaved?: (bets: Bet[]) => void; edit?: { dutchId: string; bets: Bet[] } } | null;
  /** `onSaved` runs after the bets are saved (the Betting Tool clears itself, BT-9). */
  openDutch(draft: DutchDraft, onSaved?: (bets: Bet[]) => void, edit?: { dutchId: string; bets: Bet[] }): void;
  closeDutch(): void;
  /** Not undoable unless `undo` is given (settling records its own steps). */
  update(id: string, patch: Partial<BetInput>, undo?: UndoAs): Promise<Bet>;
  remove(id: string, undo?: UndoAs): Promise<void>;
  /** Puts deleted bets back as they were (ids, timestamps). */
  restore(bets: Bet[]): Promise<void>;
  /** The undo history: `recordUndo` adds a step, `undoGroup` makes everything recorded while `fn` runs one step. */
  recordUndo(step: UndoStep): void;
  undoGroup<T>(label: string, key: string | undefined, fn: () => Promise<T>): Promise<T>;
  /** BT-224: an undoGroup for a save that may have typed what happened: the other bets on the same thing take the number, in the same step (src/lib/sameActual.ts). */
  shareActuals<T>(label: string, key: string | undefined, fn: () => Promise<T>): Promise<T>;
  /** BT-336: runs what sets results, then sets Won / Lost / Void on every other open bet and leg on the same pick (src/lib/samePick.ts). What to say of it and how to take it back; null when there was none. */
  settleAlso(fn: () => void): AlsoSet | null;
  /** Undoes the last step (and says so); returns it, so a page can select its row again. */
  undo(): UndoStep | undefined;
  lastUndo: UndoStep | undefined;
  /**
   * BT-111: pictures in the bets' descriptions, by bet id, once loaded (never with the bets: `loadPictures` asks for
   * the bets named that have any, when their description opens). Each one's bytes are at `pictureUrl(id)`.
   */
  pictures: Record<string, PictureMeta[]>;
  loadPictures(betIds: string[]): void;
  /** Shrinks (files) and saves pictures at the end of a bet's box; one undo step. */
  addPictures(betId: string, slot: Slot, files: (Blob | Shrunk)[]): Promise<void>;
  /** Removes a picture; goes into the undo history (undo puts it back where it was). */
  removePicture(p: PictureMeta): Promise<void>;
  /** Every picture with its data, for the JSON export. */
  exportPictures(): Promise<Picture[]>;
  /** Sends a JSON export to the server (adds missing bets only), then reloads all bets. */
  importExport(json: unknown): Promise<{ added: number; skipped: number }>;
  index: SuggestIndex;
  /** Proper name spellings seen in the bets (BT-20), for showing old text the same way. */
  names: NameCasing;
  /** BT-109: a label takes the bet's sport and market (game unused). */
  suggestFor(field: Field, query: string, sport?: string, game?: string, market?: string): string[];
  /** BT-255: what a box opens with on a click, whatever it holds: every sport or book used, or the 8 most used markets or spots (`sport` "all": every spot). */
  listFor(field: 'sport' | 'book' | 'market' | 'spot', sport?: string, game?: string): string[];
  defaults: ReturnType<typeof lastUsed>;
  presets: number[];
  form: FormRequest | null;
  openNew(prefill?: Partial<BetForm>, rollover?: RolloverAdd, ladder?: LadderStart, from?: BetFrom, planned?: PlannedBet, carried?: Carried): void;
  /** BT-146: opens the form on a skipped bet. */
  openSkipped(was: SkippedBet): void;
  /** (`planned`, BT-142: the planned bet being placed: saving the bet takes it off the plan, in one undo step.) */
  openEdit(bet: Bet): void;
  closeForm(): void;
  /** `undoable`: the toast offers Undo (when there is something to undo). */
  /** `saved`: the bets a "Bet saved." notice is about; it offers "Copy card" (BT-123). */
  /** `action`: a button of its own (BT-130: "Replace", "Undo" on the PP page). */
  toast: { text: string; kind: 'ok' | 'error'; id: number; undoable: boolean; saved?: Bet[]; action?: { label: string; run(): void } } | null;
  notify(text: string, kind?: 'ok' | 'error', undoable?: boolean): void;
  /** A notice with one button, for ACTION_NOTICE_MS; the returned function takes the button off (its page went away). */
  notifyAction(text: string, action: { label: string; run(): void }): () => void;
  /** BT-123: "Bet saved." / "2 bets saved." (then `detail`), with a "Copy card" button for those bets, for SAVED_NOTICE_MS. */
  /** `said` (BT-165): the whole notice, in place of "Bet saved." and `detail`. */
  notifySaved(made: Bet[], detail?: string, said?: string): void;
  /** BT-33: the bankroll's money entries, newest first, and the balances they make with the bets. */
  entries: MoneyEntry[];
  bankroll: Bankroll;
  saveEntry(input: EntryInput, id?: string): Promise<MoneyEntry>;
  /** Deletes an entry; the returned function puts it back (undo). */
  /** Deletes an entry; returns its restore at once (Z right after works: writes go in order). */
  removeEntry(e: MoneyEntry): () => Promise<void>;
  /** The insert / take out money form. */
  moneyForm: MoneyFormRequest | null;
  openMoney(req?: Omit<MoneyFormRequest, 'key'>): void;
  closeMoney(): void;
  /** BT-38: the unit size per money type (Bankroll page) and which types were offered "apply to older bets". */
  units: UnitSettings;
  saveUnits(s: UnitSettings): Promise<void>;
  /** BT-174: the Settings page's own settings (the others there live where they always did). */
  appSettings: AppSettings;
  saveAppSettings(s: AppSettings): Promise<void>;
  /** Which labels are positive (green) or neutral (grey); every other label is negative (red). */
  labelTones: LabelTones;
  /** BT-209: the names he said are the same player or team; `changeSameNames` joins or separates some, as one undo step. */
  sameNames: SameNames;
  changeSameNames(changes: Record<string, string | null>, label: string): void;
  /** BT-223: the games marked watched or not (src/lib/watched.ts); `changeWatched` marks some, as one undo step. */
  watched: Watched;
  changeWatched(changes: WatchedChanges, label: string): void;
  /** BT-246: the results that came in by themselves (src/lib/results.ts), and what the notice does with them. */
  resultNotes: ResultNote[];
  undoResults(ids: string[]): void;
  seeResults(ids: string[]): void;
  /** BT-256: "Did they lead by 20+?": settles the picks the notice asks about. */
  answerResult(ask: Ask, yes: boolean): void;
  /** BT-257: the number typed on a leg is not the box score's: take that one, or keep his; on every bet on the same thing with the same number. */
  answerBox(betId: string, index: number, use: boolean): void;
  /** BT-257: potential assists, on the same bets; null takes it off. */
  setPotential(betId: string, index: number, pot: number | null): void;
  setLabelTone(label: string, tone: LabelTone): Promise<void>;
  /** Gives the older bets of a money type (no unit size) its current unit size; returns how many changed. */
  applyUnits(money: Money): Promise<number>;
  /** One-time repair (2026-11-28): puts back the hypothetical bets the bad rescale cut to a third; returns how many. */
  restoreRescale(): Promise<number>;
  /** BT-42: game page links (Hoops Junkie / Sofascore), by game and game date. */
  gameLinks: GameLink[];
  /** Saves a pasted address for a game; returns an error text when it cannot be saved. */
  addGameLink(game: string, date: string, url: string): Promise<string | null>;
  removeGameLink(link: GameLink): Promise<void>;
  /** BT-74: the NBA schedule (empty until it loads, or when the feed is down) and every way a team is typed. */
  nba: { schedule: NbaSchedule; teams: Map<string, string> };
  /** BT-373: a pick's links to other sites (src/lib/pickLinks.ts). */
  pickMark: PickMark;
  /** BT-361: every NBA player with his team, once `askRoster` was called and answered (it asks again only after a failure). */
  roster: RosterPlayer[] | undefined;
  askRoster(): Promise<RosterPlayer[] | undefined>;
  /** BT-73: each dutch's own label and notes, by dutch id (a rollover's too, by its rollover id). */
  dutchNotes: DutchNotes;
  /** Changes the fields named; goes into the undo history (inside an undoGroup: part of that step). */
  saveDutchNote(dutchId: string, patch: DutchNotePatch, kind?: 'dutch' | 'rollover'): Promise<void>;
  /** BT-93: one note per day, by date. */
  dayNotes: DayNotes;
  /** Writes a day's note ('' removes it); one undo step. */
  saveDayNote(date: string, text: string): Promise<void>;
  /** BT-76: missions (a bookmaker's task that pays a bonus), and the active ones each bet counts toward. */
  missions: Mission[];
  missionMarks: Map<string, Mission[]>;
  /** Creates (no id) or changes a mission; `patch` may name only some fields. */
  saveMission(input: Partial<MissionInput>, id?: string): Promise<Mission>;
  /** Deletes a mission; goes into the undo history. */
  removeMission(m: Mission): Promise<void>;
  /** Inserts the reward into the bankroll, once; goes into the undo history. */
  claimMission(m: Mission): Promise<void>;
  unclaimMission(m: Mission): Promise<void>;
  /** BT-30: PP batches, newest first. */
  batches: PPBatch[];
  /** BT-133: the lowest bet of each book he set one for (`lowestAt`: 0.50 for any other). */
  lowestBets: LowestBets;
  setLowestBet(book: string, amount: number): Promise<void>;
  /** BT-138: the wins a ladder can start from, by key (`winKey`), and the ones to remind of, newest first. */
  ladderWins: Map<string, ReadyWin>;
  readyLadders: ReadyWin[];
  /** Dutch id -> the ladder started from it. */
  dutchLadders: Map<string, string>;
  /** The reminders dismissed (for the export). Dismissing goes into the undo history. */
  ladderDismissed: string[];
  setLadderDismissed(win: Pick<ReadyWin, 'key' | 'name'>, dismissed: boolean): void;
  /** Win key -> the ladder started from it. */
  startedLadders: Map<string, string>;
  /** The ladders put aside (for the export), and the ones still waiting for their first bet, newest first. Both changes go into the undo history. */
  ladderSeeds: LadderSeed[];
  waitingLadders: LadderSeed[];
  /** BT-180: the money among them that waits for a running ladder's next rung, by ladder id. */
  ladderAdds: Map<string, LadderSeed[]>;
  /** BT-180: joins waiting amounts or puts them into a ladder, all at once and one undo step: the ones as they are now, and the ones gone. */
  changeLadderSeeds(label: string, put: LadderSeed[], gone: LadderSeed[]): void;
  saveLadderSeed(seed: LadderSeed): void;
  removeLadderSeed(seed: LadderSeed): void;
  /** With a whole ladder deleted: the money it was started with goes back too, instead of waiting for a new first bet. */
  dropLadderSeed(ladderId: string): void;
  /** BT-264: cancels a ladder still waiting for its first bet: its money goes back, and it stays on the list of cancelled ones. */
  cancelLadderSeed(seed: LadderSeed): void;
  /** BT-142: the planned bets, and their form on the Bets page. Each change is one undo step; `was`: the one being changed. */
  plannedBets: PlannedBet[];
  savePlannedBet(p: PlannedBet, was?: PlannedBet): void;
  /** `end` (BT-171): what it became, when it was placed or skipped. */
  removePlannedBet(p: PlannedBet, end?: PlanEnd): void;
  /** BT-146: the skipped bets, H$ ones at today's 1u like the bets. Each change is one undo step; `was`: the one being changed. */
  skippedBets: SkippedBet[];
  saveSkippedBet(x: SkippedBet, was?: SkippedBet): void;
  /** BT-322: writes "Wolves" in place of "Timberwolves" on every bet, planned pick and skipped bet, in one undo step. */
  writeWolves(): void;
  removeSkippedBet(x: SkippedBet): void;
  planOpen: boolean;
  setPlanOpen(open: boolean): void;
  /**
   * Creates (no id) or replaces a whole batch; shown at once, put back if the server refuses. `strict` (BT-130): shown only
   * once saved, refused when the batch changed somewhere else meanwhile (this page then loads the new one), and the
   * caller shows the error. 'at-once' (BT-135): strict, but shown at once and put back when refused.
   */
  saveBatch(input: BatchInput, id?: string, strict?: boolean | 'at-once'): Promise<PPBatch>;
  /** Settles a leg or sets its actual / note. */
  patchPPLeg(batchId: string, legId: string, patch: Partial<Pick<PPLeg, 'result' | 'actual' | 'note'>>): Promise<void>;
  /** BT-136: the offer to mark a result on the other side too (src/components/pp/Offer.tsx shows it). */
  ppOffer: PPOffer | null;
  offerResult(to: PPOffer['to'], refs: PPOffer['refs']): void;
  /** Does what the offer says, as one undo step; or lets it go. */
  acceptOffer(): void;
  closeOffer(): void;
  /** Deletes a batch; the returned function puts it back. */
  removeBatch(b: PPBatch): Promise<() => Promise<void>>;
}

export interface MoneyFormRequest {
  key: number;
  edit?: MoneyEntry;
  prefill?: Partial<EntryInput>;
}

export type PictureMeta = Omit<Picture, 'data'>;
export const pictureUrl = (id: string) => withBase(`/api/pictures/${encodeURIComponent(id)}`);

/** A saved picture's bytes as a data URL (from the browser's cache after it was shown). */
async function pictureData(id: string): Promise<string> {
  const res = await fetch(pictureUrl(id));
  if (!res.ok) throw new Error(`Picture not found (${res.status})`);
  const blob = await res.blob();
  return new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => fail(new Error('Could not read the picture'));
    r.readAsDataURL(blob);
  });
}

const Ctx = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp outside AppProvider');
  return c;
}

class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** BT-342: how long a save waits for the box score. */
const BOX_NOW_MS = 5000;
/** BT-343: how often a game being played is looked at for a corrected number, and the box scores of finished ones. */
const LIVE_LOOK_MS = 5 * 60 * 1000;
const CHECK_AGAIN_MS = 3 * 60 * 60 * 1000;
const CHECKED_KEY = 'bettracker:box-scores-checked';
const readBoxes = (path: string): Promise<BoxScores | undefined> => fetch(withBase(path)).then((r) => (r.ok ? r.json() : undefined)).catch(() => undefined);
/** At most every few hours in this browser: a reload asks for nothing. */
function checkDue(): boolean {
  try {
    return Math.abs(Date.now() - Number(localStorage.getItem(CHECKED_KEY) ?? 0)) > CHECK_AGAIN_MS;
  } catch {
    return false;
  }
}
const SCHEDULE_AGAIN_MS = 60 * 60 * 1000;
const finals = (s: NbaSchedule) => s.games.filter((g) => g[6]).length;

/** How long a notice with a button of its own stays. */
const ACTION_NOTICE_MS = 8000;

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(withBase(url), { ...init, headers: { 'content-type': 'application/json', ...init?.headers }, cache: 'no-store' });
  if (res.status === 401) {
    // full page load on purpose: the proxy decides where a logged-out browser goes
    window.location.href = withBase(`/login?next=${encodeURIComponent(stripBase(window.location.pathname))}`);
    throw new Error('Not logged in');
  }
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(body.error ?? `Request failed (${res.status})`, res.status);
  return body;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [bets, setBets] = useState<Bet[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState<FormRequest | null>(null);
  const [dutchForm, setDutchForm] = useState<AppCtx['dutchForm']>(null);
  const [toast, setToast] = useState<AppCtx['toast']>(null);
  const [entries, setEntries] = useState<MoneyEntry[]>([]);
  const [batches, setBatches] = useState<PPBatch[]>([]);
  // BT-130: each batch's `updatedAt` as the server last told this page, known before the next render
  const ppStamps = useRef(new Map<string, string>());
  const loadBatches = useCallback((bs: PPBatch[]) => {
    ppStamps.current = new Map(bs.map((b) => [b.id, b.updatedAt]));
    setBatches(bs);
  }, []);
  const [lowestBets, setLowestBets] = useState<LowestBets>({});
  const [ladderDismissed, setDismissed] = useState<string[]>([]);
  const [ladderSeeds, setSeeds] = useState<LadderSeed[]>([]);
  const [plannedBets, setPlannedBets] = useState<PlannedBet[]>([]);
  const [skipped, setSkipped] = useState<SkippedBet[]>([]);
  const [planOpen, setPlanOpen] = useState(false);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [units, setUnits] = useState<UnitSettings>({ unitSizes: NO_UNITS, offered: [] });
  const [appSettings, setAppSettings] = useState<AppSettings>(NO_SETTINGS);
  const [gameLinks, setGameLinks] = useState<GameLink[]>([]);
  // BT-74: loaded on its own, after everything else: the Bets page never waits for it, and a failure shows no marks
  const [schedule, setSchedule] = useState<NbaSchedule>(NO_SCHEDULE);
  const nba = useMemo(() => ({ schedule, teams: teamIndex(schedule.teams) }), [schedule]);
  useEffect(() => {
    let live = true;
    let at = 0;
    const read = () => {
      at = Date.now();
      fetch(withBase('/api/nba-schedule'))
        .then((r) => (r.ok ? (r.json() as Promise<NbaSchedule>) : NO_SCHEDULE))
        .then((s) => {
          // read again with no new score: nothing changes
          if (live && Array.isArray(s?.games) && Array.isArray(s?.teams)) setSchedule((was) => (was.games.length && finals(was) >= finals(s) ? was : s));
        })
        .catch(() => undefined);
    };
    read();
    // BT-246: a page left open gets last night's scores too; until there can be new ones the browser answers this from its cache
    const again = () => {
      if (document.visibilityState === 'visible' && Date.now() - at > SCHEDULE_AGAIN_MS) read();
    };
    document.addEventListener('visibilitychange', again);
    window.addEventListener('focus', again);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', again);
      window.removeEventListener('focus', again);
    };
  }, []);
  const [roster, setRoster] = useState<RosterPlayer[]>();
  const rosterRef = useRef(roster);
  const askingRoster = useRef<Promise<RosterPlayer[] | undefined> | null>(null);
  const askRoster = useCallback(
    () =>
      (askingRoster.current ??= fetch(withBase('/api/player-teams'))
        .then((r) => (r.ok ? (r.json() as Promise<RosterPlayer[]>) : []))
        .catch((): RosterPlayer[] => [])
        .then((all) => {
          if (all.length) setRoster((rosterRef.current = all));
          else askingRoster.current = null;
          return rosterRef.current;
        })),
    [],
  );
  const [dutchNotes, setDutchNotes] = useState<DutchNotes>({});
  const dutchNotesRef = useRef(dutchNotes);
  const [sameNames, setSameNames] = useState<SameNames>({});
  const appDay = useToday();
  const pickMark = useMemo(() => pickLinks(nba.schedule, nba.teams, sameNames, appDay), [nba, sameNames, appDay]);
  const [watched, setWatched] = useState<Watched>({});
  const [resultNotes, setResultNotes] = useState<ResultNote[]>([]);
  const [labelTones, setLabelTones] = useState<LabelTones>({});
  const labelTonesRef = useRef(labelTones);
  const [dayNotes, setDayNotes] = useState<DayNotes>({});
  const dayNotesRef = useRef(dayNotes);
  const [moneyForm, setMoneyForm] = useState<MoneyFormRequest | null>(null);
  const betsRef = useRef(bets);
  // 2026-11-28: hypothetical bets show their money at today's 1u (display only; `bets` above stays as stored)
  const hypoUnit = units.unitSizes.hypothetical;
  const hypoUnitRef = useRef(hypoUnit);
  // BT-138: and a dutch's extra win put on a ladder is marked on both, here, from every bet: no page works it out again
  // (a ladder with no bet yet has its money too)
  const { log, missionBets: apart } = useMemo(() => splitLog(bets, missions), [bets, missions]);
  const waitingLadders = useMemo(() => waitingSeeds(ladderSeeds, log, laddersByWin(log)), [ladderSeeds, log]);
  const ladderAdds = useMemo(() => addsWaiting(waitingLadders, log), [waitingLadders, log]);
  const shown = useMemo(() => withLadderWins(log.map((b) => atCurrentUnit(b, hypoUnit)), waitingLadders), [log, hypoUnit, waitingLadders]);
  const missionBets = useMemo(() => apart.map((b) => atCurrentUnit(b, hypoUnit)), [apart, hypoUnit]);
  const allBets = useMemo(() => (missionBets.length ? [...shown, ...missionBets] : shown), [shown, missionBets]);
  const names = useMemo(() => betNames(bets), [bets]);
  const namesRef = useRef(names);
  const [updates] = useState(latestGate);
  const waitingRef = useRef(waitingLadders);
  useEffect(() => {
    waitingRef.current = waitingLadders;
    betsRef.current = bets;
    namesRef.current = names;
    hypoUnitRef.current = hypoUnit;
  }, [bets, names, hypoUnit, waitingLadders]);
  /** BT-212: the bets as they are this moment, marked like the ones shown, to tell which are still the same as their twin. */
  const nowMarked = useCallback(() => withLadderWins(betsRef.current, waitingRef.current), []);
  const [bothAsk, setBothAsk] = useState<BothAsk | null>(null);
  const [spotAsk, askSpot] = useState<SpotAsk | null>(null);
  const [wrongAsk, askWrong] = useState<BadAsk | null>(null);
  const [coverAsk, askCover] = useState<string | null>(null);
  const [bankAsk, askBank] = useState<BankAsk | null>(null);
  const [hadAsk, setHadAsk] = useState<HadAsk | null>(null);
  const [secondCopy, setSecondCopy] = useState<SecondCopy | null>(null);
  const [bonusSaved, setBonusSaved] = useState<string[]>([]);
  const askBoth = useCallback((title: string) => new Promise<BothAnswer>((answer) => setBothAsk({ title, answer: (a) => (setBothAsk(null), answer(a)) })), []);
  const [sureAsk, setSureAsk] = useState<SureAsk | null>(null);
  const askSure = useCallback((lines: string[]) => new Promise<boolean>((answer) => setSureAsk({ lines, answer: (yes) => (setSureAsk(null), answer(yes)) })), []);
  const formKey = useRef(0);

  // Every write goes through the gate, so a reload never puts back (or wipes out) what this page just changed.
  const [writes] = useState(refreshGate);
  useEffect(() => {
    // the quick-add box works before the bets have loaded: a bet saved meanwhile must not be wiped out by the first load
    loadWhenQuiet(writes, () => Promise.all([api<Bet[]>('/api/bets'), api<MoneyEntry[]>('/api/money'), api<PPBatch[]>('/api/pp'), api<UnitSettings & { lowestBets: LowestBets; ladderDismissed: string[]; ladderSeeds: LadderSeed[]; plannedBets: PlannedBet[]; skippedBets: SkippedBet[]; appSettings: AppSettings; sameNames: SameNames; watched: Watched; resultNotes: ResultNote[] }>('/api/units'), api<GameLink[]>('/api/game-links'), api<LabelTones>('/api/label-tones'), api<DutchNote[]>('/api/dutch-notes'), api<Mission[]>('/api/missions'), api<DayNote[]>('/api/day-notes')]))
      .then(([b, e, p, { lowestBets: lows, ladderDismissed: gone, ladderSeeds: seeds, plannedBets: plan, skippedBets: skips, appSettings: own, sameNames: joined, watched: seen, resultNotes: came, ...u }, g, t, dn, ms, days]) => {
        setAppSettings(own);
        setSameNames(joined);
        setWatched(seen);
        setResultNotes(came);
        setLowestBets(lows);
        setDismissed(gone);
        setSeeds(seeds);
        setPlannedBets(plan);
        setSkipped(skips);
        setMissions(ms);
        dayNotesRef.current = toDayNotes(days);
        setDayNotes(dayNotesRef.current);
        dutchNotesRef.current = toDutchNotes(dn);
        setDutchNotes(dutchNotesRef.current);
        labelTonesRef.current = t;
        setLabelTones(t);
        setGameLinks(g);
        setBets(b);
        setEntries(e);
        loadBatches(p);
        setUnits(u);
        setLoaded(true);
      })
      .catch((e: Error) => setLoadError(e.message));
  }, [writes, loadBatches]);

  // Writes not yet answered: the live server takes ~0.5 s each and they go one at a time, so a fast run of edits can
  // be seconds ahead of the server. Leaving or reloading the page then would drop the rest: the browser asks first.
  const [saving, setSaving] = useState(0);
  const track = useCallback(<T,>(p: () => Promise<T>): Promise<T> => {
    setSaving((n) => n + 1);
    return p().finally(() => setSaving((n) => n - 1));
  }, []);
  const write = useCallback(<T,>(url: string, init: RequestInit) => track(() => writes.write(() => api<T>(url, init))), [writes, track]);
  useEffect(() => {
    const root = document.documentElement;
    if (!saving) {
      delete root.dataset.saving;
      return;
    }
    root.dataset.saving = 'true';
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saving]);

  // Reload all bets when the tab comes back into view (another tab, the phone or an e2e run may have changed them),
  // at most every few seconds, and only when nothing was written meanwhile.
  const missionsRef = useRef(missions);
  useEffect(() => {
    missionsRef.current = missions;
  }, [missions]);
  useEffect(() => {
    let lastAt = 0;
    // BT-312: an H$ bet made for a mission this page has not seen (made on another device) must not show up in the log;
    // a deleted mission is asked for once
    const askedFor = new Set<string>();
    const unseen = (bs: Bet[]) => [...new Set(bs.flatMap((b) => (b.money === 'hypothetical' && b.source?.kind === 'mission' ? [b.source.mission] : [])))].filter((id) => !askedFor.has(id) && !missionsRef.current.some((m) => m.id === id));
    const reload = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastAt < REFRESH_MIN_MS) return;
      lastAt = Date.now();
      const token = writes.begin();
      if (token == null) return;
      Promise.all([api<Bet[]>('/api/bets'), api<MoneyEntry[]>('/api/money'), api<PPBatch[]>('/api/pp')])
        .then(async ([b, e, p]) => {
          const ids = unseen(b);
          const ms = ids.length ? await api<Mission[]>('/api/missions') : null;
          if (!writes.canApply(token)) return;
          ids.forEach((id) => askedFor.add(id));
          if (ms) setMissions(ms);
          setBets(b);
          setEntries(e);
          loadBatches(p);
        })
        .catch(() => undefined);
    };
    window.addEventListener('focus', reload);
    document.addEventListener('visibilitychange', reload);
    return () => {
      window.removeEventListener('focus', reload);
      document.removeEventListener('visibilitychange', reload);
    };
  }, [writes, loadBatches]);

  const importExport = useCallback(async (json: unknown) => {
    // BT-111: the pictures go one by one after the bets (the whole file in one request could pass Vercel's 4.5 MB cap);
    // the file is checked whole first, so a bad picture stops the import before anything is added
    const { pictures: pics, ...rest } = (json && typeof json === 'object' ? json : {}) as { pictures?: unknown };
    const parsed = parseImport(json);
    if (!parsed.ok) throw new Error(parsed.error);
    const r = await write<{ added: number; skipped: number }>('/api/import', { method: 'POST', body: JSON.stringify(Array.isArray(pics) ? rest : json) });
    for (const p of parsed.pictures) await write('/api/pictures', { method: 'POST', body: JSON.stringify(p) }).catch(() => undefined);
    setBets(await api<Bet[]>('/api/bets'));
    setEntries(await api<MoneyEntry[]>('/api/money'));
    loadBatches(await api<PPBatch[]>('/api/pp'));
    dutchNotesRef.current = toDutchNotes(await api<DutchNote[]>('/api/dutch-notes'));
    setDutchNotes(dutchNotesRef.current);
    setMissions(await api<Mission[]>('/api/missions'));
    dayNotesRef.current = toDayNotes(await api<DayNote[]>('/api/day-notes'));
    setDayNotes(dayNotesRef.current);
    const u = await api<{ lowestBets: LowestBets; ladderDismissed: string[]; ladderSeeds: LadderSeed[]; plannedBets: PlannedBet[]; skippedBets: SkippedBet[] }>('/api/units');
    setLowestBets(u.lowestBets);
    setDismissed(u.ladderDismissed);
    setSeeds(u.ladderSeeds);
    setPlannedBets(u.plannedBets);
    setSkipped(u.skippedBets);
    return r;
  }, [write, loadBatches]);

  const [, setUndoTick] = useState(0);
  const [history] = useState(() => new UndoHistory(() => setUndoTick((t) => t + 1)));
  // a toast right after an undo step was added offers Undo
  // BT-336: what a save set on other bets, for the notice that follows it
  const alsoSaid = useRef({ text: '', at: 0 });
  const notify = useCallback(
    (text: string, kind: 'ok' | 'error' = 'ok', undoable?: boolean) => {
      const also = kind === 'ok' && Date.now() - alsoSaid.current.at < 1500 ? ` · ${alsoSaid.current.text}` : '';
      if (also) alsoSaid.current = { text: '', at: 0 };
      setToast({ text: `${text}${also}`, kind, id: Date.now(), undoable: undoable ?? (kind === 'ok' && Date.now() - history.recordedAt < 1500) });
    },
    [history],
  );
  /** A bet the server banked: said after a notice that names the other bets settled, never in its place. */
  const notifyBanked = useCallback(
    (b: Bet) => {
      const text = `Banked: ${describe(b)}, ready for its next leg`;
      setToast((t) => (t?.kind === 'ok' && t.text.includes(ALSO_SET) ? { ...t, text: `${t.text} · ${text}`, id: Date.now() } : { text, kind: 'ok', id: Date.now(), undoable: Date.now() - history.recordedAt < 1500 }));
    },
    [history],
  );
  const notifyAction = useCallback((text: string, action: { label: string; run(): void }) => {
    const id = Date.now();
    const run = () => {
      setToast((t) => (t?.id === id ? null : t));
      action.run();
    };
    setToast({ text, kind: 'ok', id, undoable: false, action: { label: action.label, run } });
    return () => setToast((t) => (t?.id === id ? { ...t, action: undefined } : t));
  }, []);
  const notifySaved = useCallback(
    (made: Bet[], detail?: string, said?: string) =>
      setToast({ text: said ?? `${savedText(made.length)}${detail ? ` ${detail}` : ''}`, kind: 'ok', id: Date.now(), undoable: Date.now() - history.recordedAt < 1500, saved: made }),
    [history],
  );
  const lastUndo = history.peek();

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.saved ? SAVED_NOTICE_MS : toast.action ? ACTION_NOTICE_MS : toast.kind === 'error' ? 6000 : toast.undoable ? 5000 : 2500);
    return () => clearTimeout(t);
  }, [toast]);

  // Deleting without an undo step: what undoing an add does.
  const drop = useCallback(
    async (ids: string[]) => {
      const gone = new Set(ids);
      const before = betsRef.current;
      setBets((bs) => bs.filter((b) => !gone.has(b.id)));
      try {
        for (const id of ids) await write(`/api/bets/${id}`, { method: 'DELETE' });
      } catch (e) {
        setBets(before);
        notify((e as Error).message, 'error');
        throw e;
      }
    },
    [notify, write],
  );

  const restore = useCallback(
    async (gone: Bet[]) => {
      const back = await write<Bet[]>('/api/bets/restore', { method: 'POST', body: JSON.stringify(gone) }).catch((e: Error) => {
        notify(e.message, 'error');
        throw e;
      });
      const ids = new Set(back.map((b) => b.id));
      setBets((bs) => [...back, ...bs.filter((b) => !ids.has(b.id))].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0)));
    },
    [notify, write],
  );

  // BT-340: what was won already on what a new bet is on, for good: later nobody can tell
  const marked = useCallback((inputs: BetInput[]) => withAgain(inputs, betsRef.current, nba.teams, sameNames), [nba.teams, sameNames]);
  const checkHad = useCallback(
    async <T extends BetInput | Bet>(inputs: T[], was?: Bet): Promise<T[]> => {
      const picks = hadPicks(inputs, betsRef.current, { ...nba, notes: [], names: namesRef.current, sameNames, roster: rosterRef.current }, Date.now(), was);
      const ids = [...new Set(picks.flatMap((p) => p.games))].slice(0, MAX_NOW);
      if (!ids.length) return inputs;
      // a save never waits long for it, nor fails with it
      const boxes = await fetch(withBase(`/api/box-now?ids=${ids.join(',')}`), { signal: AbortSignal.timeout(BOX_NOW_MS) }).then((r) => (r.ok ? (r.json() as Promise<BoxScores>) : {}), () => ({})).catch(() => ({}));
      const said = saidNow(picks, inputs, boxes);
      const use: boolean[] = [];
      for (const q of questionsOf(said)) use.push(await new Promise<boolean>((answer) => setHadAsk({ ...q, answer: (a) => (setHadAsk(null), answer(a)) })));
      return withSaid(inputs, said, use);
    },
    [nba, sameNames],
  );
  const create = useCallback(
    async (raw: BetInput, undo: UndoAs = {}) => {
      const input = marked(await checkHad([tidyPatch(raw, namesRef.current)]))[0]!;
      const bet = await write<Bet>('/api/bets', { method: 'POST', body: JSON.stringify(input) });
      setBets((bs) => [bet, ...bs]);
      if (paidByBonus(bet)) setBonusSaved([bet.id]);
      if (undo) history.record({ label: undo.label ?? `Added: ${describe(bet)}`, key: undo.key ?? keyOf(bet, [bet, ...betsRef.current]), revert: () => drop([bet.id]) });
      return bet;
    },
    [write, history, drop, marked, checkHad],
  );

  const createMany = useCallback(
    async (raw: BetInput[], undo: UndoAs = {}) => {
      const inputs = marked(await checkHad(raw.map((i) => tidyPatch(i, namesRef.current))));
      const made = await write<Bet[]>('/api/bets', { method: 'POST', body: JSON.stringify(inputs) });
      setBets((bs) => [...[...made].reverse(), ...bs]);
      const onBonus = made.filter(paidByBonus).map((b) => b.id);
      if (onBonus.length) setBonusSaved(onBonus);
      if (undo && made.length)
        history.record({
          label: undo.label ?? (made.length === 1 ? `Added: ${describe(made[0]!)}` : `Added ${made.length} bets`),
          key: undo.key ?? keyOf(made[0]!, [...made, ...betsRef.current]),
          revert: () => drop(made.map((b) => b.id)),
        });
      return made;
    },
    [write, history, drop, marked, checkHad],
  );

  const removeDutch = useCallback(
    async (dutchId: string, undo: UndoAs = {}) => {
      const before = betsRef.current;
      const gone = before.filter((b) => b.dutchId === dutchId);
      setBets((bs) => bs.filter((b) => b.dutchId !== dutchId));
      // the undo step is there at once (Z right after works); writes go in order, so its restore follows the delete
      let failed = false;
      if (undo && gone.length) history.record({ label: undo.label ?? `Deleted a dutch (${gone.length} bets)`, key: undo.key ?? `dutch:${dutchId}`, revert: () => (failed ? undefined : restore(gone)) });
      try {
        await write(`/api/dutch/${dutchId}`, { method: 'DELETE' });
      } catch (e) {
        failed = true;
        setBets(before);
        notify((e as Error).message, 'error');
        return;
      }
    },
    [notify, write, history, restore],
  );

  // BT-136: results marked one after another while the offer stands are offered together
  const [ppOffer, setPPOffer] = useState<PPOffer | null>(null);
  const offerResult = useCallback((to: PPOffer['to'], refs: PPOffer['refs']) => {
    if (!refs.length) return;
    const id = (r: PPOffer['refs'][number]) => `${r.batch}|${r.leg}|${r.bet ?? ''}`;
    const fresh = new Set(refs.map(id));
    setPPOffer((o) => ({ to, refs: [...(o?.to === to ? o.refs.filter((r) => !fresh.has(id(r))) : []), ...refs], at: Date.now() }));
  }, []);

  // undoing an edit patches the bet back (through update itself, without a new undo step)
  const updateRef = useRef<AppCtx['update'] | null>(null);
  const update = useCallback(
    async (id: string, raw: Partial<BetInput>, undo: UndoAs = false) => {
      // typed against the shown bet: amounts go back to the stored bet's scale (its units stay what was typed)
      const before = betsRef.current.find((b) => b.id === id);
      const tidied = tidyPatch(raw, namesRef.current);
      // BT-254: an undo (no step of its own) puts back exactly what was there
      const shownPatch = before && undo ? editLive(before, tidied) : tidied;
      const patch = before ? toStoredPatch(shownPatch, before, hypoUnitRef.current) : shownPatch;
      // BT-212: while its twin is the same bet, the edit is the twin's too
      const twinId = before?.pair ? twinsOf(before, nowMarked(), dutchNotesRef.current)?.get(id)?.id : undefined;
      const twin = betsRef.current.find((b) => b.id === twinId);
      const twinShown = before && twin ? mirrorPatch(atCurrentUnit(before, hypoUnitRef.current), twin, shownPatch) : null;
      const edits = [{ id, was: before, patch, shown: shownPatch }, ...(twin && twinShown ? [{ id: twin.id, was: twin, patch: toStoredPatch(twinShown, twin, hypoUnitRef.current), shown: twinShown }] : [])];
      // optimistic: show the change at once, put it back if the server refuses
      // (legs patched from the settle queue get the bet's existing leg ids until the server answers)
      // (updatedAt too, so the row reads as just changed until the server answers)
      const at = new Date().toISOString();
      const patched = (bs: Bet[]) =>
        bs.map((b) => {
          const p = edits.find((e) => e.id === b.id)?.patch;
          return p ? ({ ...b, ...p, updatedAt: at, legs: p.legs ? p.legs.map((l, i) => ({ ...l, id: b.legs[i]?.id ?? `new-${i}` })) : b.legs } as Bet) : b;
        });
      if (before) {
        setBets(patched);
        // the next edit of the same click must see what this one changed (whether the two are still the same)
        betsRef.current = patched(betsRef.current);
      }
      const from = before?.source;
      if (before && from?.kind === 'pp-legs' && (patch.result || patch.legs)) offerResult('batch', legsTouched(before, patch).map((leg) => ({ batch: from.batch, leg, bet: id })));
      const tokens = edits.map((e) => updates.begin(e.id));
      // the undo step is there at once (Z right after works); writes go in order, so its revert follows this edit
      let failed = false;
      if (undo && before) {
        const back = edits.map((e) => ({ id: e.id, patch: revertPatch(atCurrentUnit(e.was!, hypoUnitRef.current), e.shown) }));
        history.record({ label: undo.label ?? `Edited: ${describe(before)}`, key: undo.key ?? keyOf(before, betsRef.current), revert: () => (failed ? undefined : Promise.all(back.map((e) => updateRef.current?.(e.id, e.patch).catch(() => undefined)))) });
      }
      try {
        // both answers are shown at once: one bet banked by the server a moment before its twin would draw two rows
        const answers = await Promise.allSettled(edits.map((e) => write<Bet & { also?: Bet[] }>(`/api/bets/${e.id}`, { method: 'PATCH', body: JSON.stringify(e.patch) })));
        const refused = edits.filter((e, i) => answers[i]!.status === 'rejected' && e.was && updates.isLatest(e.id, tokens[i]!));
        if (refused.length) setBets((bs) => bs.map((b) => refused.find((e) => e.id === b.id)?.was ?? b));
        const saved = answers.map((a) => {
          if (a.status === 'rejected') return null;
          const { also = [], ...bet } = a.value;
          return { bet, also };
        });
        const { bet, also } = saved[0] ?? { bet: null, also: [] as Bet[] };
        // BT-116: other splits of its dutch the save banked or unbanked
        const newlyBanked = also.filter((x) => x.bankOnWin && x.banked && !betsRef.current.find((b) => b.id === x.id)?.banked);
        // a newer edit of this bet is in flight or done: its response (read after both writes) is the one to show
        const fresh = new Map(saved.flatMap((x, i) => (x ? [...(updates.isLatest(edits[i]!.id, tokens[i]!) ? [x.bet] : []), ...x.also] : [])).map((b) => [b.id, b]));
        setBets((bs) => bs.map((b) => fresh.get(b.id) ?? b));
        const no = answers.find((a) => a.status === 'rejected');
        if (no) throw no.reason;
        if (!bet) throw new Error('Not saved');
        // BT-87: the server banked it on its win ("Bank it if it wins"); BT-116: a dutch's won split
        if (before && bet.bankOnWin && bet.banked && !before.banked) notifyBanked(bet);
        for (const x of newlyBanked) notifyBanked(x);
        return bet;
      } catch (e) {
        failed = true;
        notify((e as Error).message, 'error');
        throw e;
      }
    },
    [notify, notifyBanked, updates, write, history, offerResult, nowMarked],
  );
  useEffect(() => {
    updateRef.current = update;
  }, [update]);

  const remove = useCallback(
    async (id: string, undo: UndoAs = {}) => {
      const before = betsRef.current;
      const gone = before.find((b) => b.id === id);
      setBets((bs) => bs.filter((b) => b.id !== id));
      // the undo step is there at once (Z right after works); writes go in order, so its restore follows the delete
      let failed = false;
      if (undo && gone) history.record({ label: undo.label ?? `Deleted: ${describe(gone)}`, key: undo.key ?? keyOf(gone, before), revert: () => (failed ? undefined : restore([gone])) });
      try {
        await write(`/api/bets/${id}`, { method: 'DELETE' });
      } catch (e) {
        failed = true;
        setBets(before);
        notify((e as Error).message, 'error');
        return;
      }
    },
    [notify, write, history, restore],
  );

  const undo = useCallback(() => {
    const step = history.undo();
    if (step) notify(`Undone: ${step.label}`, 'ok', false);
    else notify('Nothing to undo', 'error');
    return step;
  }, [history, notify]);
  const undoGroup = useCallback(<T,>(label: string, key: string | undefined, fn: () => Promise<T>) => history.group(label, key, fn), [history]);
  const settleAlso = useCallback(
    (fn: () => void, was = betsRef.current): AlsoSet | null => {
      fn();
      const now = betsRef.current;
      const changes = fillChanges(now, resultFills(was, now, nba.teams, sameNames));
      if (!changes.length) return null;
      const before = beforeOf(now, changes);
      const apply = (cs: SettleChange[]) => {
        for (const c of cs) {
          // BT-212: an edit of a bet has reached its twin already
          const b = betsRef.current.find((x) => x.id === c.id);
          if (b && (b.result !== c.result || c.legs?.some((l, i) => l.result !== b.legs[i]?.result))) void update(c.id, settlePatch(c)).catch(() => undefined);
        }
      };
      apply(changes);
      return { said: alsoText(changes.map((c) => describe(now.find((b) => b.id === c.id)!))), revert: () => apply(before) };
    },
    [update, nba.teams, sameNames],
  );
  const shareActuals = useCallback(
    <T,>(label: string, key: string | undefined, fn: () => Promise<T>) =>
      history.group(label, key, async () => {
        const was = betsRef.current;
        const out = await fn();
        // a bet just made is not in the ref before the next render
        const have = new Set(betsRef.current.map((b) => b.id));
        const made = (Array.isArray(out) ? out : [out]).filter((b): b is Bet => !!b && typeof b === 'object' && 'legs' in b && 'id' in b && !have.has(b.id as string));
        await Promise.all(
          actualFills(was, [...made, ...betsRef.current], nba.teams, sameNames).map((f) => {
            // read again each time: a fill on a bet reaches its twin by itself (BT-212), and a bet can have two of them
            const bet: Bet | undefined = [...betsRef.current, ...made].find((b) => b.id === f.bet);
            if (!bet || bet.legs[f.index]?.actual.trim()) return undefined;
            return update(bet.id, { legs: bet.legs.map((l, i) => (i === f.index ? { ...l, actual: f.actual } : l)) }, {}).catch(() => undefined);
          }),
        );
        const also = settleAlso(() => undefined, was);
        if (also) {
          history.record({ label, key, revert: also.revert });
          alsoSaid.current = { text: also.said, at: Date.now() };
        }
        return out;
      }),
    [history, update, settleAlso, nba.teams, sameNames],
  );
  const ungroupDutch = useCallback(
    async (bets: Bet[]) => {
      const label = `Ungrouped a dutch (${bets.length} bets)`;
      // BT-212: its twin with it
      const twins = twinRow(bets, nowMarked(), dutchNotesRef.current) ?? [];
      await history.group(label, undefined, () => Promise.all([...bets, ...twins].map((b) => update(b.id, { dutchId: null }, {}).catch(() => undefined))));
      notify(label);
    },
    [history, update, notify, nowMarked],
  );
  // the server halves the bets as they are stored, so nothing is shown until it answers
  const showSwap = useCallback((w: Swap) => {
    const out = new Set([...w.put.map((b) => b.id), ...w.gone]);
    setBets((bs) => [...w.put, ...bs.filter((b) => !out.has(b.id))].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0)));
    const notes = { ...dutchNotesRef.current };
    for (const id of w.notesGone) delete notes[id];
    for (const n of w.notes) notes[n.dutchId] = n;
    dutchNotesRef.current = notes;
    setDutchNotes(notes);
  }, []);
  const swapShot = useCallback(
    async (body: { split: string } | { join: string }, label: string) => {
      try {
        const { back, ...done } = await write<Swap & { back: Swap }>('/api/bets/split', { method: 'POST', body: JSON.stringify(body) });
        showSwap(done);
        history.record({
          label,
          key: `rollover:${'split' in body ? body.split : body.join}`,
          revert: async () => {
            try {
              await write('/api/bets/split', { method: 'PUT', body: JSON.stringify(back) });
              showSwap(back);
            } catch (e) {
              notify((e as Error).message, 'error');
            }
          },
        });
        notify(label);
      } catch (e) {
        notify((e as Error).message, 'error');
      }
    },
    [write, history, notify, showSwap],
  );
  const splitShot = useCallback((id: string) => swapShot({ split: id }, 'Split in half: two banked shots'), [swapShot]);
  const joinShot = useCallback((id: string) => swapShot({ join: id }, 'Joined back: one banked shot'), [swapShot]);
  const recordUndo = useCallback((step: UndoStep) => history.record(step), [history]);

  const byNewest = (a: MoneyEntry, b: MoneyEntry) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1);
  const saveEntry = useCallback(
    async (input: EntryInput, id?: string) => {
      const e = id
        ? await write<MoneyEntry>(`/api/money/${id}`, { method: 'PATCH', body: JSON.stringify(input) })
        : await write<MoneyEntry>('/api/money', { method: 'POST', body: JSON.stringify(input) });
      setEntries((es) => [...es.filter((x) => x.id !== e.id), e].sort(byNewest));
      return e;
    },
    [write],
  );
  const removeEntry = useCallback(
    (e: MoneyEntry) => {
      setEntries((es) => es.filter((x) => x.id !== e.id));
      let failed = false;
      write(`/api/money/${e.id}`, { method: 'DELETE' }).catch((err: Error) => {
        failed = true;
        setEntries((es) => [...es.filter((x) => x.id !== e.id), e].sort(byNewest));
        notify(err.message, 'error');
      });
      return async () => {
        if (failed) return;
        const { id, createdAt, updatedAt: _u, ...input } = e;
        void _u;
        const back = await write<MoneyEntry>('/api/money', { method: 'POST', body: JSON.stringify({ ...input, restore: { id, createdAt } }) });
        setEntries((es) => [...es.filter((x) => x.id !== back.id), back].sort(byNewest));
      };
    },
    [notify, write],
  );
  // BT-138
  const ladderWins = useMemo(() => new Map([...dutchWins(shown, dutchNotes, names), ...ppWins(batches, hypoUnit), ...betWins(shown, dutchNotes, names)].map((w) => [w.key, w])), [shown, dutchNotes, names, batches, hypoUnit]);
  const startedLadders = useMemo(() => new Map([...waitingWins(waitingLadders, shown), ...laddersByWin(shown)]), [shown, waitingLadders]);
  // reminded of: double dutch wins and PPs (other wins start one from their row), not put aside for a ladder already
  const readyLadders = useMemo(
    () => readyWins([...ladderWins.values()].filter((w) => w.from.source.kind !== 'bet-win'), shown, [...ladderDismissed, ...waitingLadders.flatMap(seedWins)]),
    [ladderWins, shown, ladderDismissed, waitingLadders],
  );
  const putSeed = useCallback(
    async (seed: LadderSeed, on: boolean) => {
      const show = (v: boolean) => setSeeds((all) => [...all.filter((x) => x.id !== seed.id), ...(v ? [seed] : [])]);
      show(on);
      try {
        await write('/api/ladder-seeds', { method: on ? 'PUT' : 'DELETE', body: JSON.stringify(on ? seed : { id: seed.id }) });
      } catch (e) {
        show(!on);
        notify((e as Error).message, 'error');
      }
    },
    [write, notify],
  );
  const saveLadderSeed = useCallback(
    (seed: LadderSeed) => {
      history.record({ label: `Ladder started: ${formatMoney(seed.amount, seed.money)}`, revert: () => putSeed(seed, false) });
      void putSeed(seed, true);
      notify(`Ladder started: ${formatMoney(seed.amount, seed.money)} is in it. Add its first bet on the Ladders page when you want.`);
    },
    [history, putSeed, notify],
  );
  const removeLadderSeed = useCallback(
    (seed: LadderSeed) => {
      history.record({ label: `Removed a ladder of ${formatMoney(seed.amount, seed.money)}`, revert: () => putSeed(seed, true) });
      void putSeed(seed, false);
      notify(`Ladder removed: ${formatMoney(seed.amount, seed.money)} is back.`);
    },
    [history, putSeed, notify],
  );
  const dropLadderSeed = useCallback(
    (ladderId: string) => {
      // BT-180: and the money put into it since
      for (const seed of ladderSeeds.filter((s) => s.id === ladderId || s.into === ladderId)) {
        history.record({ label: `Removed a ladder of ${formatMoney(seed.amount, seed.money)}`, revert: () => putSeed(seed, true) });
        void putSeed(seed, false);
      }
    },
    [history, ladderSeeds, putSeed],
  );
  const changeLadderSeeds = useCallback(
    (label: string, put: LadderSeed[], gone: LadderSeed[]) => {
      const before = [...ladderSeeds.filter((s) => put.some((p) => p.id === s.id)), ...gone];
      const swap = async (now: LadderSeed[], was: LadderSeed[]) => {
        const out = new Set([...now, ...was].map((s) => s.id));
        const show = (list: LadderSeed[]) => setSeeds((all) => [...all.filter((s) => !out.has(s.id)), ...list]);
        show(now);
        try {
          await write('/api/ladder-seeds', { method: 'POST', body: JSON.stringify({ put: now, gone: was.filter((s) => !now.some((n) => n.id === s.id)).map((s) => s.id) }) });
        } catch (e) {
          show(was);
          notify((e as Error).message, 'error');
        }
      };
      history.record({ label, revert: () => swap(before, put) });
      void swap(put, before);
      notify(label);
    },
    [history, ladderSeeds, write, notify],
  );
  const cancelLadderSeed = useCallback(
    ({ into: _i, ...seed }: LadderSeed) => {
      void _i;
      changeLadderSeeds(`Ladder cancelled: ${formatMoney(seed.amount, seed.money)} is back`, [{ ...seed, cancelled: todayISO() }], []);
    },
    [changeLadderSeeds],
  );
  // BT-142: `now` in place of `was` (undefined: not there); put back if the server refuses
  const putPlanned = useCallback(
    async (id: string, now: PlannedBet | undefined, was: PlannedBet | undefined, end?: PlanEnd) => {
      const show = (p: PlannedBet | undefined) => setPlannedBets((all) => [...all.filter((x) => x.id !== id), ...(p ? [p] : [])]);
      show(now);
      try {
        await write('/api/planned-bets', { method: now ? 'PUT' : 'DELETE', body: JSON.stringify(now ?? { id, ...end }) });
      } catch (e) {
        show(was);
        notify((e as Error).message, 'error');
      }
    },
    [write, notify],
  );
  const savePlannedBet = useCallback(
    (p: PlannedBet, was?: PlannedBet) => {
      const label = `${was ? 'Planned bet changed' : 'Planned'}: ${p.selection}`;
      history.record({ label, revert: () => putPlanned(p.id, was, p) });
      void putPlanned(p.id, p, was);
      notify(was ? label : `${label}. It waits on the Planned tab.`);
    },
    [history, putPlanned, notify],
  );
  const removePlannedBet = useCallback(
    (p: PlannedBet, end?: PlanEnd) => {
      const label = `Not planned any more: ${p.selection}`;
      history.record({ label, revert: () => putPlanned(p.id, p, undefined) });
      void putPlanned(p.id, undefined, p, end);
      notify(label);
    },
    [history, putPlanned, notify],
  );
  // BT-146: the same for the skipped bets
  const skippedBets = useMemo(() => skipped.map((x) => ({ ...x, bet: { ...x.bet, ...(x.bet.stake == null ? {} : atCurrentUnit({ ...x.bet, stake: x.bet.stake }, hypoUnit)) } })), [skipped, hypoUnit]);
  const putSkipped = useCallback(
    async (id: string, now: SkippedBet | undefined, was: SkippedBet | undefined) => {
      const show = (x: SkippedBet | undefined) => setSkipped((all) => [...all.filter((y) => y.id !== id), ...(x ? [x] : [])]);
      show(now);
      try {
        await write('/api/skipped-bets', { method: now ? 'PUT' : 'DELETE', body: JSON.stringify(now ?? { id }) });
      } catch (e) {
        show(was);
        notify((e as Error).message, 'error');
      }
    },
    [write, notify],
  );
  const saveSkippedBet = useCallback(
    (raw: SkippedBet, was?: SkippedBet) => {
      const x = { ...raw, bet: tidyPatch(raw.bet as BetInput, namesRef.current) as SkippedBet['bet'] };
      const name = describe(asBet(x));
      const label = !was ? `Skipped: ${name} (${x.why})` : was.result !== x.result ? (x.result === 'pending' ? `Result cleared: ${name}` : `${SKIP_RESULT_LABEL[x.result]}: ${name}`) : `Skipped bet changed: ${name}`;
      history.record({ label, revert: () => putSkipped(x.id, was, x) });
      void putSkipped(x.id, x, was);
      notify(label);
    },
    [history, putSkipped, notify],
  );
  // BT-322: from the skipped bets as stored: the ones shown have their stake at today's 1u
  const writeWolves = useCallback(() => {
    const fix = findWolves(allBets, plannedBets, skipped);
    const n = wolvesCount(fix);
    const said = `"Wolves" written in ${n} ${n === 1 ? 'place' : 'places'}`;
    void history
      .group(said, undefined, () =>
        Promise.all([
          ...fix.bets.map(({ bet, patch }) => update(bet.id, patch, {}).catch(() => undefined)),
          ...fix.planned.map(({ was, now }) => (history.record({ label: said, revert: () => putPlanned(now.id, was, now) }), putPlanned(now.id, now, was))),
          ...fix.skipped.map(({ was, now }) => (history.record({ label: said, revert: () => putSkipped(now.id, was, now) }), putSkipped(now.id, now, was))),
        ]),
      )
      .then(() => notify(said, 'ok', true));
  }, [history, update, putPlanned, putSkipped, notify, allBets, plannedBets, skipped]);
  const renameSpot = useCallback(
    (from: string, to: string) => {
      const said = `${SPOT} “${from}” is now “${to}”`;
      const inBets = renameIn(allBets, from, to);
      const inPlan = renamePlanned(plannedBets, from, to);
      void history
        .group(said, undefined, () =>
          Promise.all([
            ...inBets.map((c) => update(c.id, c.patch, {}).catch(() => undefined)),
            ...inPlan.map((now) => {
              const was = plannedBets.find((p) => p.id === now.id);
              history.record({ label: said, revert: () => putPlanned(now.id, was, now) });
              return putPlanned(now.id, now, was);
            }),
          ]),
        )
        .then(() => notify(said));
    },
    [history, update, putPlanned, notify, allBets, plannedBets],
  );
  const removeSkippedBet = useCallback(
    (x: SkippedBet) => {
      const label = `Skipped bet removed: ${describe(asBet(x))}`;
      history.record({ label, revert: () => putSkipped(x.id, x, undefined) });
      void putSkipped(x.id, undefined, x);
      notify(label);
    },
    [history, putSkipped, notify],
  );
  const dutchLadders = useMemo(() => new Map([...waitingWins(waitingLadders, shown).flatMap(([k, id]) => (k.startsWith('dutch:') ? [[k.slice('dutch:'.length), id] as const] : [])), ...laddersOfDutches(shown)]), [shown, waitingLadders]);
  const setLadderDismissed = useCallback(
    (win: Pick<ReadyWin, 'key' | 'name'>, dismissed: boolean) => {
      const put = async (on: boolean) => {
        const show = (v: boolean) => setDismissed((ks) => [...ks.filter((k) => k !== win.key), ...(v ? [win.key] : [])]);
        show(on);
        try {
          await write('/api/ladder-ready', { method: 'PUT', body: JSON.stringify({ key: win.key, dismissed: on }) });
        } catch (e) {
          show(!on);
          notify((e as Error).message, 'error');
        }
      };
      history.record({ label: `${win.key.startsWith('dutch:') ? 'Kept as a plain win:' : 'Dismissed: ladder from'} ${win.name}`, revert: () => put(!dismissed) });
      void put(dismissed);
      notify(`${win.key.startsWith('dutch:') ? 'Kept as a plain win' : 'Dismissed'}. "Start ladder" stays where the win is.`);
    },
    [write, notify, history],
  );
  const today = todayISO();
  // BT-30: placed PP tickets are money too
  const bankroll = useMemo(() => computeBankroll(entries, shown, today, ticketMoney(batches, entries), waitingLadders), [entries, shown, today, batches, waitingLadders]);

  // BT-76: missions
  const byEnd = (a: Mission, b: Mission) => (a.endDate !== b.endDate ? (a.endDate < b.endDate ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1);
  const putMission = useCallback((m: Mission) => setMissions((ms) => [...ms.filter((x) => x.id !== m.id), m].sort(byEnd)), []);
  const missionTurn = useMissionTurn(missions);
  const missionMarks = useMemo(() => computeMissionMarks(missions, allBets, today, missionTurn), [missions, allBets, today, missionTurn]);
  const saveMission = useCallback(
    async (input: Partial<MissionInput>, id?: string) => {
      const m = id
        ? await write<Mission>(`/api/missions/${id}`, { method: 'PATCH', body: JSON.stringify(input) })
        : await write<Mission>('/api/missions', { method: 'POST', body: JSON.stringify(input) });
      putMission(m);
      return m;
    },
    [write, putMission],
  );
  const removeMission = useCallback(
    async (m: Mission) => {
      setMissions((ms) => ms.filter((x) => x.id !== m.id));
      let failed = false;
      history.record({
        label: `Deleted mission: ${m.task.slice(0, 60)}`,
        revert: async () => {
          if (failed) return;
          const { id, createdAt, updatedAt: _u, ...input } = m;
          void _u;
          putMission(await write<Mission>('/api/missions', { method: 'POST', body: JSON.stringify({ ...input, restore: { id, createdAt } }) }));
        },
      });
      try {
        await write(`/api/missions/${m.id}`, { method: 'DELETE' });
      } catch (e) {
        failed = true;
        putMission(m);
        notify((e as Error).message, 'error');
      }
    },
    [write, notify, history, putMission],
  );
  const unclaimMission = useCallback(
    async (m: Mission) => {
      const r = await write<{ mission: Mission; entryId: string | null }>(`/api/missions/${m.id}/claim`, { method: 'DELETE' }).catch((e: Error) => {
        notify(e.message, 'error');
        throw e;
      });
      if (r.entryId) setEntries((es) => es.filter((x) => x.id !== r.entryId));
      putMission(r.mission);
    },
    [write, notify, putMission],
  );
  const claimMission = useCallback(
    async (m: Mission) => {
      const r = await write<{ mission: Mission; entry: MoneyEntry }>(`/api/missions/${m.id}/claim`, { method: 'POST', body: JSON.stringify({ date: todayISO() }) }).catch((e: Error) => {
        notify(e.message, 'error');
        throw e;
      });
      setEntries((es) => [...es.filter((x) => x.id !== r.entry.id), r.entry].sort(byNewest));
      putMission(r.mission);
      history.record({ label: `Claimed: ${m.task.slice(0, 60)}`, revert: () => unclaimMission(r.mission).catch(() => undefined) });
    },
    [write, notify, history, putMission, unclaimMission],
  );

  const batchesRef = useRef(batches);
  useEffect(() => {
    batchesRef.current = batches;
  }, [batches]);
  const byPlaced = (a: PPBatch, b: PPBatch) => (a.placedDate !== b.placedDate ? (a.placedDate < b.placedDate ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1);
  // BT-31: a batch's writes go one after another (ticking ~100 PPs, settling ~30 legs fast): a whole-batch PUT never
  // overtakes a newer one, and only the newest write's answer is shown.
  const ppQueue = useRef(new Map<string, Promise<unknown>>());
  const [ppGate] = useState(latestGate);
  const queued = useCallback(<T,>(batchId: string, run: () => Promise<T>): Promise<T> => {
    const p = track(() => (ppQueue.current.get(batchId) ?? Promise.resolve()).catch(() => undefined).then(run));
    ppQueue.current.set(batchId, p);
    return p;
  }, [track]);
  const saveBatch = useCallback(
    async (input: BatchInput, id?: string, strict: boolean | 'at-once' = false) => {
      const before = id && strict !== true ? batchesRef.current.find((b) => b.id === id) : undefined;
      if (before) setBatches((bs) => bs.map((b) => (b.id === id ? { ...b, ...input } : b)));
      const token = id ? ppGate.begin(id) : 0;
      try {
        const saved = id
          ? await queued(id, async () => {
              // the stamp is read when its turn comes: after the answers of this page's own writes before it
              const r = await write<PPBatch>(`/api/pp/${id}`, { method: 'PUT', body: JSON.stringify(strict ? { ...input, expect: ppStamps.current.get(id) ?? '' } : input) });
              ppStamps.current.set(id, r.updatedAt);
              return r;
            })
          : await write<PPBatch>('/api/pp', { method: 'POST', body: JSON.stringify(input) });
        if (!id) ppStamps.current.set(saved.id, saved.updatedAt);
        if (!id || ppGate.isLatest(id, token)) setBatches((bs) => [...bs.filter((b) => b.id !== saved.id), saved].sort(byPlaced));
        return saved;
      } catch (e) {
        const latest = !!id && ppGate.isLatest(id, token);
        if (before && latest) setBatches((bs) => bs.map((b) => (b.id === id ? before : b)));
        if (!strict) notify((e as Error).message, 'error');
        else if ((before && !latest) || (e instanceof ApiError && (e.status === 409 || e.status === 404))) {
          // what the server has, once this page's later writes to the batch are in it
          await ppQueue.current.get(id!)?.catch(() => undefined);
          await api<PPBatch[]>('/api/pp').then(loadBatches).catch(() => undefined);
        }
        throw e;
      }
    },
    [notify, write, queued, ppGate, loadBatches],
  );
  const patchPPLeg = useCallback(
    async (batchId: string, legId: string, patch: Partial<Pick<PPLeg, 'result' | 'actual' | 'note'>>) => {
      const apply = (bs: PPBatch[], p: typeof patch) => bs.map((b) => (b.id === batchId ? { ...b, legs: b.legs.map((l) => (l.id === legId ? { ...l, ...p } : l)) } : b));
      const old = batchesRef.current.find((b) => b.id === batchId)?.legs.find((l) => l.id === legId);
      setBatches((bs) => apply(bs, patch));
      ppGate.begin(batchId);
      try {
        await queued(batchId, async () => {
          const r = await write<{ updatedAt?: string }>(`/api/pp/${batchId}/legs/${legId}`, { method: 'PATCH', body: JSON.stringify(patch) });
          if (r.updatedAt) ppStamps.current.set(batchId, r.updatedAt);
        });
      } catch (e) {
        if (old) setBatches((bs) => apply(bs, { result: old.result, actual: old.actual, note: old.note }));
        notify((e as Error).message, 'error');
      }
    },
    [notify, write, queued, ppGate],
  );
  const acceptOffer = () => {
    const o = ppOffer;
    setPPOffer(null);
    if (!o) return;
    const all = batchesRef.current;
    if (o.to === 'bets') {
      const before = betsRef.current;
      let now = before;
      for (const r of o.refs) {
        const leg = all.find((b) => b.id === r.batch)?.legs.find((l) => l.id === r.leg);
        if (!leg) continue;
        for (const c of betChanges(now, r.batch, leg).changes)
          now = now.map((b) => (b.id === c.id ? applyChange(b, c) : b));
      }
      const changed = now.filter((b, i) => b !== before[i]);
      if (!changed.length) return;
      const apply = (cs: SettleChange[]) => {
        for (const c of cs) void update(c.id, settlePatch(c)).catch(() => undefined);
      };
      const changes = changed.map((b): SettleChange => ({ id: b.id, result: b.result, cashout: b.cashout, ...(b.type === 'combination' ? { legs: b.legs, odds: b.odds, fullOdds: b.fullOdds ?? null } : {}) }));
      const back = undoChanges(before, changes);
      const also = settleAlso(() => apply(changes));
      const label = `${changed.length === 1 ? `Also marked on your bet: ${describe(changed[0]!)}` : `Also marked on your ${changed.length} bets`}${also ? ` · ${also.said}` : ''}`;
      history.record({
        label,
        key: keyOf(changed[0]!, before),
        revert: () => {
          also?.revert();
          apply(back);
        },
      });
      return notify(label);
    }
    for (const id of new Set(o.refs.map((r) => r.batch))) {
      const batch = all.find((b) => b.id === id);
      if (!batch) continue;
      let legs = batch.legs;
      for (const r of o.refs) {
        const bet = r.batch === id ? betsRef.current.find((b) => b.id === r.bet) : undefined;
        if (bet) legs = legs.map((l) => (l.id === r.leg ? (legFromBet(bet, id, l) ?? l) : l));
      }
      const was = batch.legs.filter((l, i) => l !== legs[i]);
      if (!was.length) continue;
      /** Puts these legs on the batch as it is then: only what they change, a leg at a time when that is just its result. */
      const put = (next: PPLeg[]) => {
        const cur = batchesRef.current.find((b) => b.id === id);
        if (!cur) return;
        const { id: _i, createdAt: _c, updatedAt: _u, ...input } = cur;
        void [_i, _c, _u];
        const by = new Map(next.map((l) => [l.id, l]));
        if (next.every((l) => cur.legs.find((x) => x.id === l.id)?.parts === l.parts)) for (const l of next) void patchPPLeg(id, l.id, { result: l.result });
        else
          void saveBatch({ ...input, legs: cur.legs.map((l) => { const n = by.get(l.id); return n ? { ...l, result: n.result, parts: n.parts, odds: n.odds, fullOdds: n.fullOdds } : l; }) }, id, 'at-once').catch((e: Error) => notify(`Not marked on the batch: ${e.message}`, 'error'));
      };
      put(legs.filter((l, i) => l !== batch.legs[i]));
      const label = `Also marked on ${batch.name}: ${was.length === 1 ? was[0]!.selection || 'leg' : `${was.length} legs`}`;
      history.record({ label, revert: () => put(was) });
      notify(label);
    }
  };
  const removeBatch = useCallback(
    async (b: PPBatch) => {
      setBatches((bs) => bs.filter((x) => x.id !== b.id));
      try {
        await write(`/api/pp/${b.id}`, { method: 'DELETE' });
      } catch (e) {
        setBatches((bs) => [...bs, b].sort(byPlaced));
        notify((e as Error).message, 'error');
        throw e;
      }
      return async () => {
        const { id, createdAt, updatedAt: _u, ...input } = b;
        void _u;
        const back = await write<PPBatch>('/api/pp', { method: 'POST', body: JSON.stringify({ ...input, restore: { id, createdAt } }) });
        ppStamps.current.set(back.id, back.updatedAt);
        setBatches((bs) => [...bs.filter((x) => x.id !== back.id), back].sort(byPlaced));
      };
    },
    [notify, write],
  );

  const index = useMemo(() => buildIndex(bets, missions, [...plannedBets, ...bets.flatMap((b) => b.ladder?.planned ?? [])]), [bets, missions, plannedBets]);
  // BT-73: a label typed on a dutch is suggested like any other
  const listFor = useCallback((field: 'sport' | 'book' | 'market' | 'spot', sport?: string, game?: string) => (field === 'spot' ? openTop(index, field, sport === 'all' ? Infinity : 8) : field === 'market' ? openTop(index, field, 8, { sport, game }) : openAll(index, field)), [index]);
  const suggestFor = useCallback(
    (field: Field, query: string, sport?: string, game?: string, market?: string) => {
      const out = suggest(index, field, query, { sport, game, market });
      if (field !== 'label') return out;
      const have = new Set(out.map(normalize));
      const q = normalize(query);
      for (const n of Object.values(dutchNotes)) {
        const l = n.label ?? '';
        if (!l || have.has(normalize(l)) || !normalize(l).includes(q)) continue;
        have.add(normalize(l));
        out.push(l);
      }
      return out;
    },
    [index, dutchNotes],
  );
  const defaults = useMemo(() => lastUsed(shown), [shown]);
  const presets = useMemo(() => stakePresets(shown), [shown]);

  const saveUnits = useCallback(
    async (next: UnitSettings) => {
      const before = units;
      setUnits(next);
      try {
        setUnits(await write<UnitSettings>('/api/units', { method: 'PUT', body: JSON.stringify(next) }));
      } catch (e) {
        setUnits(before);
        notify((e as Error).message, 'error');
        throw e;
      }
    },
    [units, write, notify],
  );
  const saveAppSettings = useCallback(
    async (next: AppSettings) => {
      setAppSettings(next);
      try {
        setAppSettings(await write<AppSettings>('/api/settings', { method: 'PUT', body: JSON.stringify(next) }));
      } catch (e) {
        setAppSettings(appSettings);
        notify((e as Error).message, 'error');
      }
    },
    [appSettings, write, notify],
  );
  const changeSameNames = useCallback(
    (changes: Record<string, string | null>, label: string) => {
      const back = changesBack(sameNames, changes);
      const put = async (now: Record<string, string | null>, was: Record<string, string | null>) => {
        setSameNames((all) => withChanges(all, now));
        try {
          await write('/api/same-names', { method: 'PUT', body: JSON.stringify(now) });
        } catch (e) {
          setSameNames((all) => withChanges(all, was));
          notify((e as Error).message, 'error');
        }
      };
      history.record({ label, revert: () => put(back, changes) });
      void put(changes, back);
      notify(label);
    },
    [sameNames, write, notify, history],
  );
  const changeWatched = useCallback(
    (changes: WatchedChanges, label: string) => {
      const back: WatchedChanges = Object.fromEntries(Object.keys(changes).map((k) => [k, watched[k] ?? null]));
      const put = async (now: WatchedChanges, was: WatchedChanges) => {
        setWatched((all) => withWatched(all, now));
        try {
          await write('/api/watched', { method: 'PUT', body: JSON.stringify(now) });
        } catch (e) {
          setWatched((all) => withWatched(all, was));
          notify((e as Error).message, 'error');
        }
      };
      history.record({ label, revert: () => put(back, changes) });
      void put(changes, back);
    },
    [watched, write, notify, history],
  );
  // BT-246: the answer has every bet it changed, and the notes
  const sendResults = useCallback(
    async (method: 'POST' | 'PUT', body: unknown) => {
      const r = await write<{ bets: Bet[]; notes: ResultNote[] }>('/api/results', { method, body: JSON.stringify(body) });
      const fresh = new Map(r.bets.map((b) => [b.id, b]));
      if (fresh.size) setBets((bs) => bs.map((b) => fresh.get(b.id) ?? b));
      if (r.notes.length) setResultNotes((all) => [...all.filter((n) => !r.notes.some((x) => x.id === n.id)), ...r.notes]);
      return r.bets;
    },
    [write],
  );
  const settling = useRef(false);
  const namesMoved = useRef(false);
  const [readAgain, setReadAgain] = useState(0);
  // once the bets and the schedule are here, again when it has new scores, and when a name was joined (BT-276); never on an edit
  useEffect(() => {
    if (!loaded || !schedule.games.length) return;
    if (settling.current) return void (namesMoved.current = true);
    const context: ResultsContext = { ...nba, notes: resultNotes, names: namesRef.current, sameNames, dutchNotes: dutchNotesRef.current, roster: rosterRef.current };
    settling.current = true;
    const read = async () => {
      // BT-361: which game an open pick that names none is on
      if (!context.roster && asksRoster(betsRef.current, context)) context.roster = await askRoster();
      // BT-247: the box scores first, so a night is one notice; without them the moneylines still come in
      const ids = boxesNeeded(betsRef.current, context);
      const reading: Promise<BoxScores | undefined> = ids.length ? readBoxes(`/api/box-scores?ids=${ids.join(',')}&v=${BOX_VERSION}`) : Promise.resolve({});
      // BT-343: and the ones read before that can have been corrected since
      const due = checkDue();
      const old = due ? gamesToCheck(betsRef.current, context) : [];
      const checking = old.length ? readBoxes(`/api/box-scores?ids=${old.join(',')}&v=${BOX_VERSION}&again=1`) : Promise.resolve(undefined);
      const [first, checked] = await Promise.all([reading, checking]);
      // the ones read for the first time are as fresh
      if (checked || (due && ids.length && first && !old.length)) localStorage.setItem(CHECKED_KEY, String(Date.now()));
      const boxes = first || checked ? { ...first, ...checked } : undefined;
      const fixes = checked ? planFixes(betsRef.current, { ...context, boxes: checked }) : [];
      const all = withFound(betsRef.current, fixes);
      const notes = planResults(all, { ...context, boxes, asked: ids });
      // BT-257: what the box scores say of each leg, kept on it (the server takes 500 at once; the rest on the next visit)
      const found = [...fixes, ...planHad(all, { ...context, boxes }), ...planFacts(all, { ...context, boxes })].slice(0, 500);
      if (!notes.length && !found.length) return;
      const changed = await sendResults('POST', { notes, found });
      // BT-136: like a result marked by hand, offered to the PP batch the bet came from
      const refs = changed.flatMap((b) => {
        const was = all.find((x) => x.id === b.id);
        const from = b.source;
        return was && from?.kind === 'pp-legs' ? legsTouched(was, b).map((leg) => ({ batch: from.batch, leg, bet: b.id })) : [];
      });
      offerResult('batch', refs);
    };
    read()
      .catch((e: Error) => notify(`The results that came in were not saved: ${e.message}`, 'error'))
      .finally(() => {
        settling.current = false;
        // it came while the last ones were being read
        if (namesMoved.current) setReadAgain((n) => n + 1);
        namesMoved.current = false;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, schedule, sameNames, readAgain]);
  // BT-343: a number the scorer corrected while the game is on, for the bets still open: looked at when the page opens or comes back, and every few minutes
  const lookedAt = useRef(0);
  useEffect(() => {
    if (!loaded || !schedule.games.length) return;
    const look = async () => {
      if (document.hidden || Math.abs(Date.now() - lookedAt.current) < LIVE_LOOK_MS) return;
      const picks = openHad(betsRef.current, { ...nba, notes: [], names: namesRef.current, sameNames, roster: rosterRef.current }, Date.now());
      const ids = [...new Set(picks.flatMap((p) => p.games))].slice(0, MAX_NOW);
      if (!ids.length) return;
      lookedAt.current = Date.now();
      const boxes = await readBoxes(`/api/box-now?ids=${ids.join(',')}`);
      const found = boxes ? correctedNow(picks, boxes) : [];
      if (!found.length) return;
      const changed = await sendResults('POST', { notes: [], found });
      const words = changed.flatMap((b) => changedWords([b]).map((w) => `${describe(b)}: ${w}`));
      if (words.length) notify(`Stat changed · ${[...new Set(words)].join(' · ')}`);
    };
    const run = () => void look().catch((e: Error) => notify(`A corrected number was not saved: ${e.message}`, 'error'));
    run();
    const timer = setInterval(run, LIVE_LOOK_MS);
    document.addEventListener('visibilitychange', run);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', run);
    };
  }, [loaded, schedule, nba, sameNames, sendResults, notify]);
  const undoResults = useCallback((ids: string[]) => void sendResults('PUT', { undo: ids }).catch((e: Error) => notify(e.message, 'error')), [sendResults, notify]);
  const seeResults = useCallback(
    (ids: string[]) => {
      const show = (seen: boolean) => setResultNotes((all) => all.map((n) => (ids.includes(n.id) ? { ...n, seen } : n)));
      show(true);
      sendResults('PUT', { seen: ids }).catch((e: Error) => {
        show(false);
        notify(e.message, 'error');
      });
    },
    [sendResults, notify],
  );
  const answerResult = useCallback(
    (ask: Ask, yes: boolean) => {
      const changes = answerAsk(ask, betsRef.current, yes);
      void undoGroup(yes ? 'Won by the lead' : 'Lost, no lead', undefined, () => Promise.all(changes.map((c) => update(c.id, settlePatch(c), {}).catch(() => undefined))));
    },
    [undoGroup, update],
  );
  const answerBox = useCallback(
    (betId: string, index: number, use: boolean) => {
      const names = { teams: nba.teams, sameNames };
      const plan = (use ? takeBox : keepTyped)(betsRef.current, betId, index, names);
      void undoGroup(use ? 'Number taken from the box score' : 'Typed number kept', `bet:${betId}`, () => Promise.all(plan.map((p) => update(p.id, p.patch, {}).catch(() => undefined))));
    },
    [undoGroup, update, nba, sameNames],
  );
  const setPotential = useCallback(
    (betId: string, index: number, pot: number | null) => {
      const on = sameTyped(betsRef.current, betId, index, nba.teams, sameNames);
      const ids = [...new Set(on.map((x) => x.bet.id))];
      void undoGroup('Potential assists saved', `bet:${betId}`, () =>
        Promise.all(ids.map((id) => update(id, { legs: on.find((x) => x.bet.id === id)!.bet.legs.map((l, i) => (on.some((x) => x.bet.id === id && x.index === i) ? { ...l, facts: { ...l.facts, pot: pot ?? undefined } } : l)) }, {}).catch(() => undefined))),
      );
    },
    [undoGroup, update, nba, sameNames],
  );
  const setLabelTone = useCallback(
    async (label: string, tone: LabelTone) => {
      const before = labelTonesRef.current;
      const next = withTone(before, label, tone);
      if (next === before) return;
      labelTonesRef.current = next;
      setLabelTones(next);
      try {
        await write<LabelTones>('/api/label-tones', { method: 'PUT', body: JSON.stringify(next) });
      } catch (e) {
        labelTonesRef.current = before;
        setLabelTones(before);
        notify((e as Error).message, 'error');
      }
    },
    [write, notify],
  );
  const setLowestBet = useCallback(
    async (book: string, amount: number) => {
      setLowestBets((all) => withLowest(all, book, amount));
      try {
        setLowestBets(await write<LowestBets>('/api/lowest-bets', { method: 'PUT', body: JSON.stringify({ book, amount }) }));
      } catch (e) {
        notify((e as Error).message, 'error');
        const saved = await api<LowestBets>('/api/lowest-bets').catch(() => null);
        if (saved) setLowestBets(saved);
      }
    },
    [write, notify],
  );
  const applyUnits = useCallback(
    async (money: Money) => {
      const { updated } = await write<{ updated: number }>('/api/units/apply', { method: 'POST', body: JSON.stringify({ money }) });
      setBets(await api<Bet[]>('/api/bets'));
      return updated;
    },
    [write],
  );
  const restoreRescale = useCallback(async () => {
    const { restored } = await write<{ restored: number }>('/api/repair/rescale', { method: 'POST' });
    setBets(await api<Bet[]>('/api/bets'));
    return restored;
  }, [write]);

  const saveDutchNoteRef = useRef<((dutchId: string, patch: DutchNotePatch, kind?: 'dutch' | 'rollover', undoable?: boolean) => Promise<void>) | null>(null);
  const saveDutchNote = useCallback(
    async (dutchId: string, patch: DutchNotePatch, kind: 'dutch' | 'rollover' = 'dutch', undoable = true) => {
      const before = dutchNotesRef.current;
      // BT-212: its twin's too, while they are the same
      const twin = twinGroup(dutchId, nowMarked(), before);
      const ids = [dutchId, ...(twin ? [twin] : [])];
      const back = revertDutchPatch(before[dutchId], dutchId, patch);
      const next = { ...before, ...Object.fromEntries(ids.map((id) => [id, applyDutchPatch(before[id], id, patch)])) };
      dutchNotesRef.current = next;
      setDutchNotes(next);
      let failed = false;
      if (undoable) history.record({ label: kind === 'rollover' ? 'Rollover label / notes edited' : 'Dutch label / notes edited', key: `${kind}:${dutchId}`, revert: () => (failed ? undefined : saveDutchNoteRef.current?.(dutchId, back, kind, false)) });
      try {
        await Promise.all(ids.map((id) => write<DutchNote>('/api/dutch-notes', { method: 'PUT', body: JSON.stringify({ dutchId: id, ...patch }) })));
      } catch (e) {
        failed = true;
        dutchNotesRef.current = { ...dutchNotesRef.current, ...Object.fromEntries(ids.map((id) => [id, applyDutchPatch(dutchNotesRef.current[id], id, back)])) };
        setDutchNotes(dutchNotesRef.current);
        notify((e as Error).message, 'error');
      }
    },
    [write, notify, history, nowMarked],
  );
  useEffect(() => {
    saveDutchNoteRef.current = saveDutchNote;
  }, [saveDutchNote]);

  // BT-93: a day's note; nothing to save when the text did not change
  const saveDayNoteRef = useRef<((date: string, text: string, undoable?: boolean) => Promise<void>) | null>(null);
  const saveDayNote = useCallback(
    async (date: string, text: string, undoable = true) => {
      const before = dayNotesRef.current[date] ?? '';
      if (cleanNote(text) === before) return;
      dayNotesRef.current = withNote(dayNotesRef.current, date, text);
      setDayNotes(dayNotesRef.current);
      let failed = false;
      if (undoable) history.record({ label: before ? 'Day note edited' : 'Day note added', key: `day:${date}`, revert: () => (failed ? undefined : saveDayNoteRef.current?.(date, before, false)) });
      try {
        await write<DayNote>('/api/day-notes', { method: 'PUT', body: JSON.stringify({ date, text }) });
      } catch (e) {
        failed = true;
        dayNotesRef.current = withNote(dayNotesRef.current, date, before);
        setDayNotes(dayNotesRef.current);
        notify((e as Error).message, 'error');
      }
    },
    [write, notify, history],
  );
  useEffect(() => {
    saveDayNoteRef.current = saveDayNote;
  }, [saveDayNote]);

  const addGameLink = useCallback(
    async (game: string, date: string, url: string) => {
      const r = addLink(gameLinks, game, date, url);
      if (!r.ok) return r.error;
      const before = gameLinks;
      // on the list as it is by now: several can be added in one go
      setGameLinks((ls) => {
        const now = addLink(ls, game, date, url);
        return now.ok ? now.links : ls;
      });
      try {
        await write<GameLink>('/api/game-links', { method: 'PUT', body: JSON.stringify({ game, date, url }) });
        return null;
      } catch (e) {
        setGameLinks(before);
        return (e as Error).message;
      }
    },
    [gameLinks, write],
  );
  const removeGameLink = useCallback(
    async (link: GameLink) => {
      setGameLinks((ls) => ls.filter((l) => l !== link));
      try {
        await write('/api/game-links', { method: 'DELETE', body: JSON.stringify(link) });
      } catch (e) {
        setGameLinks((ls) => [...ls, link]);
        notify((e as Error).message, 'error');
      }
    },
    [write, notify],
  );

  // ---- BT-111: pictures in the descriptions ----
  const [pictures, setPictures] = useState<Record<string, PictureMeta[]>>({});
  const picturesRef = useRef(pictures);
  const asking = useRef(new Set<string>());
  const setPics = useCallback((fn: (p: Record<string, PictureMeta[]>) => Record<string, PictureMeta[]>) => {
    picturesRef.current = fn(picturesRef.current);
    setPictures(picturesRef.current);
  }, []);
  const bumpPics = useCallback((betId: string, slot: Slot, by: 1 | -1) => setBets((bs) => bs.map((b) => (b.id === betId ? { ...b, pictures: bumpCount(b.pictures, slot, by) } : b))), []);
  const loadPictures = useCallback(
    (ids: string[]) => {
      // only bets that have pictures, not loaded yet (or changed since: another tab), not being asked for
      const want = ids.filter((id) => {
        const b = betsRef.current.find((x) => x.id === id);
        const n = b ? pictureCount([b]) : 0;
        return n > 0 && !asking.current.has(id) && picturesRef.current[id]?.length !== n;
      });
      if (!want.length) return;
      want.forEach((id) => asking.current.add(id));
      api<PictureMeta[]>(`/api/pictures?bet=${want.map(encodeURIComponent).join(',')}`)
        .then((list) => setPics((p) => ({ ...p, ...Object.fromEntries(want.map((id) => [id, list.filter((x) => x.betId === id)])) })))
        .catch((e: Error) => notify(`Pictures: ${e.message}`, 'error'))
        .finally(() => want.forEach((id) => asking.current.delete(id)));
    },
    [setPics, notify],
  );
  const putPicture = useCallback(
    async (input: PictureInput) => {
      const meta = await write<PictureMeta>('/api/pictures', { method: 'POST', body: JSON.stringify(input) });
      setPics((p) => ({ ...p, [meta.betId]: [...(p[meta.betId] ?? []).filter((x) => x.id !== meta.id), meta] }));
      bumpPics(meta.betId, meta.slot, 1);
      return meta;
    },
    [write, setPics, bumpPics],
  );
  const dropPicture = useCallback(
    async (p: PictureMeta) => {
      setPics((all) => ({ ...all, [p.betId]: (all[p.betId] ?? []).filter((x) => x.id !== p.id) }));
      bumpPics(p.betId, p.slot, -1);
      try {
        await write(`/api/pictures/${encodeURIComponent(p.id)}`, { method: 'DELETE' });
      } catch (e) {
        setPics((all) => ({ ...all, [p.betId]: [...(all[p.betId] ?? []), p] }));
        bumpPics(p.betId, p.slot, 1);
        throw e;
      }
    },
    [write, setPics, bumpPics],
  );
  const addPictures = useCallback(
    async (betId: string, slot: Slot, files: (Blob | Shrunk)[]) => {
      // the box is shown with what it had before the new ones come in
      loadPictures([betId]);
      const made: PictureMeta[] = [];
      try {
        for (const f of files) {
          const s = f instanceof Blob ? await shrinkPicture(f) : f;
          made.push(await putPicture({ betId, slot, ...s }));
        }
      } catch (e) {
        notify(`Picture not saved: ${(e as Error).message}`, 'error');
      }
      if (made.length) {
        history.record({ label: made.length === 1 ? 'Picture added' : `${made.length} pictures added`, revert: () => Promise.all(made.map((m) => dropPicture(m).catch(() => undefined))) });
        notify(made.length === 1 ? 'Picture added' : `${made.length} pictures added`);
      }
    },
    [loadPictures, putPicture, dropPicture, history, notify],
  );
  const removePicture = useCallback(
    async (p: PictureMeta) => {
      // its bytes first, so undo can put it back as it was
      let data: string;
      try {
        data = await pictureData(p.id);
      } catch (e) {
        notify((e as Error).message, 'error');
        return;
      }
      try {
        await dropPicture(p);
      } catch (e) {
        notify((e as Error).message, 'error');
        return;
      }
      history.record({ label: 'Picture removed', revert: () => putPicture({ ...p, data }).then(() => undefined).catch(() => undefined) });
      notify('Picture removed');
    },
    [dropPicture, putPicture, history, notify],
  );
  const exportPictures = useCallback(async () => {
    const list = await api<PictureMeta[]>('/api/pictures?all=1');
    const out: Picture[] = [];
    for (const p of list) out.push({ ...p, data: await pictureData(p.id) });
    return out;
  }, []);

  const value: AppCtx = {
    bothAsk,
    sureAsk,
    askSure,
    hadAsk,
    checkHad,
    wrongAsk,
    askWrong,
    coverAsk,
    askCover,
    bankAsk,
    askBank,
    spotAsk,
    askSpot,
    renameSpot,
    askBoth,
    secondCopy,
    setSecondCopy,
    bonusSaved,
    setBonusSaved,
    pictures,
    loadPictures,
    addPictures,
    removePicture,
    exportPictures,
    nba,
    pickMark,
    roster,
    askRoster,
    dutchNotes,
    saveDutchNote: (id, patch, kind) => saveDutchNote(id, patch, kind),
    dayNotes,
    saveDayNote: (date, text) => saveDayNote(date, text),
    gameLinks,
    addGameLink,
    removeGameLink,
    units,
    saveUnits,
    appSettings,
    saveAppSettings,
    labelTones,
    sameNames,
    watched,
    changeWatched,
    resultNotes,
    undoResults,
    seeResults,
    answerResult,
    answerBox,
    setPotential,
    changeSameNames,
    setLabelTone,
    lowestBets,
    setLowestBet,
    ladderWins,
    readyLadders,
    dutchLadders,
    ladderDismissed,
    setLadderDismissed,
    startedLadders,
    ladderSeeds,
    waitingLadders,
    ladderAdds,
    changeLadderSeeds,
    saveLadderSeed,
    removeLadderSeed,
    dropLadderSeed,
    cancelLadderSeed,
    plannedBets,
    savePlannedBet,
    removePlannedBet,
    skippedBets,
    saveSkippedBet,
    writeWolves,
    removeSkippedBet,
    planOpen,
    setPlanOpen,
    applyUnits,
    restoreRescale,
    bets: shown,
    missionBets,
    allBets,
    loaded,
    saving,
    loadError,
    create,
    createMany,
    removeDutch,
    ungroupDutch,
    splitShot,
    joinShot,
    dutchForm,
    openDutch: (draft, onSaved, edit) => setDutchForm({ draft, onSaved, edit, key: ++formKey.current }),
    closeDutch: () => setDutchForm(null),
    update,
    remove,
    restore,
    recordUndo,
    undoGroup,
    shareActuals,
    settleAlso,
    undo,
    lastUndo,
    importExport,
    index,
    names,
    suggestFor,
    listFor,
    defaults,
    presets,
    form,
    openNew: (prefill, rollover, ladder, from, planned, carried) => setForm({ mode: 'new', prefill, rollover, ladder, from, planned, carried, key: ++formKey.current }),
    openSkipped: (was) => setForm({ mode: 'new', prefill: formFromSkip(was), skip: { was }, key: ++formKey.current }),
    openEdit: (bet) => setForm({ mode: 'edit', bet, key: ++formKey.current }),
    closeForm: () => setForm(null),
    toast,
    notifySaved,
    notifyAction,
    notify,
    entries,
    bankroll,
    saveEntry,
    removeEntry,
    moneyForm,
    openMoney: (req) => setMoneyForm({ ...req, key: ++formKey.current }),
    closeMoney: () => setMoneyForm(null),
    missions,
    missionMarks,
    saveMission,
    removeMission,
    claimMission,
    unclaimMission,
    batches,
    saveBatch,
    patchPPLeg,
    ppOffer,
    offerResult,
    acceptOffer,
    closeOffer: () => setPPOffer(null),
    removeBatch,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
