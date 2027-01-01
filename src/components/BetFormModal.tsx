'use client';

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { autoBankable, tickStarts } from '@/lib/autoBank';
import { BankOnWinTick } from './BankOnWin';
import { parseDateInput, todayISO } from '@/lib/dates';
import { autoText, blankLeg, defaultStake, editPatch, emptyLeg, formFromBet, formOnlyLive, formToBet, legChanged, legsOdds, newForm, onePick, nextForm, scoreBox, typedLegs, withAutoText, withMoney, withSizes, overridesLegs, withLegs, withNoBrainer, withPartEnding, withPartOnLegs, withSoloEnding, withTextEnding, withTwoRows, withType, type BetForm, type LegForm } from '@/lib/form';
import { ActualHint, PartChips } from './PartChips';
import { partOfLegs } from '@/lib/part';
import { pickText, readHad } from '@/lib/had';
import { isFootball } from '@/lib/tidy';
import { formatMoney, formatOdds, MONEY_SYMBOL, oddsFromText, parseNumber, profitMoney, winReturn } from '@/lib/money';
import { MONEY_OPTION_LABEL, MONEY_TEXT } from './moneyStyle';
import { BalanceHint } from './Bankroll';
import { BonusLimitHint } from './MissionBonus';
import { soloSettle } from '@/lib/actuals';
import { BET_TYPES, RESULT_LABEL, RESULTS, type Bet, type BetInput, type PlannedPick } from '@/lib/types';
import { clashText, teamClashes } from '@/lib/clash';
import { goalStart, readGoal } from '@/lib/ladderGoal';
import { quickAddLegs } from '@/lib/quickadd';
import { baseAfter, cashRate, cashText, copiedFrom, copyInto, stillIn, typedOver, type CopiedFrom, type CopySource, type DutchSource } from '@/lib/copyBet';
import { loadTool, saveTool, toolWithDutch } from '@/lib/dutchCopy';
import { fullFrom } from '@/lib/voidLegs';
import { offPlanText } from '@/lib/plannedBets';
import { sumAdds, withAdded } from '@/lib/ladderAdds';
import { planNote, withPlanned, withPlanNote } from '@/lib/ladderPlan';
import { newRolloverId } from '@/lib/rollover';
import { nbMark, settleMarks } from '@/lib/noBrainer';
import { formPicks, openedPicks, withKnown, withParts } from '@/lib/formReads';
import { asBetForm, drawnLegs, nextPays, picksOn, rungOdds, togglePick, withRungLegs, type RungPays } from '@/lib/nextRung';
import { ConfidencePicker } from './Confidence';
import { pictureUrl, useApp, type Carried, type FormRequest, type RolloverAdd } from './AppProvider';
import { PictureStrip, pictureInput, type Thumb } from './Pictures';
import { picturesIn, shrinkPicture, type Shrunk } from '@/lib/pictures';
import { SLOT_LABEL, type Slot } from '@/lib/descriptions';
import { Autocomplete } from './Autocomplete';
import { SituationSelect } from './SituationSelect';
import { SkipWhy } from './Skipped';
import { formToSkip, newSkip } from '@/lib/skipForm';
import { SKIP_RESULTS, type SkipResult } from '@/lib/skippedBets';
import { ToneToggle, WhyBox } from './Annotator';
import { isInjuryLabel } from '@/lib/injury';
import { isBullshitLabel } from '@/lib/labelReasons';
import { COACHING_LABEL } from '@/lib/labelStarters';
import { normalize } from '@/lib/normalize';
import { toneOf, type LabelTone } from '@/lib/labelTone';
import { labelContext } from '@/lib/autocomplete';
import { MoneySelect } from './Money';
import { OddsInput } from './OddsInput';
import { ManyShots, WhatIfPreview } from './WhatIf';
import { moneyPreview, previewText, readStake } from '@/lib/units';
import { OvertimePicker } from './OvertimePicker';
import { OVERTIME_HINT, overtimeOfLegs } from '@/lib/overtime';
import { footballBet, specialChoices } from '@/lib/occasion';
import { nationalTv } from '@/lib/boxScore';
import { OccasionTicks, SpecialList } from './Occasion';
import { stakeNote, winInfo } from '@/lib/ladderStart';
import { isWinSource } from '@/lib/betSource';
import { canGoApart } from '@/lib/missionLog';
import { missionsFor } from '@/lib/missions';
import { ForMission } from './ForMission';
import { useWinNames } from './LadderMoney';
import { useRouter } from 'next/navigation';
import { dutchLadderPath, useHiddenLadder } from './useOpenLadder';
import { GoalBox } from './GoalBox';
import { CopyFromBet, replaceTyped } from './CopyFromBet';
import { originalsOf, useDropOriginal } from './DropOriginal';
import { useOffPlan, useTakeOff } from './OffPlan';
import { DateField } from './DateField';
import { withLeagues } from '@/lib/league';
import { SPOT } from '@/lib/spot';
import { SpotBox } from './Spot';
import { GoingBackNote } from './GoingBack';
import type { PickBet } from '@/lib/samePick';
import { SpotWarning } from './SpotWarning';
import { useSure } from './Sure';
import { useGameNight } from './useGameNight';
import { KnownLine, useKnown } from './useKnown';
import { BetsBefore, useBetsBefore } from './BetsBefore';
import { FORM_WINDOW, FormBar } from './FormBar';
import { TwiceLine, TwiceTick } from './TwiceTick';
import { InjuryBox } from './InjuryBox';
import { ReasonsBox } from './ReasonsBox';
import { useTwice } from './useTwice';
import { BankList } from './BankList';
import { useRollover } from './useRollover';
import { useSettle } from './useSettle';
import { bankChoices } from '@/lib/bankInto';
import { useRemoved } from './useRemoved';
import { pairInputs, tied } from '@/lib/twice';
import { angleOf } from '@/lib/angle';
import { legsText, openBetsFrom, settleSource, sharesGame } from '@/lib/ppBets';
import { betLabel } from '@/lib/dutch';
import { bookOf, onEachShot } from '@/lib/manyShots';

/** The full bet form, as a modal. New bets, edits and duplicates. */
export function BetFormModal() {
  const { form: req } = useApp();
  if (!req) return null;
  return <FormBody key={req.key} req={req} />;
}

/** What was typed for a rung and not placed yet: it is still there after the window, or another ladder, was looked at. */
export interface RungDraft {
  f: BetForm;
  clicked: string[];
  copied: CopiedFrom[];
  /** BT-277: its Game date was set by hand over the one of its game. */
  dateHeld?: boolean;
}

export interface RungProps {
  n: number;
  /** The rung as the bet window would have it (`Rollover.nextRung`), or the start of a ladder waiting for its first bet. */
  req: FormRequest & { mode: 'new' };
  /** The picks planned for it. */
  picks: PlannedPick[];
  draft?: RungDraft;
  keep(d: RungDraft | null): void;
  /** The rung as it is saved, with the picks used; none for a ladder's first bet. */
  place?(used: PlannedPick[]): Promise<RolloverAdd | null>;
  /** "More…": the window, with what was typed. */
  more(form: Partial<BetForm>, used: PlannedPick[], carried: Carried): void;
  onPays(pays: RungPays | null): void;
}

/** BT-241: the next rung of a ladder, typed on the Ladders page: the bet window's own form and save, in fewer boxes. */
export const RungForm = (p: RungProps) => <FormBody req={p.req} rung={p} />;

const nothing = () => {};

/** A prefill marked as a whole (quick add's "#nb"): its legs are too. */
const markedForm = (f: BetForm): BetForm => ({ ...f, ...settleMarks(f.type, f.noBrainer, f.legs) });

function FormBody({ req, rung }: { req: FormRequest; rung?: RungProps }) {
  const { bankroll, bets, checkHad, batches, defaults, presets, suggestFor, listFor, create, createMany, update, closeForm: closeWindow, undoGroup, shareActuals, notify, notifySaved, units, appSettings, labelTones, setLabelTone, pictures, loadPictures, addPictures, removePicture, nba, dutchNotes, names, removePlannedBet, saveSkippedBet, waitingLadders, saveLadderSeed, setSecondCopy, missions, allBets, startedLadders } = useApp();
  const router = useRouter();
  const closeForm = () => (rung ? rung.keep(null) : closeWindow());
  // the label's tone, once picked here (null: the label's own)
  const [tonePick, setTonePick] = useState<LabelTone | null>(null);
  // BT-110: picking the coaching label puts the cursor in its why box
  const whyRef = useRef<HTMLInputElement>(null);
  // after the render that shows the box (it appears with the label)
  const focusWhy = () => setTimeout(() => whyRef.current?.focus(), 0);
  const [bullshitPicked, setBullshitPicked] = useState(false);
  const editing: Bet | null = req?.mode === 'edit' ? req.bet : null;
  // BT-29: adding the next bet of a rollover shot: stake and money are fixed (a different stake is not a rollover)
  // BT-338: a new bet put on banked wins from this window; `was`: what those took the place of
  const [closer, setCloser] = useState<{ add: RolloverAdd; was: Pick<BetForm, 'stake' | 'money' | 'hypoBonus' | 'book'>; book: string } | null>(null);
  const [bankOpen, setBankOpen] = useState(false);
  const chains = useRollover(useSettle({ settled: nothing, restored: nothing }));
  const rollover = (req?.mode === 'new' ? req.rollover : undefined) ?? closer?.add;
  // BT-260: every banked shot this one bet goes on, when they are several
  const shots = rollover?.also?.length ? [rollover, ...rollover.also] : null;
  const shotsBook = rollover?.book ?? '';
  // BT-146: a bet he did not place, and why; `skipWas`: the one being changed (it stays a skipped bet)
  const skipWas = req?.mode === 'new' ? req.skip?.was : undefined;
  const [skipTick, setSkipOn] = useState(!!skipWas);
  const [skipWhy, setSkipWhy] = useState(skipWas?.why ?? '');
  // 2026-12-05: a new bet starts at 1u when its money type has a unit size
  // (a prefill that brings its own stake keeps it)
  const newFormWithStake = (prefill: Partial<BetForm> = {}) => {
    const n = { ...newForm(defaults), ...prefill };
    return prefill.stake ? n : { ...n, stake: defaultStake(n.money, units.unitSizes) };
  };
  const [raw, setF] = useState<BetForm>(() =>
    // what rides may have changed since it was typed
    rung?.draft ? { ...rung.draft.f, ...(rollover ? { stake: String(rollover.stake), money: rollover.money } : {}) } : withAutoText(withTwoRows(withPartOnLegs(
      editing ? formFromBet(editing) : skipWas ? { ...newForm(defaults), ...(req?.mode === 'new' ? req.prefill : {}) } : markedForm({ ...newFormWithStake(req?.mode === 'new' ? req.prefill : {}), ...(rollover ? { stake: String(rollover.stake), money: rollover.money } : {}), ...(rung ? { type: 'combination' as const } : {}) })),
      defaults.sport,
    )),
  );
  // BT-277: the Game date follows its game's start until it is changed by hand: `f` is the form as shown and saved, `raw` as typed
  const night = useGameNight({
    games: raw.type === 'solo' ? [{ game: raw.game, sport: raw.sport }] : raw.legs,
    gameDate: raw.gameDate,
    placedDate: raw.placedDate,
    saved: !!editing || !!skipWas,
    held: rung ? !!rung.draft?.dateHeld : req.mode === 'new' && !!req.carried?.dateHeld,
    set: (v) => setF((x) => ({ ...x, gameDate: v })),
  });
  const nightDate = night.value;
  // BT-301: and an empty League box its game's league, when that is sure
  const { leagueOf } = night;
  const plain = useMemo<BetForm>(() => withLeagues(nightDate === raw.gameDate ? raw : { ...raw, gameDate: nightDate }, leagueOf), [raw, nightDate, leagueOf]);
  // BT-353: the part of the game the pick says, and how it went when another bet on it is settled, until those boxes are set by hand
  const [openedOn] = useState(() => (editing || skipWas ? openedPicks(raw) : null));
  const read = useMemo(() => withParts(plain, openedOn), [plain, openedOn]);
  const known = useKnown(editing || skipTick ? null : formPicks(read));
  const { form: f, full: knownFull } = useMemo(() => withKnown(read, known), [read, known]);
  const fromOther = (i: number) => <KnownLine typed={read.type === 'solo' ? read : read.legs[i]} known={known[i]} />;
  // BT-289: a bet opened with the label on it is not filled in by itself: opening one changes nothing
  const [hurtBefore] = useState(() => isInjuryLabel(f.label));
  // BT-266, BT-328: the bet text follows the legs, or a Solo's selection, while `betText` is empty; emptied by hand, it is back when the box is left
  const [textEmptied, setTextEmptied] = useState(false);
  const textNow = f.type === 'solo' && editing?.dutchId && !editing.betText ? '' : autoText(f);
  // opened before the app had loaded: the unit sizes come later, and a stake nobody typed starts at 1u then
  const [sizes, setSizes] = useState(units.unitSizes);
  if (sizes !== units.unitSizes) {
    setSizes(units.unitSizes);
    if (!editing && !rollover && !skipWas) setF((x) => withSizes(x, sizes, units.unitSizes));
  }
  // a bet in a rollover keeps the shot's money
  const moneyLocked = !!rollover || !!editing?.rolloverId;
  // BT-35: a new bet can be rung 1 of a new ladder, with an optional goal (an amount)
  // BT-36: "Start this ladder" in the Ladder sim opens the form with the ladder ticked and the plan's goal
  const ladderStart = req?.mode === 'new' ? req.ladder : undefined;
  const [ladderOn, setLadderOn] = useState(!!ladderStart);
  // a ladder that waited for this bet keeps its id; the next bet added starts one of its own
  const [startId, setStartId] = useState(ladderStart?.id);
  // BT-180: what its money was joined from
  const joined = (startId && ladderStart?.added) || [];
  const joinedFrom = useWinNames();
  // the same for the picks planned for it
  const [handed, setHanded] = useState(ladderStart?.planned ? ladderStart : undefined);
  const hiddenLadder = useHiddenLadder();
  // BT-188: null until typed: the default goal, in units of the money picked now; a goal the ladder has already is never replaced
  const [goalPick, setGoalPick] = useState<string | null>(ladderStart?.goalAmount != null ? String(ladderStart.goalAmount) : ladderStart?.goalRungs != null ? '' : null);
  const goalText = goalPick ?? goalStart(appSettings.goalUnits, f.money, units.unitSizes);
  // BT-87: "Bank it if it wins" (a new bet under shot odds only); BT-101: on Edit bet too, from the bet's own
  // BT-174: a new bet's starts as the setting says until it is clicked (or quick add brought its own)
  const [bankPick, setBankPick] = useState<boolean | null>(() => (editing ? !!editing.bankOnWin : ((req?.mode === 'new' ? req.prefill?.bankOnWin : undefined) ?? null)));
  const bankOn = tickStarts(bankPick, appSettings.bankWins);
  // BT-212: "×2: log it twice", on by itself for a no brainer until it is clicked
  const twice = useTwice();
  const [twicePick, setTwicePick] = useState(req?.mode === 'new' ? req.prefill?.twice : undefined);
  // BT-120: the TV box follows the schedule's national TV until it is ticked or unticked by hand
  const [tvTouched, setTvTouched] = useState(!!editing || !!skipWas || !!(req?.mode === 'new' && req.prefill?.tvGame));
  // BT-136: what the bet is made from (legs of a PP batch); "Save and add another" starts a bet from nothing
  const opened = req.mode === 'new' ? req.from : undefined;
  const [from, setFrom] = useState(opened?.source.kind === 'mission' ? undefined : opened);
  // BT-312: the mission it is made for ("For mission…"), of those it can count for
  const madeFor = editing ? editing.source : opened?.source;
  const wasFor = madeFor?.kind === 'mission' ? madeFor.mission : '';
  const [forMission, setForMission] = useState(wasFor);
  // BT-142: the planned bet being placed: the first bet saved takes it off the plan
  const [placed, setPlaced] = useState(req?.mode === 'new' ? req.planned : undefined);
  // BT-187, BT-198, BT-265: the bets and planned picks copied into the form, while a leg of theirs is in it
  const [sources, setSources] = useState<CopiedFrom[]>((req.mode === 'new' && req.carried?.copied) || rung?.draft?.copied || []);
  const copied = stillIn(f, sources);
  const planned = [...(placed ? [placed] : []), ...copied.flatMap((c) => c.pick ?? [])];
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  // BT-111: pictures pasted or dropped into the notes, saved with the bet; saved ones removed here, taken away on Save
  const [pending, setPending] = useState<{ key: string; slot: Slot; shot: Shrunk }[]>([]);
  const [dropped, setDropped] = useState<string[]>([]);
  useEffect(() => {
    if (editing) loadPictures([editing.id]);
  }, [editing, loadPictures]);
  const takePictures = (slot: Slot) =>
    pictureInput((files) => {
      void Promise.all(files.map((f) => shrinkPicture(f)))
        .then((shots) => setPending((p) => [...p, ...shots.map((shot) => ({ key: crypto.randomUUID(), slot, shot }))]))
        .catch((e: Error) => setError(e.message));
    });
  const thumbsOf = (slot: Slot): Thumb[] => [
    ...(editing ? picturesIn(pictures[editing.id] ?? [], editing.id, slot) : [])
      .filter((p) => !dropped.includes(p.id))
      .map((p) => ({ key: p.id, src: pictureUrl(p.id), width: p.width, height: p.height, onRemove: () => setDropped((d) => [...d, p.id]) })),
    ...pending.filter((p) => p.slot === slot).map((p) => ({ key: p.key, src: p.shot.data, width: p.shot.width, height: p.shot.height, pending: true, onRemove: () => setPending((x) => x.filter((y) => y.key !== p.key)) })),
  ];
  const savePictures = async (...betIds: string[]) => {
    for (const id of dropped) {
      const p = editing ? (pictures[editing.id] ?? []).find((x) => x.id === id) : undefined;
      if (p) await removePicture(p);
    }
    for (const slot of ['pre', 'live', 'post'] as const) {
      const shots = pending.filter((p) => p.slot === slot).map((p) => p.shot);
      if (shots.length) for (const id of betIds) await addPictures(id, slot, shots);
    }
    setPending([]);
    setDropped([]);
  };
  const stakeRef = useRef<HTMLInputElement>(null);
  const oddsRef = useRef<HTMLInputElement>(null);
  const takeOff = useTakeOff();

  useEffect(() => {
    stakeRef.current?.focus();
    stakeRef.current?.select();
  }, []);
  // BT-241: the planned picks clicked on, and what the parent keeps and shows of what is typed
  const [clicked, setClicked] = useState<string[]>(rung?.draft?.clicked ?? []);
  const used = rung ? picksOn(f, rung.picks, clicked) : [];
  const told = useRef(rung);
  const dateHeld = night.held;
  useEffect(() => {
    told.current = rung;
  });
  useEffect(() => told.current?.keep({ f: raw, clicked, copied: sources, dateHeld }), [raw, clicked, sources, dateHeld]);
  // the "1u" filled in late is selected too, so typing replaces it
  useEffect(() => {
    const el = stakeRef.current;
    if (el && el === document.activeElement && el.value === '1u') el.select();
  }, [sizes]);

  const set = <K extends keyof BetForm>(k: K, v: BetForm[K]) => setF((x) => ({ ...x, [k]: v }));
  const setResult = (result: BetForm['result']) => setF((x) => ({ ...x, result, resultHeld: true }));
  // a combination's total odds follow its legs (multiplied, "estimated") until the book's price is typed over them
  // (the book's price: typed while every leg has odds; a saved bet whose total differs from its legs keeps its own)
  const [oddsOverride, setOddsOverride] = useState(() => overridesLegs(f.odds, f.legs));
  const setLegs = (fn: (legs: LegForm[]) => LegForm[]) => setF((x) => withPartOnLegs((rung ? withRungLegs : withLegs)(x, fn(x.legs), oddsOverride)));
  const setTotalOdds = (v: string) => {
    const legs = rung ? rungOdds(f.legs) : null;
    setOddsOverride(rung ? legs != null && !!v.trim() && oddsFromText(v) !== legs : overridesLegs(v, f.legs));
    setF((x) => ({ ...x, odds: v, oddsHeld: !!v.trim() }));
  };
  // BT-187: the form as it opened, or as the last copy left it: what differs from it was typed
  // typed on the Ladders page and brought here, or kept there (BT-241): it is his, so a copy over it asks
  const [copyBase, setCopyBase] = useState<BetForm>(() =>
    (req.mode === 'new' && req.carried) || rung?.draft
      ? { ...withTwoRows({ ...newFormWithStake(), book: (req.mode === 'new' ? req.prefill?.book : undefined) ?? defaults.book, stake: f.stake, money: f.money, type: 'combination' }, defaults.sport), type: f.type, tvGame: f.tvGame }
      : raw,
  );
  const [copies, setCopies] = useState(0);
  useEffect(() => {
    if (!copies) return;
    oddsRef.current?.focus();
    oddsRef.current?.select();
  }, [copies]);
  // BT-198: what the bet copied gave back per unit staked when it was cashed out: that follows the stake
  const carried = req.mode === 'new' ? req.carried : undefined;
  const original = useDropOriginal(originalsOf(copied));
  const sure = useSure();
  const [cashed, setCashed] = useState<{ rate: number; text: string } | null>(carried?.cashed ?? null);
  const copyFrom = (from: CopySource): boolean => {
    if (from.kind === 'dutch') return (!typedOver(raw, copyBase) || replaceTyped()) && toDutch(from);
    const blank = { ...newForm(defaults), book: (req?.mode === 'new' ? req.prefill?.book : undefined) ?? defaults.book };
    const { form, typed, added } = copyInto(raw, from, copyBase, blank, lastSport || defaults.sport, stake);
    if (typed && !replaceTyped()) return false;
    const source = copiedFrom(from);
    // filled whole, no box of it is his any more
    setF(added ? form : { ...form, partHeld: undefined, resultHeld: undefined, actualHeld: undefined, oddsHeld: undefined });
    setCopyBase(added ? baseAfter(raw, copyBase, form) : form);
    setOddsOverride(rung ? rungOdds(form.legs) != null && oddsFromText(form.odds) !== rungOdds(form.legs) : overridesLegs(form.odds, form.legs));
    if (added) {
      // BT-265: beside what is in the form already
      if (form.tvGame && !f.tvGame) setTvTouched(true);
      setSources([...copied.filter((c) => c.id !== source.id), source]);
      if (form.result !== 'cash-out') setCashed(null);
    } else {
      removed.clear();
      night.release();
      // a pending bet says whether its game is on TV; for a planned one the schedule does, as before any copy
      if (source.bet) setTvTouched(true);
      else if (!!f.tvGame === !!copyBase.tvGame) setTvTouched(false);
      setPlaced(undefined);
      setSources([source]);
      const rate = cashRate(from);
      setCashed(rate == null ? null : { rate, text: form.cashout });
    }
    setError('');
    setCopies((n) => n + 1);
    return true;
  };
  // BT-183: a planned pick placed as a combination is its first leg, game and all
  const setType = (type: BetForm['type']) => setF((x) => withType(x, type, defaults.sport, !!placed || !!x.copied));
  const setLeg = (i: number, patch: Partial<LegForm>) => setLegs((legs) => legChanged(legs, i, patch));
  // BT-236: a leg taken off comes back in its place, everything typed in it too
  const removed = useRemoved<LegForm>('Leg', (at, leg) => setLegs((legs) => legs.toSpliced(at, 0, leg)), f.type === 'combination');
  const removeLeg = (i: number) => {
    if (!blankLeg(f.legs[i]!)) removed.keep(i, f.legs[i]!);
    setLegs((legs) => legs.toSpliced(i, 1));
  };

  // BT-137, BT-138: the win this ladder starts from: its first stake is read against what that paid
  const startWin = isWinSource(from?.source) ? from.source : null;
  const win = from ? winInfo(from.source, { bets, batches, notes: dutchNotes, names }) : null;

  const canSkip = !editing && !rollover && !ladderStart && !win;
  const skipOn = canSkip && skipTick;
  const plannedText = planned.map((p) => p.selection).join(', ');
  const saveSkip = async (another: boolean) => {
    const v = formToSkip({ ...f, tvGame: tvShown }, skipWhy, units.unitSizes, skipWas ?? newSkip());
    if (!v.ok) return setError(v.error);
    if (pending.length) return setError('A skipped bet keeps no pictures: take them off first');
    if (planned.length)
      await undoGroup(`Skipped: ${plannedText}`, undefined, async () => {
        for (const p of planned) removePlannedBet(p, { skip: v.value.id });
        saveSkippedBet(v.value);
      });
    else saveSkippedBet(v.value, skipWas);
    if (tonePick && f.label.trim() && tonePick !== toneOf(labelTones, f.label)) void setLabelTone(f.label, tonePick);
    if (!another || skipWas) return closeForm();
    setPlaced(undefined);
    setSources([]);
    setFrom(undefined);
    setTonePick(null);
    setSkipOn(false);
    setSkipWhy('');
    setError('');
    const next = withTwoRows(nextForm(f, units.unitSizes), lastSport);
    setF(next);
    night.release();
    removed.clear();
    setCopyBase(next);
    setOddsOverride(false);
    setTvTouched(false);
    stakeRef.current?.focus();
  };

  // BT-212: not for a rung, a shot's next bet or a bet picked from a PP
  const canTwice = !editing && !rollover && !ladderOn && !skipOn && from?.source.kind !== 'pp-legs' && f.noBrainer;
  const twiceOn = canTwice && (twicePick ?? true);
  // BT-237: as a rollover's next bet one copy takes the banked win, and where the other goes is asked after the save
  // BT-338: turned into a closer here, it is one bet
  const canSecond = !editing && !!rollover && !closer && !rollover.ladder && !rollover.twin && !shots && f.noBrainer;
  const secondOn = canSecond && (twicePick ?? true);

  // BT-312: not in a shot, ladder or dutch, nor beside another origin; an H$ bet only when it can leave the log
  const canMission = editing ? !editing.rolloverId && !editing.ladder && !editing.dutchId && (!editing.source || !!wasFor) : !rollover && !ladderOn && !skipOn && !from;
  const offered = canMission && !f.hypoBonus && (f.money !== 'hypothetical' || !editing || !!wasFor || canGoApart({ ...editing, money: 'hypothetical' }, bets, startedLadders)) ? missionsFor(missions, allBets, f.money, todayISO(), wasFor) : [];
  const mission = offered.find((m) => m.id === forMission);
  const apart = mission?.counts === 'hypothetical';
  // BT-338: not for a rung, a ladder's start, a skipped bet, or one made for something else
  const canClose = !rung && !editing && !rollover && !skipOn && !ladderOn && !from && !mission;
  const banked = useMemo(() => (canClose ? bankChoices(bets, oddsFromText(f.odds) ?? 1) : []), [canClose, bets, f.odds]);
  const toCloser = async (ids: string[]) => {
    const add = await chains.closerFor(ids.map((id) => bets.filter((b) => b.rolloverId === id)));
    if (!add) return;
    setBankOpen(false);
    setError('');
    // the money is at the shot's book, unless another one was typed
    const book = (f.book.trim() === defaults.book.trim() && add.book) || f.book;
    setCloser({ add, was: { stake: raw.stake, money: raw.money, hypoBonus: raw.hypoBonus, book: raw.book }, book });
    setF((x) => ({ ...x, stake: String(add.stake), money: add.money, hypoBonus: undefined, book }));
  };
  const noCloser = () => {
    if (!closer) return;
    const { was, book } = closer;
    setF((x) => ({ ...x, stake: was.stake, money: was.money, hypoBonus: was.hypoBonus, book: x.book === book ? was.book : x.book }));
    setCloser(null);
  };
  /** What an edit does to the source: undefined = nothing (a mission that is gone says nothing any more, and is left). */
  const newSource = !canMission || (mission?.id ?? '') === wasFor || (!mission && !missions.some((m) => m.id === wasFor)) ? undefined : mission ? { kind: 'mission' as const, mission: mission.id } : null;

  const save = async (another: boolean) => {
    if (saving) return;
    if (skipOn) return saveSkip(another);
    // BT-136: the text filled in from the legs follows them (one taken off, another line) until it is typed over
    const filledText = from && f.betText && req?.mode === 'new' && f.betText === req.prefill?.betText;
    if (rung && !filled.length) return setError('Type at least one leg');
    const v = formToBet({ ...(rung ? asBetForm(f) : f), ...(filledText ? { betText: legsText(formLegs) } : {}), tvGame: tvShown }, undefined, units.unitSizes);
    if (!v.ok) {
      setError(v.error);
      return;
    }
    if (ladderOn && win?.ladder) {
      setError(`This ${win.what} already has a ladder`);
      return;
    }
    if (!(await sure([v.value], editing ? { was: editing } : { without: original.going, times: shots ? shots.length : rollover?.twin || twiceOn || secondOn ? 2 : 1 }))) return;
    // BT-342: a new bet is held against the box score as it is made
    if (editing) v.value = (await checkHad([v.value], editing))[0]!;
    const drop = await original.ask();
    if (drop === false) return;
    const onto = rung?.place ? await rung.place(used) : rollover;
    if (rollover && !onto) return;
    setSaving(true);
    setError('');
    // BT-137: a win's link is the ladder's: unticked, this is a plain bet
    const source = !from ? null : from.source.kind === 'pp-legs' ? settleSource(from.source, v.value.legs) : ladderOn ? from.source : null;
    const fromWin = isWinSource(from?.source);
    const made = source ? { source } : mission ? { source: { kind: 'mission' as const, mission: mission.id } } : {};
    // BT-165: read before the save, which forgets the boxes
    const what = rollover ? (rollover.ladder ? 'Rung added' : shots ? `Added to ${shots.length} banked bets` : 'Leg added') : 'Bet added';
    const said = offPlan.said(what);
    // BT-183: what the pick said stays on the bet (its game and confidence are in the form already)
    const angle = planned.map(angleOf).find((a) => a);
    // BT-198: a settled bet copied with a void leg keeps the total it was placed at
    // BT-353: so does one whose void leg was filled in
    const placedAt = knownFull != null ? knownFull : copied.some((c) => c.bet && c.bet.result !== 'pending') ? fullFrom(v.value.odds, v.value.legs) : null;
    // the page's rung has no box for the text: one leg is named by its pick
    const named = rung && v.value.type === 'solo' && !v.value.betText ? { ...v.value, betText: v.value.legs[0]!.selection } : v.value;
    // BT-291: a pick copied in or clicked on the page's rung brings its why ("Place" had it in the box already)
    const noted = withPlanNote(named, planNote([...copied.flatMap((c) => c.pick ?? []), ...used], named.legs.length > 1));
    const typedBet = placedAt != null ? { ...noted, fullOdds: placedAt } : noted;
    const value = planned.length ? { ...typedBet, ...(angle ? { angle } : {}) } : offPlan.mark([typedBet])[0]!;
    /** Saves, and deletes the original in the same undo step. */
    const replacing = (fn: () => Promise<Bet>, key?: string) =>
      !drop
        ? fn()
        : undoGroup(`${what}, the original deleted`, key, async () => {
            const bet = await fn();
            await drop();
            return bet;
          });
    /** BT-224: with a number typed for what happened, the other bets on the same thing take it in the same undo step; BT-336: and a result set on an edited one. */
    const sharing = (label: string, key: string | undefined, fn: () => Promise<Bet>) => (v.value.legs.some((l, i) => l.actual?.trim() && l.actual !== editing?.legs[i]?.actual) || (editing && (v.value.result !== editing.result || v.value.legs.some((l, i) => l.result !== editing.legs[i]?.result))) ? shareActuals(label, key, fn) : fn());
    const placing = (fn: () => Promise<Bet>) =>
      !planned.length
        ? offPlan.take(what, fn)
        : undoGroup(`Placed: ${plannedText}`, undefined, async () => {
            const bet = await fn();
            for (const p of planned) removePlannedBet(p, { bet: bet.id });
            return bet;
          });
    try {
      // the form has no dutch, rollover or ladder field: the edited bet keeps them (editPatch)
      let saved: Bet;
      // BT-212: the other of two identical bets, made by the same save
      let second: Bet | undefined;
      // BT-260: the copies on the other shots
      let copies: Bet[] = [];
      let other: BetInput | undefined;
      if (editing) {
        const patch = { ...editPatch(editing, v.value, units.unitSizes, apart ? false : bankTick ? bankOn : undefined), ...(newSource === undefined ? {} : { source: newSource }) };
        // only one of the two may have been cashed out
        const to = patch.result === 'cash-out' && (editing.result !== 'cash-out' || patch.cashout !== editing.cashout) ? await twice.ask('Cash out', [editing]) : { one: false };
        if (!to) return;
        saved = to.one
          ? await undoGroup('Cashed out one of two', `bet:${editing.id}`, async () => {
              void twice.apart([editing]);
              return update(editing.id, patch, {});
            })
          : await sharing(`Edited: ${(editing.betText || betLabel(editing) || 'bet').slice(0, 60)}`, undefined, () => update(editing.id, patch, {}));
      } else if (onto) {
        const rollover = onto;
        const input = { ...value, stake: rollover.stake, money: rollover.money, rolloverId: rollover.rolloverId, banked: false, ladder: rollover.ladder ?? null, ...(rollover.source ? { source: rollover.source } : {}) };
        if (secondOn) other = input;
        // the rollover records its own undo step ("Rung added")
        const add = async () => {
          if (shots) {
            const all = await createMany(onEachShot(input, shots, shotsBook), false);
            shots.forEach((s, i) => s.onSaved?.(all[i]!));
            copies = all.slice(1);
            return all[0]!;
          }
          const made = rollover.twin ? await createMany(tied(input, { ...input, rolloverId: rollover.twin.rolloverId, ladder: rollover.twin.ladder ?? null, ...(rollover.twin.source ? { source: rollover.twin.source } : {}) }), false) : [await create(input, false)];
          rollover.onSaved?.(made[0]!, made[1]);
          return made[0]!;
        };
        const key = `rollover:${rollover.rolloverId}`;
        const put = () => sharing(what, key, () => replacing(() => (planned.length ? takeOff(planned, `${what} · ${offPlanText(planned)}`, add, key) : offPlan.take(what, add, key)), key));
        saved = await (shots ? undoGroup(what, key, put) : put());
      }
      else if (ladderOn) {
        const goal = readGoal(goalText, v.value.money, units.unitSizes);
        if (!goal.ok) throw new Error(goal.error);
        const ga = goal.amount;
        const id = startId ?? newRolloverId();
        const start = () => create({ ...value, ...made, rolloverId: id, banked: false, ladder: withAdded(withPlanned({ goalRungs: ga == null ? (ladderStart?.goalRungs ?? null) : null, goalAmount: ga, taken: false, ...(startId && !startWin ? { anyAmount: true } : {}) }, handed?.planned ?? []), joined) });
        saved = handed
          ? await placing(() =>
              undoGroup('New ladder started with the planned picks', `rollover:${id}`, async () => {
                const bet = await start();
                await handed.onStarted?.();
                return bet;
              }),
            )
          : await sharing(what, `rollover:${id}`, () => replacing(() => placing(start), `rollover:${id}`));
        setHanded(undefined);
      } else {
        const input = { ...value, ...made, bankOnWin: !apart && bankOn && autoBankable(v.value) };
        saved = await sharing(what, undefined, () =>
          replacing(() =>
            placing(async () => {
              if (!twiceOn) return create(input);
              const [one, two] = await createMany(pairInputs([input]));
              second = two;
              return one!;
            }),
          ),
        );
      }
      setPlaced(undefined);
      setSources([]);
      setCashed(null);
      if (ladderOn) setStartId(undefined);
      from?.onSaved?.(saved);
      setFrom(undefined);
      await savePictures(saved.id, ...copies.map((b) => b.id));
      if (tonePick && f.label.trim() && tonePick !== toneOf(labelTones, f.label)) void setLabelTone(f.label, tonePick);
      setTonePick(null);
      if (apart && (!editing || newSource)) notify(`${editing ? 'Bet updated' : (said ?? 'Bet added')}: on the mission's card, not in the bet log`, 'ok', true);
      else if (editing) notify('Bet updated');
      else if (shots) notify(said ?? what);
      // BT-123: a new bet's notice offers "Copy card"
      else if (!rollover && !hiddenLadder(saved, said)) notifySaved(second ? [saved, second] : [saved], handed?.note, said);
      if (another && !editing && !rollover) {
        const next = withTwoRows(nextForm(f, units.unitSizes), lastSport);
        setF(next);
        night.release();
        removed.clear();
        setCopyBase(next);
        setOddsOverride(false);
        setTvTouched(false);
        if (appSettings.bankWins) setBankPick(null);
        setTwicePick(undefined);
        // BT-137: the next bet is not a ladder of that win too
        if (fromWin) setLadderOn(false);
        stakeRef.current?.focus();
      } else closeForm();
      if (other) setSecondCopy({ input: other });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  // BT-186: this rung as a dutch, in the Betting Tool. A ladder not started yet starts now, waiting, with the money typed here
  // BT-198: `from`: with a copy of this dutch in it. False = not opened: the error says why
  const toDutch = (from?: DutchSource): boolean => {
    let id = rollover?.rolloverId ?? startId;
    if (!rollover && !waitingLadders.some((s) => s.id === id)) {
      const no = (why: string) => (setError(why), false);
      if (win?.ladder) return no(`This ${win.what} already has a ladder`);
      const v = readStake(f.stake, f.money, units.unitSizes);
      if (!v?.ok || !(v.amount > 0)) return no(v && !v.ok ? v.error : 'Type the stake first: it is what the dutch splits');
      const goal = readGoal(goalText, v.money, units.unitSizes);
      if (!goal.ok) return no(goal.error);
      const ga = goal.amount;
      id ??= newRolloverId();
      saveLadderSeed({ id, amount: v.amount, money: v.money, book: f.book, source: startWin, goalRungs: ga == null ? (ladderStart?.goalRungs ?? null) : null, goalAmount: ga, createdAt: new Date().toISOString(), ...(joined.length ? { added: joined } : {}) });
    }
    if (from) saveTool(toolWithDutch(loadTool(), from, dutchNotes[from.dutch], id!));
    closeForm();
    router.push(dutchLadderPath(id!));
    return true;
  };
  const dutchButton = (
    <button type="button" className="rounded border border-indigo-700 px-2 py-0.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-600/30" title="Split the stake across several selections instead (opens the Betting Tool)" onClick={() => toDutch()} data-testid="make-dutch">
      Make it a dutch
    </button>
  );

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeForm();
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void save(e.shiftKey);
    }
  };

  // BT-38: "1,5u" is units: the money it makes is shown over the field's right end, never moving the form
  const soloHad = readHad(parseNumber(f.had ?? ''));
  const settleAs = f.type === 'solo' ? soloSettle(f.selection, f.actual, f.result, { part: f.part, had: soloHad }) : null;
  const typed = readStake(f.stake, f.money, units.unitSizes);
  const stake = typed?.ok ? typed.amount : null;
  // 2026-11-28: a hypothetical stake typed as money shows what it is in units: "H$ 150,00 = 1,5u"
  const hypoSize = typed?.ok && typed.units == null && typed.money === 'hypothetical' ? units.unitSizes.hypothetical : null;
  const unitHint = typed && (!typed.ok ? { ok: false, text: typed.error } : typed.units != null ? { ok: true, text: previewText(typed.units, typed.amount, typed.money, formatMoney) } : hypoSize && typed.amount > 0 ? { ok: true, text: moneyPreview(typed.amount, hypoSize, typed.money, formatMoney) } : null);
  if (cashed && f.cashout === cashed.text && cashText(cashed.rate, stake) !== cashed.text) {
    const text = cashText(cashed.rate, stake);
    setCashed({ ...cashed, text });
    setF((x) => ({ ...x, cashout: text }));
  }
  const odds = oddsFromText(f.odds);
  // BT-101: the tick on a new bet and on a pending bet's Edit bet form (a settled bet has nothing left to bank)
  // BT-116: a dutch split's tick is the dutch's (Edit dutch)
  const bankTick = !rollover && !editing?.dutchId && (!editing || f.result === 'pending');
  const legsEstimate = f.type === 'combination' ? legsOdds(f.legs) : null;
  // BT-33: a bonus bet returns its winnings only
  const potential = stake && odds ? winReturn({ stake, odds, money: f.money, hypoBonus: f.hypoBonus }) : 0;
  // BT-22: a team in two games on the game date (this bet's games and every other bet's)
  const filled = typedLegs(f.legs);
  // BT-267: with legs, the bet's part and its overtime are theirs (a mark set on the bet alone, before, can still be changed)
  const partLegs = f.type !== 'solo' && filled.length ? partOfLegs(filled) : null;
  const otLegs = partLegs && (!f.overtime || filled.some((l) => l.overtime)) ? overtimeOfLegs(filled) : '';
  // BT-235: leg rows need the room; a ladder's rung does not change width with its type
  const wide = f.type === 'combination' || !!rollover?.ladder;
  const gameDateISO = (f.gameDate.trim() ? parseDateInput(f.gameDate) : null) ?? (f.placedDate.trim() ? parseDateInput(f.placedDate) : null);
  // BT-340: what is typed in a box row, as a bet on that alone
  const typedPick = (l: Pick<LegForm, 'sport' | 'game' | 'market' | 'selection' | 'part' | 'timeLeft' | 'had'>): PickBet | null =>
    !gameDateISO || !(l.selection.trim() || (f.type === 'solo' && f.betText.trim()))
      ? null
      : { type: f.type, betText: f.type === 'solo' ? f.betText : '', gameDate: gameDateISO, placedDate: '', part: l.part, timeLeft: l.timeLeft, legs: [{ sport: l.sport, game: l.game, market: l.market, selection: l.selection, odds: null, result: 'pending', actual: '', part: l.part, timeLeft: l.timeLeft }] };
  const clashes = gameDateISO ? teamClashes(f.type === 'solo' ? [f.game] : f.legs.map((l) => l.game), gameDateISO, bets.filter((b) => b.id !== editing?.id)) : [];
  // BT-327: his bets on the two teams' earlier meetings, by box
  const before = useBetsBefore(f.type === 'solo' ? [{ key: 'solo', game: f.game }] : f.legs.map((l, i) => ({ key: `leg${i}`, game: l.game })), gameDateISO, editing ? [editing.id] : []);
  // BT-120: the game's national TV, from the NBA schedule ('' = not found or none); football gets its own occasions
  const tvOn = gameDateISO ? nationalTv(nba.schedule, nba.teams, f.type === 'solo' ? [f.game] : f.legs.map((l) => l.game), gameDateISO) : '';
  // the box as shown and saved: the schedule's say until ticked or unticked by hand
  const tvShown = tvTouched ? !!f.tvGame : !!tvOn;
  const football = footballBet(f.type === 'solo' ? [f.sport] : (filled.length ? filled : f.legs).map((l) => l.sport));
  // BT-136
  const formLegs = f.type === 'solo' ? [{ game: f.game, selection: f.selection }] : filled;
  // BT-165: the planned picks this bet looks like ("Place" takes its own off)
  const offPlan = useOffPlan([{ legs: formLegs, betText: f.betText }], gameDateISO ?? todayISO(), !editing && !skipOn && !planned.length);
  const legsFrom = from?.source.kind === 'pp-legs' ? from.source : null;
  const already = legsFrom ? openBetsFrom(bets, legsFrom, formLegs) : [];
  // BT-187: not over picks planned for this ladder, or handed over from another: they leave their plan with this bet
  const canCopy = !editing && !skipOn && !legsFrom && (rollover ? !!rollover.ladder && !rollover.picked : ladderOn && !handed);
  const winNote = win && stakeNote(stake, typed?.ok ? typed.money : f.money, win.paid + sumAdds(joined), win.money, win.kept);
  const guessed = !!legsFrom && f.type === 'combination' && legsEstimate != null && !oddsOverride && sharesGame(formLegs.map((l) => l.game));
  const lastSport = f.type === 'solo' ? f.sport : (f.legs.at(-1)?.sport ?? defaults.sport);

  // BT-281: worked out from when the bet was saved, once its game is over
  const estimated = (selection: string) => editing?.legs.find((l) => l.selection === selection)?.facts?.min?.in;
  const legRows = f.legs.map((l, i) => (
    <div key={i} className="flex items-start gap-2" data-testid="leg-row">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-end gap-2">
          <L label={`Leg ${i + 1} sport`} className={LEG_BOX.sport}>
            <Autocomplete value={l.sport} onChange={(v) => setLeg(i, { sport: v })} openList={() => listFor('sport')} getSuggestions={(q) => suggestFor('sport', q)} aria-label={`Leg ${i + 1} sport`} />
          </L>
          <L label="Game" className={LEG_BOX.game}>
            <Autocomplete value={l.game} onChange={(v) => setLeg(i, { game: v })} getSuggestions={(q) => suggestFor('game', q, l.sport)} aria-label={`Leg ${i + 1} game`} />
          </L>
          <L label="Market" className={LEG_BOX.market}>
            <Autocomplete value={l.market} onChange={(v) => setLeg(i, { market: v })} openList={() => listFor('market', l.sport, l.game)} getSuggestions={(q) => suggestFor('market', q, l.sport, l.game)} aria-label={`Leg ${i + 1} market`} />
          </L>
          <L label="Selection" className={LEG_BOX.selection}>
            <Autocomplete value={l.selection} onChange={(v) => setLeg(i, { selection: v })} getSuggestions={(q) => suggestFor('selection', q, l.sport, l.game)} aria-label={`Leg ${i + 1} selection`} onBlur={() => {
              const cut = withPartEnding(l.selection, l.timeLeft, l.had, l.minIn);
              if (cut) setLeg(i, { selection: cut.text, partHeld: true, part: cut.part, timeLeft: cut.timeLeft, had: cut.had, minIn: cut.minIn });
            }} />
          </L>
          <L label="Odds" className={LEG_BOX.odds}>
            <OddsInput value={l.odds} onChange={(v) => setLeg(i, { odds: v })} aria-label={`Leg ${i + 1} odds`} />
          </L>
          <L label="Result" className={LEG_BOX.result}>
            <select className="field" value={l.result} onChange={(e) => setLeg(i, { result: e.target.value as LegForm['result'], resultHeld: true })} aria-label={`Leg ${i + 1} result`}>
              {RESULTS.map((r) => (
                <option key={r} value={r}>
                  {RESULT_LABEL[r]}
                </option>
              ))}
            </select>
          </L>
          <L label="Actual" className={LEG_BOX.actual}>
            <input className="field" value={l.actual} onChange={(e) => setLeg(i, { actual: e.target.value, actualHeld: true })} placeholder={isFootball(l.sport) ? '2-1' : '11, 111-112'} aria-label={`Leg ${i + 1} actual`} />
          </L>
        </div>
        {fromOther(i)}
        <BetsBefore list={before.get(`leg${i}`)} />
        {/* BT-94: the leg's part of the game */}
        <div className="flex flex-wrap items-center gap-2">
          <PartChips small football={isFootball(l.sport)} score={scoreBox(l)} part={l.part} timeLeft={l.timeLeft} label={`Leg ${i + 1} part of game`} onChange={(part, timeLeft) => setLeg(i, { part, timeLeft, partHeld: true })} had={l.had} onHad={(had) => setLeg(i, { had })} minIn={l.minIn} onMin={(minIn) => setLeg(i, { minIn })} estimated={estimated(l.selection)} />
          <label className="flex items-center gap-1 text-xs text-zinc-400">
            League
            <Autocomplete className="field w-36 py-0.5 text-xs" value={l.league ?? ''} onChange={(v) => setLeg(i, { league: v })} getSuggestions={(q) => suggestFor('league', q, l.sport)} aria-label={`Leg ${i + 1} league`} />
          </label>
          {/* BT-333: no <label>, which would press a chip */}
          <span className="flex min-w-0 items-center gap-1 text-xs text-zinc-400">
            {SPOT}
            <SpotBox small chips={3} value={l.spot ?? ''} onChange={(v) => setLeg(i, { spot: v })} label={`Leg ${i + 1} spot`} />
          </span>
          {/* BT-335 */}
          {!editing && <SpotWarning of={[l]} className="order-last basis-full" />}
          {!editing && <GoingBackNote of={typedPick(l)} className="order-last basis-full" />}
          <ActualHint leg={{ ...l, had: readHad(parseNumber(l.had ?? '')) }} />
          {/* BT-104 */}
          <OvertimePicker value={l.overtime ?? null} result={l.result} name={`leg ${i + 1}`} onChange={(overtime) => setLeg(i, { overtime })} />
          <label className="flex items-center gap-1 text-xs text-zinc-300">
            <input type="checkbox" checked={!!l.noBrainer} onChange={(e) => setLeg(i, { noBrainer: e.target.checked })} aria-label={`Leg ${i + 1} no brainer`} />
            No brainer
          </label>
        </div>
      </div>
      {/* level with the first line of boxes, under their labels */}
      <button type="button" className="mt-5 rounded px-1.5 py-1.5 text-sm leading-5 text-zinc-500 hover:bg-zinc-800 hover:text-red-400" title="Remove this leg" aria-label={`Remove leg ${i + 1}`} onClick={() => removeLeg(i)}>
        ✕
      </button>
    </div>
  ));

  const pays = nextPays(stake ?? 0, f.money, odds);
  const [paysOdds, paysAmount, paysMoney] = [pays?.odds, pays?.amount, pays?.money];
  // BT-280: as text, the same legs are the same thing
  const drawn = JSON.stringify(drawnLegs(f.legs));
  useEffect(() => told.current?.onPays(paysOdds != null && paysAmount != null && paysMoney ? { odds: paysOdds, amount: paysAmount, money: paysMoney, legs: JSON.parse(drawn) } : null), [paysOdds, paysAmount, paysMoney, drawn]);

  if (rung) {
    const small = 'rounded border border-zinc-700 px-2 py-1 text-xs text-zinc-200 hover:border-zinc-500 hover:text-white';
    const pick = (p: PlannedPick) => {
      const on = !used.includes(p);
      setClicked((c) => (on ? [...c.filter((x) => x !== p.id), p.id] : c.filter((x) => x !== p.id)));
      setF((x) => togglePick(x, p, on, oddsOverride, defaults.sport));
    };
    return (
      <form
        className="space-y-3"
        aria-label={`Rung ${rung.n}`}
        data-testid="rung-form"
        onSubmit={(e) => {
          e.preventDefault();
          void save(false);
        }}
      >
        <p className="text-sm text-zinc-300" data-testid="rung-rides">
          All of it goes on this rung: <b className={`whitespace-nowrap ${MONEY_TEXT[f.money] || 'text-white'}`}>{stake != null ? formatMoney(stake, f.money) : f.stake}</b>
          {!!rollover?.more && <span className="text-zinc-400"> ({formatMoney(rollover.more, rollover.money)} of it added)</span>}
        </p>
        {rung.picks.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" data-testid="rung-picks">
            <span className="text-xs text-zinc-400">Planned:</span>
            {rung.picks.map((p) => (
              <button key={p.id} type="button" className={`rounded border px-2 py-1 text-left text-xs [overflow-wrap:anywhere] ${used.includes(p) ? 'border-indigo-400 bg-indigo-600/40 text-white' : 'border-dashed border-zinc-600 text-zinc-200 hover:border-zinc-400'}`} aria-pressed={used.includes(p)} title={used.includes(p) ? 'Take it off this rung again' : 'Put it on this rung as a leg'} onClick={() => pick(p)}>
                {p.selection}
                {p.odds != null && <span className="ml-1.5 tabular-nums text-zinc-400">{formatOdds(p.odds)}</span>}
              </button>
            ))}
          </div>
        )}
        <div className="space-y-2">{legRows}</div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={small} onClick={() => setLegs((legs) => [...legs, { ...emptyLeg(lastSport), ...nbMark(f.noBrainer) }])}>
            + Leg
          </button>
          {dutchButton}
          {canCopy && <CopyFromBet ladder={rollover?.rolloverId} onPick={copyFrom} />}
          {original.line}
          {removed.line}
        </div>
        <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
          <L label="Total odds *" className="w-32">
            <OddsInput inputRef={oddsRef} value={f.odds} onChange={setTotalOdds} placeholder="2.10, -114" aria-label="Rung odds" />
          </L>
          <L label="Book" className="w-36">
            <Autocomplete value={f.book} onChange={(v) => set('book', v)} openList={() => listFor('book')} getSuggestions={(q) => suggestFor('book', q)} aria-label="Rung book" />
          </L>
          <L label="Situation" className="w-28">
            <SituationSelect value={formOnlyLive(f) ? 'live' : f.situation} onlyLive={formOnlyLive(f)} onChange={(s) => set('situation', s)} label="Rung situation" />
          </L>
          <L label="Game date" className="w-36">
            <DateField value={f.gameDate} onChange={night.change} aria-label="Rung game date" />
            {night.hint}
          </L>
          <span className="ml-auto text-right">
            <span className="block text-xs text-zinc-400">Pays</span>
            <span className="block whitespace-nowrap text-2xl font-bold tabular-nums leading-8 text-emerald-400" data-testid="rung-pays">
              {pays ? formatMoney(pays.amount, pays.money) : '-'}
            </span>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <label className="flex w-fit items-center gap-1.5 text-sm text-zinc-300">
            <input type="checkbox" checked={f.noBrainer} onChange={(e) => setF((x) => withNoBrainer(x, e.target.checked))} aria-label="Rung no brainer" />
            No brainer{filled.length > 1 && <span className="text-xs text-zinc-500">(all legs)</span>}
          </label>
          <OccasionTicks
            tv={tvShown}
            onTv={(on) => {
              setTvTouched(true);
              set('tvGame', on);
            }}
            tvTitle={tvOn ? `On national TV: ${tvOn}` : undefined}
            special={f.special ?? null}
            onSpecial={(s) => set('special', s)}
          />
        </div>
        {f.special && <SpecialList special={f.special} choices={specialChoices(football, bets, f.special)} onChange={(s) => set('special', s)} />}
        {/* a settled bet copied brings its result, which has its box in the window */}
        {f.result !== 'pending' && <p className="text-xs text-amber-300">Saved as {RESULT_LABEL[f.result]}: {raw.result === 'pending' ? 'what its legs say' : 'the result copied'}. &quot;More…&quot; has its box.</p>}
        {clashes.map((c) => (
          <p key={c.team} className="text-sm text-amber-300" data-testid="team-clash">
            ⚠ {clashText(c)}
          </p>
        ))}
        {offPlan.lines}
        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <button type="submit" className="btn btn-primary flex-1 justify-center py-3 text-lg font-semibold" disabled={saving} data-testid="place-rung">
            Place rung {rung.n}
          </button>
          <button type="button" className="btn" title="The whole bet window, with what is typed here: notes, label, confidence and the rest" onClick={() => rung.more({ ...withPlanNote(asBetForm(plain), planNote(used, filled.length > 1)), tvGame: tvShown }, used, { copied, cashed, dateHeld })} data-testid="rung-more">
            More…
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className={FORM_WINDOW} onMouseDown={(e) => e.target === e.currentTarget && closeForm()}>
      <form
        role="dialog"
        aria-modal="true"
        aria-label={editing ? 'Edit bet' : skipWas ? 'Edit skipped bet' : rollover ? (rollover.ladder ? 'Add ladder rung' : shots ? `Add to ${shots.length} banked bets` : 'Add rollover leg') : 'New bet'}
        className={`card w-full space-y-4 p-5 ${wide ? 'max-w-[1640px]' : 'max-w-3xl'}`}
        onKeyDown={onKeyDown}
        onSubmit={(e) => {
          e.preventDefault();
          void save(false);
        }}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{editing ? 'Edit bet' : skipWas ? 'Edit skipped bet' : rollover ? (rollover.ladder ? 'Add ladder rung' : shots ? `Add to ${shots.length} banked bets` : 'Add rollover leg') : 'New bet'}</h2>
          <span className="text-xs text-zinc-500">Enter saves · Ctrl+Shift+Enter saves and adds another · Esc closes</span>
        </div>

        {(canSkip || canCopy || copied.length > 0) && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
        {canSkip && (
          <div className={`flex flex-wrap items-center gap-3 ${skipOn ? 'flex-1' : ''}`} data-testid="skip-option">
            <label className="flex items-center gap-1.5 text-zinc-300" title="A bet you did not place: it is kept with the reason and counts in no total">
              <input
                type="checkbox"
                checked={skipOn}
                disabled={!!skipWas}
                onChange={(e) => {
                  setSkipOn(e.target.checked);
                  if (e.target.checked && !SKIP_RESULTS.includes(f.result as SkipResult)) set('result', 'pending');
                }}
              />
              Skipped
            </label>
            {skipOn && (
              <label className="flex min-w-80 flex-1 items-center gap-2">
                <span className="text-xs text-zinc-400">Why *</span>
                <span className="flex-1">
                  <SkipWhy value={skipWhy} onChange={setSkipWhy} />
                </span>
              </label>
            )}
          </div>
        )}
        {canCopy && <CopyFromBet ladder={rollover?.rolloverId} onPick={copyFrom} />}
        {!skipOn && original.line}
        </div>
        )}

        {win && (
          <div className="space-y-1 rounded-md border border-indigo-500/40 bg-indigo-500/10 px-3 py-2 text-sm text-indigo-200" data-testid="from-win">
            <p>
              From {win.name}: {win.what === 'bet' ? 'it won' : win.kept != null ? 'its extra win paid' : 'it paid'} <b className={MONEY_TEXT[win.money] || 'text-white'}>{formatMoney(win.paid, win.money)}</b>.{' '}
              {ladderOn && joined.length > 0 && (
                <span data-testid="win-joined">
                  With <b className={MONEY_TEXT[win.money] || 'text-white'}>{formatMoney(sumAdds(joined), win.money)}</b> from {joinedFrom(joined)}.{' '}
                </span>
              )}
              {!ladderOn ? <span className="text-amber-300">⚠ Not a ladder any more: saved as a plain bet, with no link to the {win.what}.</span> : winNote && !winNote.own && <span data-testid="win-stake">{winNote.text}</span>}
            </p>
            {ladderOn && winNote?.own && (
              <p className="text-amber-300" data-testid="win-stake">
                ⚠ {winNote.text}
              </p>
            )}
          </div>
        )}

        {legsFrom && (
          <div className="space-y-1 rounded-md border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-sm text-sky-200" data-testid="from-pp">
            <p>
              From {batches.find((b) => b.id === legsFrom.batch)?.name ?? 'a PP batch'}. This bet is in <b className={MONEY_TEXT[f.money] || 'text-white'}>{MONEY_OPTION_LABEL[f.money]}</b> money and goes in the Bets log; the batch does not change.
            </p>
            {already.length > 0 && (
              <p className="text-amber-300" data-testid="already-bet">
                ⚠ Already on {already.length === 1 ? 'an open bet' : `${already.length} open bets`}: {already.map((b) => `${betLabel(b)} (${formatMoney(b.stake, b.money)} @ ${formatOdds(b.odds, 2)})`).join(', ')}
              </p>
            )}
            {guessed && (
              <p className="text-amber-300" data-testid="same-game-guess">
                ⚠ Legs from the same game: the book prices them differently, so the odds multiplied are only a guess.
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <L label={shots ? 'Stake' : `Stake (${MONEY_SYMBOL[f.money]})${skipOn ? '' : ' *'}`}>
            <span className="relative flex flex-col">
              <input ref={stakeRef} className="field" inputMode="decimal" value={shots ? 'Each its own' : f.stake} readOnly={!!rollover} title={shots ? 'What each shot has banked: the list below' : rollover ? 'The banked payout: the whole of it rolls on' : 'An amount, or units: "1u", "0,5u"'} onChange={(e) => set('stake', e.target.value)} aria-label="Stake" />
              {unitHint && !shots && (
                <span className={`pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 truncate rounded bg-zinc-900 px-1 text-[11px] tabular-nums ${unitHint.ok ? 'text-sky-300' : 'text-amber-300'}`} style={{ maxWidth: '90%' }} title={unitHint.text} data-testid="unit-preview">
                  {unitHint.text}
                </span>
              )}
            </span>
          </L>
          <L label={skipOn ? 'Total odds' : 'Total odds *'}>
            <span className="relative flex flex-col">
              <OddsInput inputRef={oddsRef} value={f.odds} onChange={setTotalOdds} placeholder="2.10, -114, 5/2" aria-label="Odds" />
              {legsEstimate != null &&
                (!oddsOverride && oddsFromText(f.odds) === legsEstimate ? (
                  <span className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 rounded bg-zinc-900 px-1 text-[11px] text-amber-300" title="The legs' odds multiplied. Type the book's real price over it." data-testid="total-odds-estimated">
                    estimated
                  </span>
                ) : (
                  <button type="button" tabIndex={-1} className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded bg-zinc-900 px-1 text-[11px] text-zinc-400 hover:text-white" title="Use the legs' odds multiplied" onClick={() => setTotalOdds(String(legsEstimate))} data-testid="total-odds-use-legs">
                    legs {formatOdds(legsEstimate, 2)}
                  </button>
                ))}
            </span>
            {rollover?.shot && !shots && <WhatIfPreview shot={rollover.shot} odds={f.odds} money={rollover.money} unitSize={rollover.shot.unitSize} />}
          </L>
          <L label={skipOn ? 'Woulda' : 'Result *'}>
            <select className="field" value={f.result} onChange={(e) => setResult(e.target.value as BetForm['result'])} aria-label="Result">
              {(skipOn ? SKIP_RESULTS : RESULTS).map((r) => (
                <option key={r} value={r}>
                  {RESULT_LABEL[r]}
                </option>
              ))}
            </select>
            {f.type === 'solo' && fromOther(0)}
          </L>
          {f.result === 'cash-out' ? (
            <L label={shots ? `Cash-out amount * (on the first, ${formatMoney(rollover!.stake, rollover!.money)}; the others in proportion)` : 'Cash-out amount *'}>
              <input className="field" inputMode="decimal" value={f.cashout} onChange={(e) => set('cashout', e.target.value)} aria-label="Cash-out amount" />
            </L>
          ) : shots ? null : (
            <div className="flex flex-col justify-end">
              <span className="text-xs text-zinc-500">Potential return</span>
              <span className="text-lg font-semibold text-emerald-400" data-testid="potential-return">
                {formatMoney(potential, profitMoney(f.money))}
              </span>
            </div>
          )}
        </div>

        {/* BT-33: the balance of this money + book, and what the stake leaves (a warning, never a block) */}
        {twiceOn && <TwiceLine stake={stake} money={f.money} />}
        {!editing && !skipOn && !shots && !apart && <BalanceHint money={f.money} hypoBonus={f.hypoBonus} book={f.book} stake={rollover ? 0 : (stake ?? 0) * (twiceOn ? 2 : 1)} ladder={ladderOn ? startId : undefined} />}
        {!editing && !skipOn && !shots && !rollover && <BonusLimitHint money={f.money} hypoBonus={f.hypoBonus} book={f.book} stake={(stake ?? 0) * (twiceOn ? 2 : 1)} legs={f.type === 'solo' ? [f] : filled} date={gameDateISO ?? todayISO()} situation={f.situation} />}

        {shots && (
          <div className="space-y-2 rounded-md border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-sm text-sky-200">
            <p>One bet on each of these, with all it has banked:</p>
            <ManyShots shots={shots} odds={f.odds} bookFor={(i) => bookOf(shots[i]!, f.book, shotsBook)} />
          </div>
        )}
        {rollover && !shots && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-sm text-sky-200">
          <p data-testid="rollover-note">
            {rollover.ladder ? (
              rollover.more ? (
                <>
                  Ladder: the whole payout, {formatMoney(rollover.stake - rollover.more, rollover.money)}, and the {formatMoney(rollover.more, rollover.money)} added go on this rung.
                </>
              ) : (
                <>Ladder: the whole payout, {formatMoney(rollover.stake, rollover.money)}, goes on this rung.</>
              )
            ) : (
              <>Rollover: the whole banked payout, {formatMoney(rollover.stake, rollover.money)}, goes on this bet. Its odds multiply the shot&apos;s.</>
            )}
          </p>
          {rollover.ladder && dutchButton}
          </div>
        )}

        {closer && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400" data-testid="closer-line">
            <span>A closer is one bet and is not banked again: “×2” and “Bank it if it wins” are off.</span>
            <button type="button" className="rounded border border-zinc-700 px-2 py-0.5 text-zinc-200 hover:border-zinc-500 hover:text-white" title="Back to a normal bet, with the stake it had" onClick={noCloser} data-testid="not-closer">
              × not a closer
            </button>
          </div>
        )}

        {!editing && !rollover && !skipOn && !f.hypoBonus && (
          <div className="flex flex-wrap items-center gap-3 text-sm" data-testid="ladder-option">
            <label className="flex items-center gap-1.5 text-zinc-300" title="Rung 1 of a new ladder: each win puts the whole payout on the next rung, until a rung loses or you take the money">
              <input type="checkbox" checked={ladderOn} onChange={(e) => setLadderOn(e.target.checked)} aria-label="Ladder" />
              Ladder
            </label>
            {ladderOn && (
              <>
                {!!handed?.planned?.length && (
                  <span className="text-xs text-indigo-200" data-testid="handed-plan">
                    planned next: {handed.planned.map((p) => p.selection).join(', ')}
                  </span>
                )}
                <span className="text-xs text-zinc-500">goal (optional):</span>
                <GoalBox className="field py-0.5 text-xs" money={f.money} value={goalText} onChange={setGoalPick} />
                {/* picks handed over from another ladder are the first bet: no dutch */}
                {!handed && dutchButton}
              </>
            )}
          </div>
        )}

        <ForMission offered={offered} mission={mission} onPick={setForMission} />

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1" data-testid="tick-line">
          <label className="flex w-fit items-center gap-1.5 text-sm text-zinc-300" title="Marks the bet as a no brainer: its bet cell is highlighted in the table (X on a selected row)">
            <input type="checkbox" checked={f.noBrainer} onChange={(e) => setF((x) => withNoBrainer(x, e.target.checked))} aria-label="No brainer" />
            No brainer{f.type === 'combination' && f.legs.length > 1 && <span className="text-xs text-zinc-500">(all legs)</span>}
          </label>
          {canTwice && <TwiceTick on={twiceOn} onChange={setTwicePick} />}
          {canSecond && (
            <>
              <TwiceTick on={secondOn} onChange={setTwicePick} />
              {secondOn && (
                <span className="text-xs text-amber-200" data-testid="second-line">
                  One copy goes on this rollover; you are asked where the other goes
                </span>
              )}
            </>
          )}
          {/* BT-120 */}
          <OccasionTicks
            tv={tvShown}
            onTv={(on) => {
              setTvTouched(true);
              set('tvGame', on);
            }}
            tvTitle={tvOn ? `On national TV: ${tvOn}` : undefined}
            special={f.special ?? null}
            onSpecial={(s) => set('special', s)}
          />
        </div>
        {!skipOn && <ConfidencePicker value={f.confidence ?? null} onChange={(c) => set('confidence', c)} />}
        {f.special && <SpecialList special={f.special} choices={specialChoices(football, bets, f.special)} onChange={(s) => set('special', s)} />}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 empty:hidden">
        {bankTick && !skipOn && !apart && <BankOnWinTick on={bankOn} allowed={!ladderOn && odds != null && autoBankable({ odds, money: f.money, hypoBonus: f.hypoBonus, ladder: editing?.ladder ?? null, dutchId: editing?.dutchId ?? null })} onChange={setBankPick} />}
        {banked.length > 0 && (
          <button type="button" className={`rounded px-2 py-0.5 text-sm font-semibold ${bankOpen ? 'bg-sky-500/30 text-sky-100' : 'bg-sky-600/20 text-sky-300 hover:bg-sky-600/40 hover:text-sky-100'}`} aria-expanded={bankOpen} title="Make this bet the next leg of a banked win: it takes the banked money as its stake, and keeps what you typed" onClick={() => setBankOpen((o) => !o)} data-testid="add-to-banked">
            Add to a banked bet…
          </button>
        )}
        {bankOpen && banked.length > 0 && (
          <div
            role="group"
            aria-label="Add to a banked bet"
            className="w-full max-w-xl basis-full rounded-md border border-zinc-700 bg-zinc-900 p-2 text-xs"
            onKeyDown={(e) => {
              if (e.key !== 'Escape') return;
              e.preventDefault();
              e.stopPropagation();
              setBankOpen(false);
            }}
            data-testid="form-bank-list"
          >
            <BankList choices={banked} next={odds} onAdd={(ids) => void toCloser(ids)} addTitle={() => 'Makes this bet the closer, with all that is banked as its stake. Nothing is saved until you save the form.'} />
          </div>
        )}
        </div>

        {presets.length > 0 && !rollover && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-zinc-500">Stakes:</span>
            {presets.map((p) => (
              <button key={p} type="button" tabIndex={-1} className="chip" onClick={() => set('stake', String(p))}>
                {formatMoney(p, f.money)}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
          <L label="Money">
            {moneyLocked ? (
              <span className={`field ${MONEY_TEXT[f.money]}`} title="Set by the rollover or ladder it is in" data-testid="money-locked">
                {shots?.some((s) => s.money !== f.money) ? 'Each its own' : MONEY_OPTION_LABEL[f.money]}
              </span>
            ) : (
              <MoneySelect value={f.money} hypoBonus={(bankroll.hypoBonus.books.length > 0 && !ladderOn && !editing?.ladder && !skipOn) || f.hypoBonus ? !!f.hypoBonus : undefined} onChange={(m, hb) => setF((x) => withMoney(x, m, units.unitSizes, hb))} />
            )}
          </L>
          <L label="Book">
            <Autocomplete value={f.book} onChange={(v) => set('book', v)} openList={() => listFor('book')} getSuggestions={(q) => suggestFor('book', q)} aria-label="Book" />
          </L>
          <L label="Type">
            <select className="field" value={f.type} onChange={(e) => setType(e.target.value as BetForm['type'])} aria-label="Type">
              {BET_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t === 'solo' ? 'Solo' : 'Combination'}
                </option>
              ))}
            </select>
          </L>
          <L label="Situation">
            <SituationSelect value={formOnlyLive(f) ? 'live' : f.situation} onlyLive={formOnlyLive(f)} onChange={(s) => set('situation', s)} label="Situation" />
          </L>
          <L label="Placed date">
              <DateField value={f.placedDate} onChange={(v) => set('placedDate', v)} aria-label="Placed date" />
            </L>
          <L label="Game date">
              <DateField value={f.gameDate} onChange={night.change} aria-label="Game date" />
              {night.hint}
            </L>
        </div>

        {f.type === 'solo' && filled.length > 0 && (
          <p className="text-xs text-amber-300" data-testid="solo-has-legs">
            ⚠ A Solo is saved without the {filled.length === 1 ? 'leg' : `${filled.length} legs`} you typed ({legsText(filled) || 'no selection yet'}). Pick Combination to have {filled.length === 1 ? 'it' : 'them'} back.
          </p>
        )}
        {f.type === 'solo' ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <L label="Sport">
              <Autocomplete value={f.sport} onChange={(v) => set('sport', v)} openList={() => listFor('sport')} getSuggestions={(q) => suggestFor('sport', q)} aria-label="Sport" />
            </L>
            <div className="min-w-0">
              <L label="Game">
                <Autocomplete value={f.game} onChange={(v) => set('game', v)} getSuggestions={(q) => suggestFor('game', q, f.sport)} aria-label="Game" />
              </L>
              <BetsBefore list={before.get('solo')} />
            </div>
            <L label="Market">
              <Autocomplete value={f.market} onChange={(v) => set('market', v)} openList={() => listFor('market', f.sport, f.game)} getSuggestions={(q) => suggestFor('market', q, f.sport, f.game)} aria-label="Market" />
            </L>
            <L label="Selection">
              <Autocomplete value={f.selection} onChange={(v) => set('selection', v)} getSuggestions={(q) => suggestFor('selection', q, f.sport, f.game)} aria-label="Selection" onBlur={() => setF(withSoloEnding)} />
            </L>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-baseline gap-3">
                <span className="text-sm font-medium">Legs (optional)</span>
                {removed.line}
              </span>
              <button type="button" className="btn text-xs" onClick={() => setLegs((legs) => [...legs, { ...emptyLeg(lastSport), ...nbMark(f.noBrainer) }])}>
                + Add leg
              </button>
            </div>
            {legRows}
            {filled.length === 0 &&
              (quickAddLegs(f.betText) ? (
                <p className="text-xs text-zinc-500">No legs filled in: total odds only. Fill in 2 or more to track each one.</p>
              ) : (
                <p className="text-xs text-amber-300" data-testid="no-legs-solo">
                  No legs filled in: saved as a Solo. Fill in 2 or more, or write the bet text as {'"a + b"'}.
                </p>
              ))}
            {filled.length === 1 && (
              <p className="text-xs text-amber-300" data-testid="one-leg">
                One leg is a Solo bet: fill in another leg, or it is saved as a Solo.
              </p>
            )}
          </div>
        )}

        <div className={f.type === 'solo' ? 'grid grid-cols-[3fr_1fr] gap-3' : ''}>
          <L label={textNow && !f.betText ? `Bet text (from the ${f.type === 'solo' ? 'selection' : 'legs'}, until you type your own)` : 'Bet text'}>
            <Autocomplete value={f.betText || (textEmptied ? '' : textNow)} onChange={(v) => (set('betText', v), setTextEmptied(!v))} getSuggestions={(q) => suggestFor('betText', q)} aria-label="Bet text" placeholder='ends with "@2h", "@4q", "@more 5 min left in 3q had 18 min 24"? it sets Part of game' title='"had 18" is what he had coming in, "min 24" the minutes he had played' onBlur={() => {
              setTextEmptied(false);
              // BT-94: an "@2h" ending moves into the chips below
              setF(withTextEnding);
            }} />
          </L>
          {/* BT-301: a combination's are on its legs */}
          {f.type === 'solo' && (
            <L label="League">
              <Autocomplete value={f.league ?? ''} onChange={(v) => set('league', v)} getSuggestions={(q) => suggestFor('league', q, f.sport)} aria-label="League" />
            </L>
          )}
        </div>
        {f.type === 'solo' && (
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-xs text-zinc-400">{SPOT}</span>
            <SpotBox value={f.spot ?? ''} onChange={(v) => set('spot', v)} placeholder="the kind of situation it is" />
            {!editing && <SpotWarning of={[f]} />}
            {!editing && <GoingBackNote of={typedPick(f)} />}
          </div>
        )}
        {/* not a <label>: a click on its caption would press the first chip */}
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xs text-zinc-400">Part of game</span>
          <PartChips football={f.type === 'solo' || !filled.length ? isFootball(f.sport) : filled.every((l) => isFootball(l.sport))} score={scoreBox(f)} {...(partLegs ? { ...partLegs, fromLegs: partLegs } : { part: f.part, timeLeft: f.timeLeft })} onChange={(part, timeLeft) => setF((x) => ({ ...x, part, timeLeft, partHeld: true }))} had={f.had} onHad={onePick(f) ? (had) => set('had', had) : undefined} minIn={f.minIn} onMin={onePick(f) ? (minIn) => set('minIn', minIn) : undefined} estimated={estimated(f.selection)} />
        </div>

        {/* BT-27: a label chip and what actually happened (a combination's actuals are on its legs) */}
        <div className="grid gap-3 md:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1">
          <L label="Label">
            <span className="flex items-center gap-2">
              <span className="min-w-0 flex-1">
                <Autocomplete value={f.label} onChange={(v) => set('label', v)} getSuggestions={(q) => { const c = labelContext(f.type === 'solo' ? [f] : filled); return suggestFor('label', q, c.sport, undefined, c.market); }} onAccept={(v) => {
                  setBullshitPicked(isBullshitLabel(v));
                  if (normalize(v) === normalize(COACHING_LABEL)) focusWhy();
                }} placeholder="lost by one" aria-label="Label" />
              </span>
              {f.label.trim() && <ToneToggle tone={tonePick ?? toneOf(labelTones, f.label)} onChange={setTonePick} />}
            </span>
          </L>
          {/* BT-110: why this bet got its label (one line, optional, shown on hovering the chip) */}
          {f.label.trim() && <WhyBox ref={whyRef} className="w-full" value={f.labelWhy ?? ''} onChange={(v) => set('labelWhy', v)} />}
          <ReasonsBox label={f.label} value={f.labelReasons ?? []} onChange={(v) => set('labelReasons', v)} focusFirst={bullshitPicked} />
          <InjuryBox label={f.label} value={f.labelInjury ?? null} onChange={(v) => set('labelInjury', v)} fill={!hurtBefore} on={() => {
            const v = formToBet(f);
            return v.ok ? [{ ...v.value, id: '' } as Bet] : [];
          }} />
          </div>
          {f.type === 'solo' && (
            <L label="What happened">
              <span className="relative block">
                <input className="field" value={f.actual} onChange={(e) => setF((x) => ({ ...x, actual: e.target.value, actualHeld: true }))} placeholder={isFootball(f.sport) ? '2-1' : '24 pts'} aria-label="What happened" />
                {/* 2026-12-05: a selection that is a line ("Shai 30+") offers to settle the bet from what happened */}
                {settleAs && (
                  <button type="button" tabIndex={-1} className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded border border-zinc-700 bg-zinc-900 px-1.5 text-[11px] text-zinc-300 hover:text-white" title={`${f.selection} with ${f.actual}: set the result to ${RESULT_LABEL[settleAs]}`} onClick={() => setResult(settleAs)} data-testid="settle-from-actual">
                    Settle: {RESULT_LABEL[settleAs]}
                  </button>
                )}
              </span>
              <ActualHint leg={{ selection: pickText(f.selection, f.betText), actual: f.actual, part: f.part, had: soloHad, result: f.result, sport: f.sport }} />
            </L>
          )}
        </div>
        {/* BT-104: the game went to overtime (next to "What happened") */}
        <div className="-mt-1 flex items-center gap-2 text-xs text-zinc-500">
          {otLegs ? (
            <span data-testid="ot-from-legs" title="Set by the OT marks on the legs above">
              <b className="font-semibold text-zinc-300">{otLegs}</b> · from the legs
            </span>
          ) : (
            <>
              <OvertimePicker value={f.overtime ?? null} result={f.result} onChange={(overtime) => set('overtime', overtime)} />
              {f.overtime && <span>{OVERTIME_HINT[f.overtime]}</span>}
            </>
          )}
        </div>

        {/* BT-52: the three notes, as in the table */}
        <div className="grid gap-3 md:grid-cols-3">
          <div className="min-w-0" {...takePictures('pre')}>
            <L label="Pre">
              <textarea className="field min-h-20" value={f.preAnalysis} onChange={(e) => set('preAnalysis', e.target.value)} placeholder="Why this bet" aria-label="Pre note" title="Ctrl+V or drop a picture to add it" />
            </L>
            <PictureStrip thumbs={thumbsOf('pre')} label={SLOT_LABEL.pre} />
          </div>
          <div className="min-w-0" {...takePictures('live')}>
            <L label="Live">
              <textarea className="field min-h-20" value={f.liveAnalysis} onChange={(e) => set('liveAnalysis', e.target.value)} placeholder="During the game" aria-label="Live note" title="Ctrl+V or drop a picture to add it" />
            </L>
            <PictureStrip thumbs={thumbsOf('live')} label={SLOT_LABEL.live} />
          </div>
          <div className="min-w-0" {...takePictures('post')}>
            <L label="Post">
              <textarea className="field min-h-20" value={f.postAnalysis} onChange={(e) => set('postAnalysis', e.target.value)} placeholder="What happened" aria-label="Post note" title="Ctrl+V or drop a picture to add it" />
            </L>
            <PictureStrip thumbs={thumbsOf('post')} label={SLOT_LABEL.post} />
          </div>
        </div>

        {clashes.map((c) => (
          <p key={c.team} className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-300" data-testid="team-clash">
            ⚠ {clashText(c)}
          </p>
        ))}

        <FormBar>
          {error && (
            <p role="alert" className="text-sm text-red-400">
              {error}
            </p>
          )}
          {offPlan.lines}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn" onClick={closeForm}>
              Cancel
            </button>
            {!editing && !rollover && !skipWas && (
              <button type="button" className="btn" disabled={saving} onClick={() => void save(true)}>
                Save and add another
              </button>
            )}
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {editing ? 'Save changes' : 'Save'}
            </button>
          </div>
        </FormBar>
      </form>
    </div>
  );
}

/** BT-235: a leg's boxes: the widths they never go under (they wrap instead), and who gets the spare room. */
const LEG_BOX = {
  sport: 'w-32 grow',
  game: 'w-72 grow-[4]',
  market: 'w-44 grow',
  selection: 'w-72 grow-[4]',
  odds: 'w-24',
  result: 'w-32',
  actual: 'w-32',
} as const;

function L({ label, className = '', children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <label className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <span className="text-xs text-zinc-400">{label}</span>
      {children}
    </label>
  );
}
