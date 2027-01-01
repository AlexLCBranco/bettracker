'use client';

import { createContext, Fragment, useContext, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useSlim } from './narrow';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatDate, formatDayHeader, formatDayMonth, formatGameDay, parseDateInput } from '@/lib/dates';
import { betLabel, duplicateDutchDraft, dutchSummary, dutchWithShots, editDutchDraft, rowBets, rowKey, type GroupOutcome } from '@/lib/dutch';
import { DescriptionMark, DescriptionRow, type DescriptionControl } from './Description';
import { WhatIfPanel, type WhatIfControl } from './WhatIf';
import { allWinOdds, allWinText, dutchIfs } from '@/lib/dutchIfs';
import { footballDayUrl, nbaSlateUrl, nightlyUrl, whiteboardDayUrl } from '@/lib/dayLinks';
import { BigDayChip } from './BigDay';
import { DayOrderButton, type OrderControl } from './DayOrder';
import { DayNoteChip, DayNoteLine } from './DayNote';
import { duplicateForm } from '@/lib/form';
import { isEstimated } from '@/lib/voidLegs';
import { GoalBars, RungBar } from './LadderBars';
import { LadderAfter } from './LadderAfter';
import { LadderPlan } from './LadderPlan';
import { AddedRow, useWinNames } from './LadderMoney';
import { SkippedRow } from './Skipped';
import { skipsByRung, type SkipDay } from '@/lib/skippedBets';
import { formatMoney, formatOdds, MONEY_SYMBOL, oddsFromText, parseNumber, ownProfit, profitMoney, winReturn, type MoneyScope } from '@/lib/money';
import { HYPO_BONUS_TITLE, MONEY_TEXT, MONEY_TITLE } from './moneyStyle';
import { SITUATION_TAG, SITUATION_TEXT, SITUATION_TONE } from './situationStyle';
import { cashedSteps, chainPill, rungWord } from '@/lib/cards';
import { betResultLabel, cashoutLabel, cashoutLine, readCashout, type CashoutMode } from '@/lib/cashout';
import { useCashoutMode } from './useCashoutMode';
import { Odds, oddsTip } from './OddsTips';
import { RESULT_LABEL, RESULTS, SITUATIONS, type Bet, type BetInput, type Leg, type Result, type Situation, type WouldHave, type Money } from '@/lib/types';
import { WouldaChip } from './Woulda';
import { useUnitsView } from './Money';
import { asUnitBets, formatUnits, perUnit, readStake, toUnits, type UnitBets } from '@/lib/units';
import type { Field } from '@/lib/autocomplete';
import { useApp } from './AppProvider';
import { useFolds, type FoldControl } from './useFolds';
import { foldKey } from '@/lib/folds';
import { earlierKey, earlierRungs, earlierText, foundEarlier, type Found } from '@/lib/rungsShown';
import { Autocomplete } from './Autocomplete';
import { OddsInput } from './OddsInput';
import { comboHits, dutchHits, missesTitle, multiWinLabel } from '@/lib/hits';
import { takesScore, type PickOn } from '@/lib/teamPick';
import { isFootball, splitGames, tidyText } from '@/lib/tidy';
import { DutchSettleButtons } from './DutchSettle';
import { LadderLinks } from './LadderLinks';
import type { CountNumber } from '@/lib/countNumbers';
import { RowMenu, type MenuItem } from './RowMenu';
import { GameTarget } from './GameEditor';
import { isNoBrainer, LegNoBrainerButton, NoBrainerButton, NoBrainerMarks, useToggleLegNoBrainer, useToggleNoBrainer } from './NoBrainer';
import { OccasionChips } from './Occasion';
import { groupTags, occasionTags } from '@/lib/occasion';
import { MissionMark } from './MissionMark';
import { linksForBets } from '@/lib/gameLinks';
import { GameLinkMarks } from './GameLinkMarks';
import { boardMark, gameMarks, markGameKey, pasted, type GameMark } from '@/lib/boxScore';
import { betTone, groupTone, resultTone, type Tone } from '@/lib/tone';
import { TONE_BADGE, TONE_EDGE, TONE_INNER, TONE_RAIL, TONE_TEXT } from './tone';
import { dayGames, type DayGame } from '@/lib/gamesInvolved';
import { betResultLine, betsText, blockAt, displayGame, dutchResultLine, legGames, legMarkets, mergeHalves, recordText, weekTotals, type DayGroup, type DayNet } from '@/lib/table';
import { SECTION_LABEL } from '@/lib/view';
import type { Settler } from './useSettle';
import { legKey, losingLegs } from '@/lib/actuals';
import { betLead, canWinByLead, leadOf } from '@/lib/earlyLead';
import { boxCheck } from '@/lib/extras';
import { otherActuals } from '@/lib/sameActual';
import { CLOSE_BY, legMargin, marginText } from '@/lib/margin';
import { DUTCH_TYPE_LABEL, dutchLabel, dutchTexts, groupLink, rolloverLabel } from '@/lib/dutchNotes';
import { dutchName, dutchTag, dutchType, dutchWord, isDutchIsh, rolloverName, rungNames, typedDutchName } from '@/lib/dutchName';
import { DUTCH_LEVEL_LABEL, dutchLevel } from '@/lib/dutchLevel';
import { normalize } from '@/lib/autocomplete';
import { whyText } from '@/lib/labelReasons';
import { Annotator, LabelChip, LossLine } from './Annotator';
import { BankOnWinMark } from './BankOnWin';
import { CoverLine, useCover } from './Cover';
import { ladderLegCount, playingDutch, playingRung } from '@/lib/ladderLegs';
import { groupNoBrainer, markLeg } from '@/lib/noBrainer';
import { ConfidenceMark } from './Confidence';
import { halfTexts, inHalf, partOf as splitPart, splitOffered } from '@/lib/splitShot';
import { AddLeg } from './AddLeg';
import { HalvesChip, PartChip, SplitLine, TwiceChip, useSplitWas } from './SplitShot';
import { findTwin } from '@/lib/twice';
import { SpotChip } from './SpotChip';
import { usePickItems } from './BadInfo';
import { commonSpot, spotOfBets } from '@/lib/spot';
import { useTwice } from './useTwice';
import { halvesLine, shotLine, shotRows } from '@/lib/shotRow';
import { dutchWaiting, ownIndexes, ownText, singlesOdds, singlesOf, splitView, voidedOdds } from '@/lib/rungParts';
import { asRung, canBeRungOne, chainLegs, chainPending, chainSummary, chainTotalOdds, chainWouldPay, couldPay, firstFactor, goalText, isLadder, ladderOf, ladderProgress, ladderStrip, tierOf, type ChainOutcome, ridesNow } from '@/lib/rollover';
import type { Rollover } from './useRollover';
import { CopyCardsButton, useCopyCards } from './CardsCopy';
import { partTag, type GamePart } from '@/lib/part';
import { badInfo, withoutHad } from '@/lib/badInfo';
import { gotText, hadText, otherCount, pickText, readHad, restOfActual } from '@/lib/had';
import { hasMinutes, MIN_ERROR, MIN_TITLE, minutesText, minutesTitle, readMinIn } from '@/lib/minutes';
import { cameIn, PartTag } from './PartChips';
import { readScoreIn, readScoreline, scoreInError } from '@/lib/footballScore';
import { useWatchItems, WatchedMark } from './Watched';
import { AgainChip } from './GoingBack';
import { SwingRank, SwingRanksProvider } from './SwingList';
import { SwingContext, SwingLine, SwingSwitch, SwingTotal, type SwingControl } from './Swing';
import { rambleBetUrl, rambleGameUrl } from '@/lib/ramble';
import { ppLegsOf } from '@/lib/ppBets';
import { startedFrom } from '@/lib/ladderFrom';
import { canCancel, startBet } from '@/lib/ladderCancel';
import { CANCEL_TITLE, CancelledChip } from './CancelledLadders';
import { ladderOrigin } from '@/lib/ladderStart';
import { ladderFromKind, ladderLine, winLost } from '@/lib/ladderLog';
import { joinedAdds, sumAdds } from '@/lib/ladderAdds';
import { movedText } from '@/lib/ladderMoney';
import { seedParts } from '@/lib/ladderSeed';
import { winKey } from '@/lib/betSource';
import { useStartLadder } from './LadderReady';
import { GoalBox } from './GoalBox';
import { readGoal } from '@/lib/ladderGoal';
import { LadderEnds } from './LadderEnds';
import { dutchLadderPath, useOpenLadder, useOpenRow } from './useOpenLadder';
import type { GameHead } from '@/lib/dayOrder';
import { ONLY_LIVE, onlyLive } from '@/lib/onlyLive';
import { GameHeadLine } from './GameHeadLine';
import { useGameStart } from './useGameStart';
import { useFindMatch } from './useMySlate';
import { dutchQueue, sharedLegOf, type DutchRowAction } from '@/lib/settle';
import { BoxCheckMark, Extras } from './Extras';
import { LeadChip } from './LeadChip';
import { DateField } from './DateField';
import { OvertimeChip } from './OvertimeChip';
import { overtimeOf } from '@/lib/overtime';

export const QUICK_RESULTS: { r: Result; key: string; cls: string }[] = [
  { r: 'won', key: 'W', cls: 'hover:bg-emerald-600/40 text-emerald-400' },
  { r: 'lost', key: 'L', cls: 'hover:bg-red-600/40 text-red-400' },
  { r: 'void', key: 'V', cls: 'hover:bg-zinc-600/40 text-zinc-300' },
];

/**
 * BT-18: one size and weight on every row (bet, combination, dutch). BT-38: in the units view, `units` (or the value
 * over `unitSize`) shows as "+0,45u"; without either it stays money.
 */
export function ProfitText({ value, pending, money = 'real', unitSize, units, muted, twin }: { value: number; pending?: boolean; money?: MoneyScope; unitSize?: number | null; units?: number | null; muted?: boolean; twin?: Half }) {
  const [view] = useUnitsView();
  if (pending) return <span className="text-zinc-500">-</span>;
  // 2026-11-28: hypothetical money always shows its units, with the money beside them
  const both = money === 'hypothetical';
  const u = view || both ? (units !== undefined ? units : toUnits(value, unitSize)) : null;
  return (
    <span className={`font-semibold ${muted ? 'text-zinc-400' : value > 0 ? 'text-emerald-400' : value < 0 ? 'text-red-400' : 'text-zinc-400'}`}>
      {twin ? <Halves one={{ value, units: u }} two={twin} money={money} signed /> : u != null && both ? <UnitsAndMoney units={u} money={value} type="hypothetical" signed /> : u != null ? formatUnits(u, true) : formatMoney(value, money, true)}
    </span>
  );
}

type Half = { value: number; units: number | null };

/** BT-149: the same amount of a split shot's two halves: "0,5u ×2", with the money under it where a row shows both. */
function Halves({ one, two, money, signed }: { one: Half; two: Half; money: MoneyScope; signed?: boolean }) {
  const inUnits = one.units != null && two.units != null;
  const lines = halfTexts(...([one, two].map((h) => (inUnits ? formatUnits(h.units!, signed) : formatMoney(h.value, money, signed))) as [string, string]));
  const under = inUnits && money === 'hypothetical' ? halfTexts(formatMoney(one.value, money, signed), formatMoney(two.value, money, signed)) : [];
  // an amount never breaks; its "×2" goes under it when the column has no room for both
  const line = (t: string, cls: string) => (
    <span key={t} className={`block whitespace-normal ${cls}`}>
      <span className="whitespace-nowrap">{t.replace(/ ×2$/, '')}</span>
      {t.endsWith(' ×2') && ' ×2'}
    </span>
  );
  return (
    <span title="Each of the 2" data-testid="halves">
      {lines.map((t) => line(t, ''))}
      {under.map((t) => line(t, 'text-[11px] font-normal leading-4 text-zinc-500'))}
    </span>
  );
}

/** 2026-11-28: a hypothetical amount as "1u" with its money beside it, small and muted: "1u  H$ 100,00". */
export function UnitsAndMoney({ units, money, type, signed }: { units: number; money: number; type: MoneyScope; signed?: boolean }) {
  return (
    <span className="whitespace-nowrap" data-testid="units-and-money">
      <span data-testid="units">{formatUnits(units, signed)}</span>
      <span className="ml-1.5 text-[11px] font-normal text-zinc-500" data-testid="money">
        {formatMoney(money, type, signed)}
      </span>
    </span>
  );
}

/** BT-29: the odds tier as a small chip ("Semi"); "Banked Semi" on a banked bet or an open shot. None under 1.10. */
function TierChip({ odds, banked }: { odds: number; banked?: boolean }) {
  const t = tierOf(odds);
  if (!t) return null;
  return (
    <span className={`ml-1.5 inline-block whitespace-nowrap rounded px-1 align-[1px] text-[10px] font-bold uppercase leading-4 tracking-wide ${banked ? 'bg-sky-500/20 text-sky-200' : 'bg-sky-500/10 text-sky-300'}`} title={`Odds tier: ${t}`} data-testid="tier-chip">
      {banked ? `Banked ${t}` : t}
    </span>
  );
}

/** BT-26: rows as tall as they need; the selected row (keyboard settling) is tinted. The scroll margin clears the stuck
 * column heading and day band (BT-151). */
const ROW = 'group scroll-mt-[calc(var(--bar)+96px)] border-b border-zinc-900 hover:bg-zinc-900/50 data-[selected]:bg-emerald-500/[0.07] data-[multi]:bg-sky-500/[0.12] data-[multi]:hover:bg-sky-500/[0.16]';
/** A dutch's or rollover's own row: a header over the bets under it, set apart from the rows above. */
const GROUP_HEAD = 'bg-zinc-900/60 border-t border-t-zinc-700';
/** BT-205: a rung's header line: a lighter band over the bets under it. An image, not a colour, so the selected and hover tints go on top of it. */
const RUNG_HEAD = 'bg-[linear-gradient(rgb(82_82_91/0.32),rgb(82_82_91/0.32))] border-t border-t-zinc-600';
/** The last row of a group closes it. */
const GROUP_END = 'border-b-zinc-700';
export const COLS = 7;
/** BT-351: in half a small screen the Stake column is gone: its amount stands under the +/-. */
function StakeUnder({ children }: { children: ReactNode }) {
  if (!useSlim()) return null;
  return (
    <div className="whitespace-normal text-[11px] leading-4 text-zinc-400" title="Stake" data-testid="stake-under">
      {children}
    </div>
  );
}
/** The muted second line of the Bet cell; it wraps, never cut (BT-150). */
const SUB = 'text-[11px] leading-5 text-zinc-500';
/** Bet text: bold, wraps instead of being cut (BT-26). */
const TEXT = 'font-semibold text-zinc-100 [overflow-wrap:anywhere]';
const HYPO = 'text-violet-300';
/** ✎ and ⋯: on row hover, keyboard focus and the selected row (W / L / V and the dutch settle buttons always show). */
const HOVER_ONLY = 'inline-flex flex-wrap items-center justify-end opacity-0 transition-opacity group-hover:opacity-100 group-data-[selected]:opacity-100 focus-within:opacity-100';
const CELL = 'px-2 py-1.5 align-top';
const NUM = 'whitespace-nowrap px-2 py-1.5 text-right align-top tabular-nums';
/** BT-150: as wide as most rows need; a row with more buttons puts them on a second line. */
const ACTIONS = 'whitespace-nowrap px-2 py-1 text-right align-top';
const BUTTONS = 'inline-flex flex-wrap items-center justify-end gap-0.5';

/**
 * The LIVE / PRE tag (BT-102): a click switches the row's bets (a dutch or shot: all of them) to the other one, as one
 * undo step. PRE is quieter (grey outline) so live bets stand out; both are the same width, so a flip moves nothing.
 */
function SituationTag({ bets, situation }: { bets: Bet[]; situation: Situation }) {
  const { update, undoGroup } = useApp();
  const live = situation === 'live';
  const to: Situation = live ? 'pregame' : 'live';
  // BT-254: on a later part of the game: it cannot be pregame
  const stays = live && bets.some(onlyLive);
  return (
    <button
      type="button"
      aria-disabled={stays || undefined}
      className={`${SITUATION_TAG} py-px ${SITUATION_TONE[situation]} ${stays ? 'cursor-default' : live ? 'hover:bg-red-500/30 hover:text-red-200' : 'hover:border-zinc-400 hover:text-zinc-200'}`}
      title={stays ? ONLY_LIVE : live ? 'Live bet: click to switch to pregame' : 'Pregame bet: click to switch to live'}
      aria-label={stays ? 'Live bet' : `Switch to ${to}`}
      data-testid={live ? 'live-tag' : 'pre-tag'}
      onClick={(e) => {
        e.stopPropagation();
        if (stays) return;
        void undoGroup(live ? 'Switched to pregame' : 'Switched to live', undefined, () => Promise.all(bets.map((b) => update(b.id, { situation: to }, {}).catch(() => undefined))));
      }}
    >
      {SITUATION_TEXT[situation]}
    </button>
  );
}

/** Whether a combination shows its legs; closed until clicked, but the rung being played shows them, each settled on its own. `splits`: the ladder's dutch it is in: with single legs next to it (BT-197), a split of one pick has none to show. */
const showsLegs = (b: Bet, folds: FoldControl, ladder = false, splits: Bet[] = []) => {
  const singles = singlesOf(splits);
  if (singles.length && ownIndexes(b, singles).length < 2) return false;
  const key = foldKey({ kind: 'bet', bet: b });
  return !!key && folds.isOpen(key, ladder && b.result === 'pending');
};

/** ▸ that turns to point down when open; at least a 24px hit area. */
function Chevron({ expanded, noun, onClick }: { expanded: boolean; noun: string; onClick(): void }) {
  return (
    <button className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-400 hover:bg-zinc-800 hover:text-white" aria-label={`${expanded ? 'Hide' : 'Show'} ${noun}`} aria-expanded={expanded} onClick={onClick} data-testid="chevron">
      <span aria-hidden className={`inline-block text-xs transition-transform ${expanded ? 'rotate-90' : ''}`}>
        ▸
      </span>
    </button>
  );
}

/** The vertical line joining a split or leg row to the row it belongs to. */
function Connector({ last }: { last: boolean }) {
  return (
    <>
      <span aria-hidden data-testid="connector" className={`absolute left-[15px] top-0 border-l border-zinc-500 ${last ? 'h-4' : 'h-full'}`} />
      <span aria-hidden className="absolute left-[15px] top-4 w-[17px] border-t border-zinc-500" />
    </>
  );
}

/** BT-205: "Rung 2", first on the rung's header line; `current`: the one being played. `open`: on the Ladders page it shows the bet on the Bets page. */
function RungLabel({ n, current, open, fold }: { n: number; current: boolean; open?(): void; /** Its arrow; it stands here, as the first column has no room for it beside the ladder's line. */ fold?: { expanded: boolean; noun: string; onClick(): void } }) {
  return (
    <>
    {fold && (
      <span className="-my-0.5 -ml-1.5 -mr-1.5 inline-flex shrink-0">
        <Chevron {...fold} />
      </span>
    )}
    <span className={`shrink-0 whitespace-nowrap text-[11px] font-semibold leading-5 ${current ? 'rounded bg-indigo-500/20 px-1 text-indigo-200' : 'text-zinc-300'}`} data-testid="chain-label" data-current={current || undefined}>
      {open ? (
        <button type="button" className={LADDER_LINK} title="Show this bet on the Bets page" onClick={(e) => (e.stopPropagation(), open())} data-testid="rung-link">
          Rung {n}
        </button>
      ) : (
        <>Rung {n}</>
      )}
    </span>
    </>
  );
}

/** BT-205: about half a row between a rung's block and what comes next in the ladder; the ladder's rail goes on through it. */
function RungGap({ tone }: { tone: Tone }) {
  return (
    <tr aria-hidden data-testid="rung-gap">
      <td className={`relative p-0 ${TONE_RAIL[tone]}`}>
        <span className="absolute left-[15px] top-0 h-full border-l border-zinc-500" />
      </td>
      <td colSpan={COLS - 1} className="h-6 p-0" />
    </tr>
  );
}

/** One part of the muted line: the node shown, and its plain text for the line's tooltip. */
type Part = { node: ReactNode; text: string } | null | false | undefined | '';

/** BT-94: a bet's or leg's part of the game as a muted-line part (none on Full game). */
function partOf(x: { part?: GamePart; timeLeft?: string }): Part {
  const t = partTag(x.part, x.timeLeft);
  return t ? { text: t, node: <PartTag text={t} /> } : null;
}

/** BT-207: grey after a pick on part of a game: "· got 1 pts · 11 → 12" (BT-288), and BT-290's "· 9 min post · at Q3 4:12 (est)". */
function HadNote({ leg }: { leg: Leg }) {
  const [had, minutes] = [hadText(leg), minutesText(leg)];
  const wrong = leg.facts?.wrong;
  return had || minutes || wrong ? (
    <span className="text-zinc-500" data-testid="had">
      {had && ' · '}
      {had && (badInfo(leg) ? <span className="text-red-300">{had}</span> : had)}
      {wrong && <span className="text-red-300">{` · ${wrong}`}</span>}
      {minutes && <span title={minutesTitle(leg)} data-testid="minutes">{` · ${minutes}`}</span>}
    </span>
  ) : null;
}

/** BT-224: the legs whose number another bet on the same thing contradicts, with that bet's. */
const OtherActuals = createContext<Map<string, string>>(new Map());

/** What happened on a leg, with the number that was not typed when it can be told (BT-207), or an NBA moneyline's margin (BT-246). A solo's leg comes with its bet's own text, part and result. */
function Actual({ leg, at }: { leg: Leg; at: { bet: string; i: number } }) {
  const differs = useContext(OtherActuals).get(leg.id);
  if (!leg.actual) return null;
  // BT-288: the number is in the words before this one already, with the other one
  const typed = restOfActual(leg);
  const other = gotText(leg) ? '' : otherCount(leg);
  const margin = legMargin({ ...leg, text: leg.selection });
  const check = boxCheck(leg);
  if (!typed && !margin && !differs && !check) return null;
  return (
    <span className="text-zinc-400" data-testid="actual">
      {typed && ` → ${typed}`}
      {other && <span className="text-zinc-500"> ({other})</span>}
      {margin && <span data-testid="margin"> · {marginText(margin)}</span>}
      {margin?.close && (
        <span className="ml-1 rounded border border-sky-400/40 px-1 text-[10px] font-semibold leading-4 text-sky-300" title={`Decided by ${CLOSE_BY} points or fewer`} data-testid="close-mark">
          close
        </span>
      )}
      {differs && (
        <span className="text-amber-300/80" title="The same player or team, stat, game and part of it: one of the two is wrong" data-testid="other-actual">
          {' '}
          (another bet on this has {differs})
        </span>
      )}
      {check && <BoxCheckMark check={check} at={at} />}
    </span>
  );
}

/** What the two boxes hold. */
type CameIn = { had: number | null; minIn: number | null; scoreIn: string | null };

/** BT-207: "Had coming in…" from a row's menu; BT-281: on a "More" bet his minutes too. Enter saves, Esc closes; an empty box takes the number off. */
function HadEditor({ leg, onSave, onClose }: { leg: Leg; onSave(is: CameIn): void; onClose(): void }) {
  const [text, setText] = useState(leg.scoreIn ?? (leg.had == null ? '' : String(leg.had)));
  // BT-337, BT-362: football, and any pick on a team, has the score there
  const score = takesScore(leg);
  const box = cameIn(score, isFootball(leg.sport));
  const scoreIn = score ? readScoreIn(text) : null;
  const had = scoreIn || readScoreline(text) ? null : readHad(parseNumber(text));
  const [minText, setMinText] = useState(leg.minIn == null ? '' : String(leg.minIn));
  const minIn = readMinIn(parseNumber(minText));
  const badMin = !!minText.trim() && minIn == null;
  const bad = (!!text.trim() && had == null && !scoreIn) || badMin;
  return (
    <form
      className="mt-1 flex flex-wrap items-center gap-2 text-xs"
      data-testid="had-editor"
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key !== 'Escape') return;
        e.preventDefault();
        onClose();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (bad) return;
        onClose();
        if (had !== (leg.had ?? null) || minIn !== (leg.minIn ?? null) || scoreIn !== (leg.scoreIn ?? null)) onSave({ had, minIn, scoreIn });
      }}
    >
      <label className="flex items-center gap-2 text-zinc-400">
        {box.name}
        <input autoFocus className="field w-16 py-0.5 text-xs" inputMode={box.inputMode} value={text} maxLength={7} placeholder={box.placeholder} onChange={(e) => setText(e.target.value)} />
      </label>
      {hasMinutes(leg) && (
        <label className="flex items-center gap-2 text-zinc-400" title={MIN_TITLE}>
          Min coming in
          <input className="field w-14 py-0.5 text-xs" inputMode="decimal" value={minText} maxLength={4} placeholder={leg.facts?.min?.in == null ? '24' : `${leg.facts.min.in} est.`} onChange={(e) => setMinText(e.target.value)} />
        </label>
      )}
      <button type="submit" className="btn py-0.5 text-xs">
        Save
      </button>
      <span className={bad ? 'text-amber-300' : 'text-zinc-500'}>{badMin ? MIN_ERROR : bad ? (score ? scoreInError(leg.sport) : 'A number, 0 or more') : [hadText({ ...leg, had, scoreIn }), minutesText({ ...leg, minIn })].filter(Boolean).join(' · ')}</span>
    </form>
  );
}

/** The menu's way in, on a pick that is on part of a game. */
const hadItem = (on: { part?: GamePart }, leg: PickOn | null | undefined, open: () => void): MenuItem[] => (partTag(on.part) ? [{ label: `${cameIn(takesScore(leg ?? {})).name}…`, icon: '+', onClick: open }] : []);

/**
 * BT-26: the Bet cell's second line, "game · sport · market · book" plus tags and the result sub-line.
 */
function SubLine({ parts }: { parts: Part[] }) {
  const all = parts.filter((p): p is { node: ReactNode; text: string } => !!p);
  if (!all.length) return null;
  return (
    <div className={`${SUB} [overflow-wrap:anywhere]`} title={all.map((p) => p.text).filter(Boolean).join(' · ')} data-rung-more data-testid="bet-sub">
      {all.map((p, i) => (
        <Fragment key={i}>
          {i > 0 && <span className="text-zinc-700"> · </span>}
          {p.node}
        </Fragment>
      ))}
    </div>
  );
}

/**
 * The game part. One game: its text, then its marks. Several (one per leg, or two typed in one box as "A @ B / C @ D"):
 * the first two spelled out, each followed by its own marks, so it is plain which game a mark opens; any more sit
 * behind a "+N" chip that lists them with their marks. "+ add game" when there is none (BT-25).
 */
const GAMES_SHOWN = 2;
function gamePart(bets: Bet[], names: Map<string, string>, links: GameMark[] = []): Part {
  const games = legGames(bets.flatMap((b) => b.legs), names);
  const parts = games.flatMap(splitGames);
  const several = parts.length > 1;
  const of = (game: string) => links.filter((l) => l.game === markGameKey(game));
  const placed = new Set(several ? parts.flatMap(of) : []);
  // a link pasted by hand belongs to the whole game text: it stays at the end of the line
  const rest = links.filter((l) => !placed.has(l));
  const hidden = parts.slice(GAMES_SHOWN).map((game) => ({ game, links: of(game) }));
  return {
    text: games.join(', '),
    node: (
      <>
      <GameTarget bets={bets} hasGame={games.length > 0} inline className="text-zinc-300">
        <span data-testid={bets.length > 1 || bets[0]!.type === 'combination' ? 'combo-games' : undefined}>
          {several
            ? parts.slice(0, GAMES_SHOWN).map((p, i) => (
                <Fragment key={i}>
                  {i > 0 && <span className="text-zinc-600"> / </span>}
                  <span data-testid="game-of-several">
                    {p}
                    {of(p).length > 0 && <GameLinkMarks links={of(p)} />}
                  </span>
                </Fragment>
              ))
            : games[0]}
          {hidden.length > 0 && <MoreGames games={hidden} />}
        </span>
      </GameTarget>
      <WatchedMark bets={bets} />
      {rest.length > 0 && <GameLinkMarks links={rest} />}
      </>
    ),
  };
}

/** The "+N" chip after the first two games: a click lists the other games, each with its own marks. */
function MoreGames({ games }: { games: { game: string; links: GameMark[] }[] }) {
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const chip = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!at) return;
    const close = () => setAt(null);
    // a scroll that does not move the chip leaves the list open (the scroll that brought the row into view can end after the click)
    const top = chip.current?.getBoundingClientRect().top;
    const scrolled = () => {
      if (chip.current?.getBoundingClientRect().top !== top) close();
    };
    const away = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node) && !chip.current?.contains(e.target as Node)) close();
    };
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close();
    };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', key, true);
    window.addEventListener('scroll', scrolled, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', key, true);
      window.removeEventListener('scroll', scrolled, true);
      window.removeEventListener('resize', close);
    };
  }, [at]);
  const names = games.map((g) => g.game).join(', ');
  return (
    <>
      <button
        ref={chip}
        type="button"
        className={`ml-1 rounded px-1 text-[10px] font-semibold leading-4 ${at ? 'bg-sky-500/30 text-sky-100' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-white'}`}
        title={`${names}: click to see ${games.length === 1 ? 'it' : 'them'} with ${games.length === 1 ? 'its' : 'their'} links`}
        aria-label={`${games.length} more ${games.length === 1 ? 'game' : 'games'}: ${names}`}
        aria-expanded={!!at}
        data-testid="several-games"
        onClick={(e) => {
          e.stopPropagation();
          if (at) return setAt(null);
          const r = e.currentTarget.getBoundingClientRect();
          setAt({ left: Math.max(8, Math.min(r.left, window.innerWidth - 328)), top: r.bottom + 4 });
        }}
        onDoubleClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        +{games.length}
      </button>
      {at &&
        createPortal(
          <div ref={box} role="dialog" aria-label="More games" className="fixed z-50 max-w-80 space-y-1 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-300 shadow-xl" style={at} data-testid="more-games" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
            {games.map((g, i) => (
              <div key={i} className="whitespace-nowrap" data-testid="more-game">
                {g.game}
                {g.links.length > 0 && <GameLinkMarks links={g.links} />}
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}

function marketsPart(markets: string[]): Part {
  if (markets.length === 0) return null;
  if (markets.length === 1) return { text: markets[0]!, node: markets[0] };
  return {
    text: markets.join(', '),
    node: (
      <span title={markets.join(', ')} className="underline decoration-dotted underline-offset-2" data-testid="several-markets">
        {markets.length} markets
      </span>
    ),
  };
}

/** BT-177: when the game starts or started, after its day; nothing when it is not known. */
const startPart = (s: ReturnType<typeof useGameStart>): Part => s && { text: s.text, node: <span className="whitespace-nowrap tabular-nums" title={s.title} data-testid="game-start">{s.text}</span> };

const resultLinePart = (text: string | null): Part => (text ? { text, node: <span className="text-zinc-400" data-testid="result-sub">{text}</span> } : null);

interface TableProps {
  /** BT-146: with the skipped bets of each day; a day can have only those. */
  days: SkipDay[];
  /** The selected row's key ("bet:<id>", "dutch:<id>"). */
  selected: string | null;
  /** `stay`: the row is under the mouse, so the page must not scroll to it (BT-154: a scroll closes its menu). */
  select(key: string, stay?: boolean): void;
  settle: Settler;
  /** BT-27: the row whose label / actual editor is open, and how to open or close it. */
  annotating: string | null;
  annotate(key: string | null): void;
  /** BT-29: bank, add leg, close. */
  rollover: Rollover;
  /** BT-45: the rows selected together (marquee, Ctrl / Shift+click), tinted apart from the keyboard-selected row. */
  multi?: ReadonlySet<string>;
  /** BT-47: which rows show their description under them. */
  desc?: DescriptionControl;
  /** BT-49: which banked shot shows its "what if" box. */
  whatIf?: WhatIfControl;
  /** BT-50: the days showing their games instead of their bets, and what a click on a game does. */
  games?: GamesControl;
  /** BT-175: the days showing their swing; without it no day has the switch. */
  swing?: SwingControl;
  /** BT-203: the order of each day's bets (`days` comes in it already); without it no band has the menu. */
  order?: OrderControl;
  /** What it says with no rows; '' = nothing (the rows of `top` are all there is). */
  empty?: string;
  /** BT-58: a subtotal row after each week (the All tab). */
  weekly?: boolean;
  /** BT-139: the table is on the Ladders page: a ladder's row says what rides or what it came to, and has "Show in Bets". */
  ladderLog?: boolean;
  /** BT-241: the one ladder the Ladders page is about: its money in large type, a line per rung (its arrow opens it), and the next rung and Take are the page's own, beside it. */
  stage?: boolean;
  /** BT-168: the page's "Hide legs" box folds these rows (on the Ladders page: its "Hide splits", BT-200). */
  hideLegs?: boolean;
  /** BT-269: what the page's search and filters land on: a ladder's earlier rung among them is opened. */
  found?: Found | null;
  /** BT-142: rows above every bet (the planned bets), in the same columns. */
  top?: ReactNode;
  /** BT-284: "Number them": the record's numbers, by row key. */
  numbers?: ReadonlyMap<string, CountNumber[]> | null;
}

/** BT-284: the numbers of the row being drawn (a split shot's two halves in one row have both). */
const RowNumbers = createContext<readonly CountNumber[]>([]);

/** "#12" before the name of a row the record counted, on its main line only. */
function RecordNumber() {
  const mine = useContext(RowNumbers);
  if (!mine.length) return null;
  const said = mine.map((x) => `#${x.n}`).join(' ');
  const { rung } = mine[0]!;
  return (
    <span className="mr-1.5 inline-block shrink-0 whitespace-nowrap text-xs font-semibold leading-5 tabular-nums text-amber-300" title={rung ? `${said} of the record: the won bet this ladder was started on, its first rung. The ladder itself is in no record.` : `${said} of the bets the record counted, oldest first`} data-testid="record-number">
      {said}
      {rung && ' · rung 1'}
    </span>
  );
}

export interface GamesControl {
  days: ReadonlySet<string>;
  toggle(date: string): void;
  pick(g: DayGame): void;
}

/**
 * BT-26: bets as one full-width table under a header per day. Columns: [▸] [Bet: all leftover width] [Stake] [Odds]
 * [+/-] [Result] [actions]; the numbers are fixed narrow columns, so they line up on every row type. The Bet cell is
 * two lines: the bet text (wraps, never cut) and a muted line with game, sport, market, book and tags. A dutch is a
 * summary row with one such block per split under it. A click selects a row (keyboard settling), a double click edits.
 */
export function BetTable(props: TableProps) {
  const { bets, nba, sameNames } = useApp();
  const differ = useMemo(() => otherActuals(bets, nba.teams, sameNames), [bets, nba.teams, sameNames]);
  return (
    <SwingRanksProvider>
      <OtherActuals.Provider value={differ}>
        <Table {...props} />
      </OtherActuals.Provider>
    </SwingRanksProvider>
  );
}

function Table({ days, selected, select, settle, annotating, annotate, rollover, multi = NO_KEYS, desc = NO_DESC, whatIf = NO_WHATIF, games = NO_GAMES, swing, order, empty = 'No bets yet. Type one in the quick-add line above.', weekly = false, ladderLog, stage, hideLegs = false, found, top, numbers }: TableProps) {
  const own = useFolds(ladderLog ? 'ladders' : hideLegs);
  // the rungs of the ladder on stage start folded, whatever the box says, and keep their own clicks
  const folds: FoldControl = stage ? { isOpen: (key, _starts, always) => always || own.isOpen(`stage:${key}`, false, true), toggle: (key) => own.toggle(`stage:${key}`, true) } : own;
  const [unitsView] = useUnitsView();
  const { names, gameLinks, bets: allBets, dutchNotes } = useApp();
  const splitWas = useSplitWas();
  // BT-154: the day (and Open tab section) whose note box is open (from its chip or from the heading's menu)
  const [noteDay, setNoteDay] = useState<string | null>(null);

  if (!days.length && !top) return <p className="py-10 text-center text-sm text-zinc-500">{empty}</p>;
  const th = 'sticky top-(--bar) z-[12] h-[33px] bg-zinc-950 px-2 py-0 text-[11px] font-medium text-zinc-500 shadow-[inset_0_-1px_0_rgb(39_39_42)] first:before:absolute first:before:inset-y-0 first:before:-left-[3px] first:before:w-[3px] first:before:bg-zinc-950';
  const row = { folds, selected, multi, desc, whatIf, select, settle, annotating, annotate, rollover, ladderLog, stage, found };
  const weeks = weekly ? weekTotals(days) : null;
  // 2026-11-28: a hypothetical day net shows its units with the money beside it, whatever the view
  const netText = (n: DayNet) => (n.money === 'hypothetical' && n.units != null ? <UnitsAndMoney units={n.units} money={n.value} type={n.money} signed /> : unitsView && n.units != null ? formatUnits(n.units, true) : formatMoney(n.value, n.money, true));
  const netTone = (n: DayNet) => (n.money === 'hypothetical' ? HYPO : n.value > 0 ? 'text-emerald-400' : n.value < 0 ? 'text-red-400' : 'text-zinc-400');

  return (
    <div className={stage ? 'stage' : undefined} data-testid="bet-table-scroll">
      {/* BT-150: the bet column stops growing (720px holds a combination dutch with its labels), so the numbers follow the text */}
      <table className="bet-table w-full max-w-[1416px] table-fixed text-sm" data-testid="bet-table">
        <colgroup>
          <col className="w-8" />
          <col />
          <col className="w-[124px]" />
          <col className="w-[68px]" />
          <col className="w-[140px]" />
          <col className="w-[92px]" />
          <col className="w-[240px]" />
        </colgroup>
        <thead>
          <tr className="text-left">
            <th className={th} />
            <th className={th}>Bet</th>
            <th className={`${th} text-right`}>Stake</th>
            <th className={`${th} text-right`}>Odds</th>
            <th className={`${th} text-right`}>+/-</th>
            <th className={th}>Result</th>
            <th className={`${th} text-right`}>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {top}
          {!days.length && empty && (
            <tr>
              <td colSpan={COLS} className="py-10 text-center text-sm text-zinc-500">
                {empty}
              </td>
            </tr>
          )}
          {days.map((d, di) => (
            <SwingContext.Provider key={`${d.date}-${d.rows[0] ? rowKey((d.asAdded ?? d.rows)[0]!) : `skipped-${d.section ?? ''}`}`} value={!!swing && (swing.all || swing.days.has(d.date))}>
              {/* BT-151: a gap before each day but the first */}
              {!d.flat && di > 0 && (
                <tr aria-hidden data-testid="day-gap">
                  <td colSpan={COLS} className="h-12 p-0" />
                </tr>
              )}
              {/* BT-95: the Open tab's "Ready to settle" and "Later" lines, each over the first day of its group */}
              {d.section && d.section !== days[di - 1]?.section && (
                <tr data-testid="open-section" data-section={d.section}>
                  <td colSpan={COLS} className={`px-2 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wide ${d.section === 'ready' ? 'text-amber-300' : 'text-zinc-400'}`}>
                    {SECTION_LABEL[d.section]}
                  </td>
                </tr>
              )}
              {/* BT-108: the Today tab has no day heading */}
              {!d.flat && (
              <tr className="scroll-mt-[calc(var(--bar)+33px)] border-b border-zinc-800" data-testid="day-header" data-date={d.date}>
                {/* BT-151: the band sticks under the column heading until the next day's slides over it. So all bands are opaque and
                    one height, above the rows' own layers (z-10) and under the heading; the day's note has a line of its own under it (BT-287). The strip before it covers the rows' coloured edge, which is drawn outside the cell. */}
                <td colSpan={COLS} className="sticky top-[calc(var(--bar)+33px)] z-[11] bg-zinc-900 px-2 py-0 shadow-[inset_0_-2px_0_rgb(82_82_91)] before:absolute before:inset-y-0 before:-left-[3px] before:w-[3px] before:bg-zinc-900" data-testid="day-band">
                  <div className="flex h-14 items-center justify-between gap-4 whitespace-nowrap text-xs">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="mr-1 text-xl font-semibold text-zinc-100" data-testid="day-label">
                        {formatDayHeader(d.date)}
                      </span>
                      <BigDayChip date={d.date} />
                      <span className="contents slim:hidden">
                      <DayLinks date={d.date} />
                      {d.rows.length > 0 && (
                        <>
                          <GamesToggle on={games.days.has(d.date)} date={d.date} onClick={() => games.toggle(d.date)} />
                          {/* BT-75: the day as a picture of cards */}
                          <CopyCardsButton rows={d.asAdded ?? d.rows} date={formatDate(d.date).slice(0, 5)} />
                        </>
                      )}
                      </span>
                      {/* BT-93: the day's note, the same one the Calendar shows */}
                      <DayNoteChip date={d.date} onOpen={() => setNoteDay(`${d.section ?? ''}${d.date}`)} />
                      <DayMenu date={d.date} rows={d.asAdded ?? d.rows} games={games} swing={swing} openNote={() => setNoteDay(`${d.section ?? ''}${d.date}`)} />
                    </span>
                    <span className="flex flex-col items-end tabular-nums text-zinc-400" data-testid="day-totals">
                      {d.nets.length > 0 && (
                        <span className="text-xl font-bold leading-7" data-testid="day-nets">
                          {d.nets.map((n, i) => (
                            <Fragment key={n.money}>
                              {i > 0 && <span className="font-normal text-zinc-500"> · </span>}
                              <span className={netTone(n)} data-testid={`day-net-${n.money}`}>
                                {netText(n)}
                              </span>
                            </Fragment>
                          ))}
                        </span>
                      )}
                      {/* BT-58: the day's record */}
                      <span className="leading-4">
                        <span data-testid="day-count">
                          {/* BT-251: a day with nothing but ladders has no bet to count */}
                          {(d.count > 0 || !d.rows.length) && betsText(d.count)}
                          {recordText(d.record) && (
                            <>
                              {d.count > 0 && ' · '}
                              <span className="text-zinc-300" data-testid="day-record">
                                {recordText(d.record)}
                              </span>
                            </>
                          )}
                          <LadderEnds ends={d.ends} lead={d.count > 0 || recordText(d.record) ? ' · ' : ''} />
                        </span>
                        {/* BT-97 */}
                        <SwingTotal bets={d.rows.flatMap(rowBets)} testId="day-swing" className="ml-2" />
                        {order && <DayOrderButton control={order} />}
                        {swing && <SwingSwitch date={d.date} control={swing} />}
                      </span>
                    </span>
                  </div>
                </td>
              </tr>
              )}
              {!d.flat && <DayNoteLine date={d.date} cols={COLS} open={noteDay === `${d.section ?? ''}${d.date}`} onOpen={(o) => setNoteDay(o ? `${d.section ?? ''}${d.date}` : null)} />}
              {games.days.has(d.date) ? (
                <DayGameRows date={d.date} games={dayGames(d.asAdded ?? d.rows, names, gameLinks)} onPick={games.pick} />
              ) : mergeHalves(d.rows, allBets, dutchNotes).map(({ row: r, twin }, i, drawn) => {
                const rows = drawn.map((x) => x.row);
                const block = blockAt(rows, i);
                const other = twin && rowBets(twin);
                // what the split shot was goes on its rollover's row, else (closed since) on the first row of the half
                const was = twin && splitOf(r) && (r.kind === 'rollover' || !drawn.some((x) => x.twin && x.row.kind === 'rollover' && splitOf(x.row) === splitOf(r))) ? splitWas(splitOf(r)!) : '';
                return (
                <Fragment key={rowKey(r)}>
                  {/* a gap between top-level bets (a solo, a dutch, a rollover), never inside a group */}
                  {i > 0 && !block && !(splitOf(r) && splitOf(r) === splitOf(rows[i - 1]!)) && (
                    <tr aria-hidden className="border-b border-zinc-900" data-testid="row-gap">
                      <td colSpan={COLS} className="h-2.5 p-0" />
                    </tr>
                  )}
                  {d.heads?.has(r) && <GameHeading head={d.heads.get(r)!} />}
                  {/* a banked shot split in parts: what it was, once, over the parts that are on this day */}
                  {splitOf(r) && !twin && !(i > 0 && splitOf(r) === splitOf(rows[i - 1]!)) && <SplitLine group={splitOf(r)!} cols={COLS} />}
                  <RowNumbers.Provider value={numbers ? [r, ...(twin ? [twin] : [])].flatMap((x) => numbers.get(rowKey(x)) ?? []) : []}>
                  {r.kind === 'bet' ? (
                    <BetRow b={r.bet} twin={other?.[0]} was={was} day={d.date} {...row} />
                  ) : r.kind === 'dutch' ? (
                    <DutchGroup dutchId={r.dutchId} bets={r.bets} twin={other} was={was} day={d.date} {...row} />
                  ) : (
                    <RolloverGroup rolloverId={r.rolloverId} bets={r.bets} twin={other} was={was} day={d.date} {...row} />
                  )}
                  </RowNumbers.Provider>
                  {/* BT-47: the description, opened under its row (under a dutch's or chain's last line) */}
                  {r.kind === 'dutch' ? (
                    <DutchNotesRow dutchId={r.dutchId} bets={r.bets} control={desc} />
                  ) : r.kind === 'rollover' ? (
                    <RolloverNotesRow rolloverId={r.rolloverId} bets={r.bets} control={desc} />
                  ) : (
                    desc.isOpen(rowKey(r), rowBets(r)) && <DescriptionRow rowKey={rowKey(r)} bets={rowBets(r)} cols={COLS} control={desc} />
                  )}
                  {/* a dutch and the shots its splits started are one bet: what they made together, under the block */}
                  {block?.last && <BlockTotal dutch={block.lead.bets} shots={block.shots.map((s) => s.bets)} twin={other && [...rowBets(drawn.find((x) => x.row === block.lead)!.twin!), ...other]} />}
                </Fragment>
                );
              })}
              {d.skipped?.map((s) => <SkippedRow key={s.id} s={s} day={d.date} />)}
              {!!(weeks?.get(di)?.count || weeks?.get(di)?.record.pending || weeks?.get(di)?.ends.length) && (() => {
                const w = weeks.get(di)!;
                return (
                  <tr className="border-b border-zinc-800 bg-zinc-950" data-testid="week-subtotal" data-week={w.from}>
                    <td colSpan={COLS} className="px-2 py-1.5">
                      <div className="flex items-center justify-between text-xs text-zinc-400">
                        <span className="font-medium text-zinc-300">
                          Week {formatDayMonth(w.from)} – {formatDayMonth(w.to)}
                        </span>
                        <span className="flex items-baseline gap-1.5 tabular-nums" data-testid="week-totals">
                          {betsText(w.count)}
                          {recordText(w.record) && <>{' · '}<span className="text-zinc-300">{recordText(w.record)}</span></>}
                          <LadderEnds ends={w.ends} lead=" · " />
                          {w.nets.map((n) => (
                            <Fragment key={n.money}>
                              {' · '}
                              <span className={`text-sm font-bold ${netTone(n)}`} data-testid={`week-net-${n.money}`}>
                                {netText(n)}
                              </span>
                            </Fragment>
                          ))}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })()}
            </SwingContext.Provider>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** BT-253: over a game's bets, with the day's order on "By game": lower than the day band, one height, never sticks. No row of the table: no key, so the arrows and a selection pass it. */
function GameHeading({ head }: { head: GameHead }) {
  return (
    <tr className="border-b border-zinc-800" data-testid="game-heading">
      <td colSpan={COLS} className="px-2 py-0">
        <GameHeadLine head={head} />
      </td>
    </tr>
  );
}

/** BT-48: this day in calendarkit (NBA Slate) and footykit, and BT-46: on the gauntlet whiteboard, each in a new tab.
 * Shown on every day. */
function DayLinks({ date }: { date: string }) {
  const nightly = nightlyUrl(date);
  const dm = formatDate(date).slice(0, 5);
  const cls = 'rounded px-1 text-[10px] font-semibold leading-4 text-zinc-500 hover:bg-zinc-800 hover:text-white';
  return (
    <span className="inline-flex items-center gap-0.5" data-testid="day-links">
      <a className={cls} href={nbaSlateUrl(date)} target="_blank" rel="noopener noreferrer" title={`NBA Slate, ${dm}`} data-testid="day-link-nba" onClick={(e) => e.stopPropagation()}>
        NBA
      </a>
      {nightly && (
        <a className={cls} href={nightly} target="_blank" rel="noopener noreferrer" title="NBA Nightly: tonight's games" data-testid="day-link-nightly" onClick={(e) => e.stopPropagation()}>
          Nightly
        </a>
      )}
      <a className={cls} href={footballDayUrl(date)} target="_blank" rel="noopener noreferrer" title={`Football, ${dm}`} data-testid="day-link-football" onClick={(e) => e.stopPropagation()}>
        Football
      </a>
      {/* BT-46: the gauntlet whiteboard page named after this day */}
      <a className={cls} href={whiteboardDayUrl(date)} target="_blank" rel="noopener noreferrer" title={`Whiteboard, ${dm}`} data-testid="day-link-board" onClick={(e) => e.stopPropagation()}>
        Board
      </a>
    </span>
  );
}

/** BT-154: a right-click on a day's heading: what the heading's own links and buttons do. */
function DayMenu({ date, rows, games, swing, openNote }: { date: string; rows: DayGroup['rows']; games: GamesControl; swing?: SwingControl; openNote(): void }) {
  const { copy } = useCopyCards();
  const { dayNotes } = useApp();
  // BT-351: half a small screen has no room for the heading's own links: they are behind "⋯"
  const slim = useSlim();
  const nightly = nightlyUrl(date);
  const link = (label: string, url: string): MenuItem => ({ label, icon: '↗', onClick: () => window.open(url, '_blank', 'noopener,noreferrer') });
  return (
    <RowMenu
      bare={!slim}
      label="Day actions"
      items={[
        link('Board', whiteboardDayUrl(date)),
        ...(rows.length
          ? [
              { label: games.days.has(date) ? 'Show the bets' : 'Games', icon: '≡', onClick: () => games.toggle(date) },
              { label: 'Copy cards', icon: '⧉', onClick: () => void copy(rows) },
            ]
          : []),
        { label: dayNotes[date] ? 'Edit note' : '+ note', icon: '✎', onClick: openNote },
        ...(swing && !swing.all ? [{ label: swing.days.has(date) ? 'Hide swing' : 'Show swing', icon: '±', onClick: () => swing.toggle(date) }] : []),
        link('NBA', nbaSlateUrl(date)),
        ...(nightly ? [link('Nightly', nightly)] : []),
        link('Football', footballDayUrl(date)),
      ]}
    />
  );
}

/** BT-50: switches a day between its bets and its games. */
function GamesToggle({ on, date, onClick }: { on: boolean; date: string; onClick(): void }) {
  return (
    <button
      type="button"
      className={`rounded px-1 text-[10px] font-semibold leading-4 ${on ? 'bg-sky-500/25 text-sky-100' : 'text-zinc-500 hover:bg-zinc-800 hover:text-white'}`}
      title={on ? `Show the bets of ${formatDate(date).slice(0, 5)}` : `Show the games bet on, ${formatDate(date).slice(0, 5)}`}
      aria-pressed={on}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      data-testid="day-games-toggle"
    >
      Games
    </button>
  );
}

/** BT-50: a day's games, one row each: game, sport, links, bets on it, total stake, net and pending / settled. */
function DayGameRows({ date, games, onPick }: { date: string; games: DayGame[]; onPick(g: DayGame): void }) {
  if (!games.length)
    return (
      <tr className="border-b border-zinc-900" data-testid="no-games">
        <td />
        <td colSpan={COLS - 1} className="px-2 py-1.5 text-xs text-zinc-500">
          No games on these bets.
        </td>
      </tr>
    );
  return (
    <>
      {games.map((g) => {
        const tone: Tone = g.pending ? 'pending' : g.profit > 0 ? 'win' : g.profit < 0 ? 'loss' : 'neutral';
        const sub = g.sports.join(', ');
        return (
          <tr key={g.key} className={`${ROW} cursor-pointer`} data-testid="game-row" data-game={g.key} data-tone={tone} onClick={() => onPick(g)} title={`${g.game}: show only the bets on it`}>
            <td className={TONE_EDGE[tone]} />
            <td className={CELL}>
              <div className={TEXT} data-testid="game-name">
                {g.game}
                {g.links.length > 0 && <GameLinkMarks links={g.links.map(pasted)} />}
              </div>
              <div className={`${SUB} [overflow-wrap:anywhere]`} title={sub} data-testid="game-sub">
                {sub}
              </div>
            </td>
            <td className={NUM} data-testid="game-stake" data-col="stake">
              <span className={MONEY_TEXT[g.money] || 'text-zinc-200'}>{formatMoney(g.stake, g.money)}</span>
            </td>
            <td className={NUM} />
            <td className={NUM} data-testid="profit" data-col="profit">
              <ProfitText value={g.profit} pending={g.pending === g.count} money={profitMoney(g.money)} />
              <StakeUnder>{formatMoney(g.stake, g.money)}</StakeUnder>
            </td>
            <td className={CELL} data-col="result">
              <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${TONE_BADGE[tone]}`} data-testid="game-status" title={g.pending ? `${g.pending} of ${betsText(g.count)} pending` : 'All settled'}>
                {g.pending ? 'Pending' : 'Settled'}
              </span>
            </td>
            <td className={`${ACTIONS} text-xs text-zinc-500`}>
              <span className={`${HOVER_ONLY} mr-1 align-middle`} data-testid="row-actions">
                <RambleLink href={rambleGameUrl(date, g.key)} />
              </span>
              <span data-testid="game-count">{betsText(g.count)}</span>
            </td>
          </tr>
        );
      })}
    </>
  );
}

const splitOf = (r: Parameters<typeof rowBets>[0]) => rowBets(r).find((b) => b.splitFrom)?.splitFrom?.id;
const NO_GAMES: GamesControl = { days: new Set(), toggle: () => {}, pick: () => {} };
const NO_KEYS: ReadonlySet<string> = new Set();
const NO_DESC: DescriptionControl = { isOpen: () => false, toggle: () => {}, close: () => {}, switchOn: false };
const NO_WHATIF: WhatIfControl = { openId: null, toggle: () => {}, close: () => {} };

const OUTCOME_LABEL: Record<GroupOutcome, string> = { pending: 'Pending', won: 'Won', lost: 'Lost', even: 'Even' };

/** The dutch's bets' shared value for a field, "Mixed" when they differ, "" when none is set. */
const isSituation = (s: string): s is Situation => (SITUATIONS as readonly string[]).includes(s);

function shared(bets: Bet[], pick: (b: Bet) => string) {
  const vals = [...new Set(bets.map(pick).filter(Boolean))];
  return vals.length === 1 ? vals[0]! : vals.length > 1 ? 'Mixed' : '';
}

/** BT-149: the row's own in the other half of a split shot, drawn here too, and what the shot was (on one row of the block). */
type HalfProps = { twin?: Bet[]; was?: string };

/** The blue line of two halves drawn as one. */
function SplitWas({ text }: { text: string }) {
  return (
    <div className="text-[12px] leading-5 text-sky-300 [overflow-wrap:anywhere]" title="The bet as it was placed, before its banked amount was split" data-testid="halves-line">
      {text}
    </div>
  );
}

const halfGoes = (twin: unknown) => (twin ? ' Only the first of its 2 halves goes.' : '');

/** BT-212: "Tie to its twin (×2)", on a no brainer typed by hand twice. */
function useTwinItem(): (bets: Bet[], key: string) => MenuItem[] {
  const { bets: all, dutchNotes, update, undoGroup, notify } = useApp();
  return (bets, key) => {
    const ties = findTwin(bets[0]!, all, dutchNotes);
    if (!ties) return [];
    const label = 'Tied to its twin (×2)';
    return [
      {
        label: 'Tie to its twin (×2)',
        icon: '×',
        onClick: () => {
          void undoGroup(label, key, () => Promise.all(ties.map((t) => update(t.id, { pair: t.pair }, {}).catch(() => undefined))));
          notify(label);
        },
      },
    ];
  };
}

/** `day`: the date of the day header the row is under (a game date): a bet shows its game date only when it is another day. */
type RowProps = { day?: string; folds: FoldControl; selected: string | null; multi: ReadonlySet<string>; desc: DescriptionControl; whatIf?: WhatIfControl; select(key: string, stay?: boolean): void; settle: Settler; annotating: string | null; annotate(key: string | null): void; rollover: Rollover; ladderLog?: boolean; stage?: boolean; found?: Found | null };

/**
 * BT-27: "+ label" (the label and the actual result), faint, on row hover (T on the selected row does the same).
 */
function AnnotateButton({ onClick }: { onClick(): void }) {
  return (
    <button
      className="rounded px-1 py-0.5 text-[11px] text-zinc-500 hover:bg-zinc-800 hover:text-white"
      title="Label and actual result"
      aria-label="Label and actual result"
      data-testid="annotate"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      + label
    </button>
  );
}

/**
 * Under a dutch and the rollover shots its splits started: what the block made as the ONE bet it counts as. The
 * dutch's own row says what the dutch did (a win that was then rolled on still reads "Won" there).
 */
function BlockTotal({ dutch, shots, twin }: { dutch: Bet[]; shots: Bet[][]; twin?: Bet[] }) {
  const s = dutchWithShots(dutch, shots);
  const money = dutch[0]!.money;
  const [unitsView] = useUnitsView();
  const wantUnits = unitsView || money === 'hypothetical';
  const u = wantUnits ? asUnitBets([...dutch, ...shots.flat()]) : null;
  const inU = (bets: Bet[]) => bets.map((b) => u!.bets.find((x) => x.id === b.id)!);
  // BT-149: the other half's, made of its own bets
  const theirs = (bets: Bet[]) => {
    const mine = (own: Bet[]) => own.flatMap((b) => inHalf(b, bets) ?? []);
    return dutchWithShots(mine(dutch), shots.map(mine)).profit;
  };
  const twinUnits = twin && u ? asUnitBets(twin) : null;
  const tone = groupTone(s.outcome);
  return (
    <tr className={`border-b ${GROUP_END} bg-zinc-900/60`} data-testid="block-total" data-outcome={s.outcome} data-tone={tone}>
      <td className={TONE_RAIL[tone]} />
      <td className={`${CELL} text-xs text-zinc-400`} colSpan={3} title="A dutch and the rollover its split started count as one bet">
        Dutch + rollover: one bet
      </td>
      <td className={NUM} data-testid="profit" data-col="profit">
        <ProfitText value={s.profit} pending={s.outcome === 'pending'} money={profitMoney(money)} units={u && dutchWithShots(inU(dutch), shots.map(inU)).profit / u.per} twin={twin && { value: theirs(twin), units: twinUnits && theirs(twinUnits.bets) / twinUnits.per }} />
      </td>
      <td className={CELL} data-col="result">
        <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${TONE_BADGE[tone]}`} data-testid="result">
          {OUTCOME_LABEL[s.outcome]}
        </span>
      </td>
      <td />
    </tr>
  );
}

/** BT-73: a dutch's notes box: the dutch's own Pre / Live / Post first (headed by its name), then each split's. */
function DutchNotesRow({ dutchId, bets, control }: { dutchId: string; bets: Bet[]; control: DescriptionControl }) {
  const { dutchNotes, names } = useApp();
  const key = `dutch:${dutchId}`;
  if (!control.isOpen(key, [dutchTexts(dutchNotes[dutchId]), ...bets])) return null;
  const game = shared(bets, (b) => b.legs[0]?.game ?? '');
  return <DescriptionRow rowKey={key} bets={bets} cols={COLS} control={control} dutch={{ id: dutchId, name: `${dutchName(dutchNotes[dutchId], bets, names)} ×${bets.length}${game ? ` · ${tidyText(game, names)}` : ''}` }} />;
}

/** A rollover's (or ladder's) notes box: its own Pre / Live / Post first, headed by its name, then each bet's. */
function RolloverNotesRow({ rolloverId, bets, control }: { rolloverId: string; bets: Bet[]; control: DescriptionControl }) {
  const { dutchNotes } = useApp();
  const key = `rollover:${rolloverId}`;
  if (!control.isOpen(key, [dutchTexts(dutchNotes[rolloverId]), ...bets])) return null;
  const name = `${isLadder(bets) ? 'Ladder' : 'Rollover'} ×${chainLegs(bets).length}`;
  return <DescriptionRow rowKey={key} bets={bets} cols={COLS} control={control} dutch={{ id: rolloverId, kind: 'rollover', name }} />;
}

/** A dutch still playing: what it makes if each pending split wins alone, and if they all win (src/lib/dutchIfs.ts). */
function DutchIfs({ bets, unitBets, money }: { bets: Bet[]; unitBets: UnitBets | null; money: Bet['money'] }) {
  const { names } = useApp();
  const ifs = dutchIfs(bets);
  if (!ifs.length) return null;
  const units = unitBets ? dutchIfs(unitBets.bets) : null;
  const name = (id: string) => {
    const b = bets.find((x) => x.id === id);
    return b ? tidyText(betLabel(b), names) : '';
  };
  return (
    <div className="text-[12px] leading-5 text-zinc-400 [overflow-wrap:anywhere]" data-testid="dutch-ifs">
      {ifs.map((x, i) => (
        <span key={x.all ? 'all' : x.wins[0]} className="whitespace-nowrap" data-testid="dutch-if" data-all={x.all || undefined}>
          {i > 0 && <span className="text-zinc-600"> · </span>}
          {x.all ? allWinText(x) : <>If <span className="text-zinc-300">{name(x.wins[0]!)}</span> wins</>}{' '}
          <ProfitText value={x.profit} money={profitMoney(money)} units={units?.[i] ? units[i].profit / unitBets!.per : null} />
        </span>
      ))}
    </div>
  );
}

/** BT-286: under a dutch's odds, in small: what it is at if every split still playing wins. */
export function AllWinOdds({ bets }: { bets: Bet[] }) {
  const all = allWinOdds(bets);
  if (!all) return null;
  return (
    <span className="-ml-2 block text-[10px] font-normal leading-4 text-zinc-400" data-testid="dutch-odds-all">
      {all.label} <Odds text={formatOdds(all.odds, 2)} hint="If they all win: all it pays over the whole stake" under />
    </span>
  );
}

function DutchGroup({ bets, dutchId, twin, was, day, folds, selected, multi, desc, select, settle, annotating, annotate, rollover }: { bets: Bet[]; dutchId: string } & HalfProps & RowProps) {
  const { removeDutch, openDutch, ungroupDutch, names: nameCasing, gameLinks, dutchNotes, nba, saveDutchNote, ladderWins, dutchLadders, startedLadders } = useApp();
  const findMatch = useFindMatch(bets);
  // BT-138: the ladder its extra win started, or the win to start one with
  const extraLadder = dutchLadders.get(dutchId);
  const oneWin = winKey({ kind: 'bet-win', of: 'dutch', id: dutchId });
  const ladderId = extraLadder ?? startedLadders.get(oneWin);
  const win = ladderId ? undefined : (ladderWins.get(winKey({ kind: 'dutch-win', dutch: dutchId })) ?? ladderWins.get(oneWin));
  const moved = extraLadder ? movedText(bets) : null;
  const twinMoved = extraLadder && twin ? movedText(twin) : null;
  const startLadder = useStartLadder();
  const openLadder = useOpenLadder();
  const start = useGameStart(bets);
  const s = dutchSummary(bets);
  const twice = useTwice();
  const twinItem = useTwinItem();
  const watchItems = useWatchItems();
  const pickItems = usePickItems();
  // BT-38: the units view, when every split has a unit size
  const [unitsView] = useUnitsView();
  const ub = unitsView || bets[0]!.money === 'hypothetical' ? asUnitBets(bets) : null;
  const us = ub && perUnit(dutchSummary(ub.bets), ub.per, ['stake', 'profit']);
  // BT-149
  const ts = twin && dutchSummary(twin);
  const twinUnits = twin && us ? asUnitBets(twin) : null;
  const tus = twinUnits && perUnit(dutchSummary(twinUnits.bets), twinUnits.per, ['stake', 'profit']);
  const tone = groupTone(s.outcome);
  const money = bets[0]!.money;
  const names = bets.map((b) => tidyText(betLabel(b), nameCasing)).join(' / ');
  const books = [...new Set(bets.map((b) => b.book).filter(Boolean))];
  const game = bets.map((b) => b.gameDate).sort()[0]!;
  const legs = bets.flatMap((b) => b.legs);
  const sport = shared(bets, (b) => b.legs[0]?.sport ?? '');
  const situation = shared(bets, (b) => b.situation);
  const key = `dutch:${dutchId}`;
  const unfolded = folds.isOpen(key, true);
  // a split picked by a link while they are folded: its dutch shows it
  const isSel = selected === key || (!unfolded && bets.some((b) => selected === `bet:${b.id}`));
  const pending = bets.filter((b) => b.result === 'pending');
  // BT-105: the five settle buttons (with "Shared ✕") leave no room for ✎ beside the ramble link
  const queued = pending.length ? dutchQueue(dutchId, bets)[0] : undefined;
  const crowded = settle.undoShown !== dutchId && !!queued && 'name' in sharedLegOf(queued);
  const editHere = () => openDutch(editDutchDraft(bets), undefined, { dutchId, bets });
  const book = shared(bets, (b) => b.book);
  // BT-84: its name, written from its splits until one is typed (an emptied name goes back to the automatic one)
  const title = dutchName(dutchNotes[dutchId], bets, nameCasing);
  const [renaming, setRenaming] = useState(false);
  const rename = (typed: string) => {
    const name = typedDutchName(typed, bets, nameCasing);
    if (name !== (dutchNotes[dutchId]?.name ?? null)) void saveDutchNote(dutchId, { name });
  };
  // BT-85: Single player / Multi player, from its splits until changed by hand (a click turns it to the other)
  const kind = dutchType(dutchNotes[dutchId], bets);
  const ish = isDutchIsh(bets);
  const flipKind = () => void saveDutchNote(dutchId, { type: kind === 'single' ? 'multi' : 'single' });
  // BT-73: the dutch's own label (a dutch labelled before it: the one every split shares)
  const label = dutchLabel(dutchNotes[dutchId], bets);
  // two or more splits hit: "Double win"
  const multiWin = multiWinLabel(bets);
  // BT-44: the whole dutch is a no brainer
  const nb = isNoBrainer(bets);
  const toggleNB = useToggleNoBrainer();
  const level = dutchLevel(s.combinedOdds);
  const annotateHere = () => {
    select(key);
    annotate(key);
  };
  return (
    <>
      <tr className={`${ROW} ${GROUP_HEAD}`} data-no-brainer={nb || undefined} data-testid="dutch-row" data-dutch-id={dutchId} data-key={key} data-selected={isSel || undefined} data-multi={multi.has(key) || undefined} data-tone={tone} data-money={money} onClick={() => select(key)}>
        <td className={`px-1 align-top ${TONE_RAIL[tone]}`}>
          <span className="inline-flex pt-1">
            <Chevron expanded={unfolded} noun="splits" onClick={() => folds.toggle(key)} />
          </span>
        </td>
        <td className={CELL}>
          <div className={`${TEXT} flex flex-wrap items-center gap-x-1.5`} data-testid="bet-text" title={names}>
            <span className="min-w-0">
              <RecordNumber />
              {/* BT-88: "Dutch · Single player" first (a click on the type turns it to the other), then the name, in one flow so a long name wraps after the tag */}
              <span className="mr-1.5 inline-block whitespace-nowrap rounded border border-sky-400/40 bg-sky-400/10 px-1 align-[1px] text-[10px] font-bold uppercase leading-4 tracking-wide text-sky-300" data-testid="dutch-tag" data-ish={ish || undefined} title={`${dutchTag(kind, ish)} · ${DUTCH_LEVEL_LABEL[level]}${ish ? ' · its splits do not pay the same' : ''}`}>
                {dutchWord(ish)} ·{' '}
                <button
                  type="button"
                  className="rounded uppercase hover:bg-sky-400/25 hover:text-sky-100"
                  title={`${DUTCH_TYPE_LABEL[kind]} dutch${dutchNotes[dutchId]?.type ? ' (set by hand)' : ''}: click for ${DUTCH_TYPE_LABEL[kind === 'single' ? 'multi' : 'single']}`}
                  data-testid="dutch-type-chip"
                  data-type={kind}
                  onClick={(e) => {
                    e.stopPropagation();
                    flipKind();
                  }}
                >
                  {DUTCH_TYPE_LABEL[kind]}
                </button>
                {/* BT-112: its level, from the combined odds */}
                <span data-testid="dutch-level" data-level={level}>
                  {' '}
                  · {DUTCH_LEVEL_LABEL[level]}
                </span>
              </span>
              {renaming ? (
                <DutchNameInput value={title} onDone={(v) => (setRenaming(false), v != null && rename(v))} />
              ) : (
                <span data-testid="dutch-name" title="Double click to rename (empty = the name from its splits)" onDoubleClick={() => setRenaming(true)}>
                  {title}
                </span>
              )}
              <span className="ml-1 whitespace-nowrap text-xs font-normal text-zinc-500" data-testid="type">
                ×{bets.length}
              </span>
            </span>
            {multiWin && (
              <span className="ml-1.5 inline-block whitespace-nowrap rounded bg-emerald-400/20 px-1 align-[1px] text-[10px] font-bold uppercase leading-4 tracking-wide text-emerald-200" title={`${dutchHits(bets).hits} splits of this dutch won`} data-testid="multi-win-chip">
                {multiWin}
              </span>
            )}
            <SpotChip spot={spotOfBets(bets)} />
            {nb && <NoBrainerMarks bets={bets} />}
            <AgainChip bets={bets} />
            <SwingRank bets={bets} />
            {/* BT-120 */}
            <OccasionChips tags={groupTags(bets)} />
            {/* BT-116: a ticked dutch, not settled or banked yet */}
            {pending.length > 0 && bets.some((b) => b.bankOnWin) && !bets.some((b) => b.rolloverId) && <BankOnWinMark bets={bets} />}
            <MissionMark bets={bets} />
            {label && <LabelChip label={label} bets={bets} link={groupLink(dutchNotes[dutchId])} why={whyText(label, dutchNotes[dutchId]?.labelReasons)} injury={dutchNotes[dutchId]?.labelInjury} />}
            {twin ? <HalvesChip /> : <PartChip bets={bets} />}
            {twice.twins(bets) && <TwiceChip />}
            <CancelledChip bets={bets} />
            <DescriptionMark rowKey={key} bets={bets} control={desc} own={dutchTexts(dutchNotes[dutchId])} />
            {isSituation(situation) && <SituationTag bets={bets} situation={situation} />}
          </div>
          <SubLine
            parts={[
              gamePart(bets, nameCasing, gameMarks(linksForBets(gameLinks, bets), bets, nba.schedule, nba.teams, findMatch)),
              sport && { text: sport, node: sport },
              marketsPart(legMarkets(legs)),
              books.length > 0 && { text: books.join(', '), node: books.join(', ') },
              { text: formatGameDay(start?.day ?? game), node: <span className="whitespace-nowrap" data-testid="game-date">{formatGameDay(start?.day ?? game)}</span> },
              startPart(start),
              resultLinePart(dutchResultLine(bets)),
            ]}
          />
          {was && <SplitWas text={`Split shot ${was}`} />}
          <DutchIfs bets={bets} unitBets={ub} money={money} />
          {ladderId && (
            <div className="text-[12px] leading-5 text-zinc-400 [overflow-wrap:anywhere]" data-testid="dutch-ladder">
              {moved ? (
                <>
                  {moved.text}: <span className={MONEY_TEXT[moved.money] || 'text-zinc-200'}>{(twinMoved ? halfTexts(formatMoney(moved.amount, moved.money), formatMoney(twinMoved.amount, twinMoved.money)) : [formatMoney(moved.amount, moved.money)]).join(' ')}</span>
                </>
              ) : (
                `Its ${extraLadder ? 'extra win' : 'win'} started a ladder`
              )}
              {' · '}
              <button
                type="button"
                className="text-indigo-200 hover:underline"
                onClick={(e) => {
                  e.stopPropagation();
                  openLadder(ladderId);
                }}
              >
                View ladder
              </button>
            </div>
          )}
          {annotating === key && <Annotator kind="dutch" dutchId={dutchId} bets={bets} onClose={() => annotate(null)} />}
        </td>
        <td className={NUM} data-testid="dutch-stake" data-col="stake">
          <span className={MONEY_TEXT[money] || 'text-zinc-200'}>{ts ? <Halves one={{ value: s.stake, units: us && us.stake }} two={{ value: ts.stake, units: tus && tus.stake }} money={money} /> : us && money === 'hypothetical' ? <UnitsAndMoney units={us.stake} money={s.stake} type={money} /> : us ? formatUnits(us.stake) : formatMoney(s.stake, money)}</span>
        </td>
        <td className={`${NUM} text-zinc-200`} data-col="odds" title="Combined odds: 1 / Σ(1/odds)">
          <Odds text={formatOdds(s.combinedOdds, 2)} hint="Combined odds: 1 / Σ(1/odds)" testId="dutch-odds" />
          <AllWinOdds bets={bets} />
        </td>
        <td className={NUM} data-testid="profit" data-col="profit">
          <ProfitText value={s.profit} pending={s.outcome === 'pending'} money={profitMoney(money)} units={us ? us.profit : null} twin={ts && { value: ts.profit, units: tus && tus.profit }} />
          <StakeUnder>{us ? formatUnits(us.stake) : formatMoney(s.stake, money)}</StakeUnder>
          <SwingLine bets={bets} twin={twin} />
        </td>
        <td className={CELL} data-col="result">
          <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${TONE_BADGE[tone]}`} title={missesTitle(dutchHits(bets))} data-testid="result">
            {OUTCOME_LABEL[s.outcome]}
          </span>
        </td>
        <td className={ACTIONS}>
          <span className={BUTTONS}>
            {settle.undoShown === dutchId ? (
              <button className="rounded px-1.5 py-0.5 text-xs font-semibold text-amber-300 hover:bg-amber-600/30" title="Undo the settle (Ctrl+Z)" onClick={settle.undo}>
                Undo
              </button>
            ) : (
              <DutchSettleButtons dutchId={dutchId} bets={bets} onSettle={(a) => settle.settleDutch(dutchId, bets, a)} />
            )}
            <span className={HOVER_ONLY} data-testid="row-actions">
              {/* a dutch won on one side has it in the ⋯ menu only */}
              {win?.from.source.kind === 'dutch-win' && (
                <button
                  className="whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-600/30"
                  title={`Start a ladder with the dutch's extra win: ${formatMoney(win.amount, win.from.prefill.money)} goes into it, its first bet comes later`}
                  onClick={(e) => {
                    e.stopPropagation();
                    startLadder(win.from);
                  }}
                  data-testid="dutch-start-ladder"
                >
                  Start ladder
                </button>
              )}
              {/* a pending dutch shows its settle buttons: its no brainer toggle is in the ⋯ menu */}
              {!pending.length && <NoBrainerButton bets={bets} />}
              {/* BT-73: the label button is always there, pending or settled */}
              <AnnotateButton onClick={annotateHere} />
              <RambleLink href={rambleBetUrl(dutchId)} />
              {/* BT-105: with all five settle buttons (a shared leg) there is no room for ✎ too: it is in the ⋯ menu then */}
              {!crowded && (
                <IconButton label="Edit dutch" onClick={editHere}>
                  ✎
                </IconButton>
              )}
              <RowMenu
                label="More dutch actions"
                onPoint={() => select(key, true)}
                items={[
                  ...dutchSettleItems(dutchId, bets, settle),
                  ...(crowded ? [{ label: 'Edit dutch', icon: '✎', onClick: editHere }] : []),
                  ...(win ? [{ label: 'Start ladder', icon: '⇈', onClick: () => startLadder(win.from) }] : []),
                  ...(ladderId ? [{ label: 'View ladder', icon: '⇈', onClick: () => openLadder(ladderId) }] : []),
                  { label: 'Duplicate dutch', icon: '⧉', onClick: () => openDutch(duplicateDutchDraft(bets)) },
                  ...twinItem(bets, key),
                  { label: 'Ungroup dutch', icon: '⤫', onClick: () => void ungroupDutch(bets) },
                  {
                    label: 'Delete dutch',
                    icon: '🗑',
                    danger: true,
                    onClick: () => {
                      if (twice.twins(bets)) return void twice.remove('Delete the dutch', bets, (own) => removeDutch(own[0]!.dutchId!));
                      if (window.confirm(`Delete this dutch and its ${bets.length} bets (${formatMoney(s.stake, money)} in all: ${names})?${halfGoes(twin)} Ctrl+Z undoes it.`)) void removeDutch(dutchId);
                    },
                  },
                  { label: 'Label / result', icon: '#', onClick: annotateHere },
                  { label: 'Rename dutch', icon: '✎', onClick: () => setRenaming(true) },
                  ...pickItems(bets),
                  ...watchItems(bets),
                  { label: nb ? 'Remove no brainer' : 'Mark no brainer', icon: '★', onClick: () => void toggleNB(bets) },
                ]}
              />
            </span>
          </span>
        </td>
      </tr>
      {unfolded && bets.map((b, i) => (
        <BetRow
          key={b.id}
          b={b}
          twin={inHalf(b, twin)}
          day={day}
          folds={folds}
          selected={selected}
          select={select}
          settle={settle}
          annotating={annotating}
          annotate={annotate}
          multi={multi}
          desc={desc}
          rollover={rollover}
          split={{
            groupTone: tone,
            group: bets,
            sharedLabel: label,
            index: i,
            last: i === bets.length - 1 && !showsLegs(b, folds),
            dutchKey: key,
            book,
            situation,
          }}
        />
      ))}
    </>
  );
}

/**
 * BT-29: a rollover shot. One row (stake = the first bet's, odds = the product of its bets', profit = final payout −
 * first stake) with its bets under it, like a dutch's splits. An open shot shows what is banked and the odds the next
 * bet needs, with Add leg and Close.
 */
function RolloverGroup({ bets: raw, rolloverId, twin, was, day, folds, selected, multi, desc, whatIf = NO_WHATIF, select, settle, annotating, annotate, rollover, ladderLog, stage, found }: { bets: Bet[]; rolloverId: string } & HalfProps & RowProps) {
  const { names: nameCasing, remove, undoGroup, bets: allBets, units, dutchNotes, batches, ladderWins, startedLadders, dropLadderSeed, splitShot, joinShot, skippedBets, ladderAdds, removeLadderSeed } = useApp();
  // a finished rollover that won can start a ladder with what it paid
  const winOf = winKey({ kind: 'bet-win', of: 'rollover', id: rolloverId });
  const startedId = startedLadders.get(winOf);
  const win = startedId ? undefined : ladderWins.get(winOf);
  const startLadder = useStartLadder();
  const openLadder = useOpenLadder();
  // BT-39: a shot banked from a dutch split counts the whole dutch's stake in its odds
  const s = chainSummary(raw, allBets);
  const bets = s.bets;
  const twice = useTwice();
  const twinItem = useTwinItem();
  // BT-38: the units view, when every bet of the chain has a unit size
  const [unitsView] = useUnitsView();
  const ub = unitsView || raw[0]!.money === 'hypothetical' ? asUnitBets(raw) : null;
  const us = ub && perUnit(chainSummary(ub.bets), ub.per, ['stake', 'profit']);
  // BT-149
  const ts = twin && chainSummary(twin, allBets);
  const twinUnits = twin && us ? asUnitBets(twin) : null;
  const tus = twinUnits && perUnit(chainSummary(twinUnits.bets), twinUnits.per, ['stake', 'profit']);
  const tone = groupTone(chainPending(s.outcome) ? 'pending' : (s.outcome as GroupOutcome));
  // BT-228: a ladder's own words; the row's rail keeps the usual colours
  const pill = chainPill(s, unitsView);
  const money = bets[0]!.money;
  const steps = cashedSteps(raw, (n, b) => ((unitsView || b.money === 'hypothetical') && b.unitSize ? formatUnits(n / b.unitSize) : formatMoney(n, b.money)));
  const oddsHint = [steps || (s.baseStake !== s.stake ? `The bets' odds multiplied, the dutch split counted on the whole dutch's stake (${formatMoney(s.baseStake, money)})` : "The bets' odds multiplied (a dutch leg at its combined odds, a void counts 1.00)"), couldPay(raw, s) && `would have paid ${formatMoney(chainWouldPay(raw, allBets), profitMoney(money))}`].filter(Boolean).join(' · ');
  const key = `rollover:${rolloverId}`;
  // BT-200: "Hide legs" folds a ladder's rungs, not the ladder
  const unfolded = folds.isOpen(key, true, isLadder(raw));
  const isOpen = s.outcome === 'open';
  const part = splitPart(raw, allBets);
  const last = bets.at(-1)!;
  // BT-54: a dutch placed as a leg is one leg; its splits are settled on their own rows
  const legs = chainLegs(bets);
  // BT-200: a ladder's dutch rung whose splits (and single legs) are hidden
  const shut = (l: Bet[]) => isLadder(bets) && l.length > 1 && !folds.isOpen(`dutch:${l[0]!.dutchId}`, true);
  // BT-205: a rung of one plain bet has its line under the header too, until that is folded
  const foldedBet = (b: Bet) => isLadder(bets) && b.type === 'solo' && !folds.isOpen(`bet:${b.id}`, true);
  const legOf = new Map(legs.flatMap((l, i) => l.map((b, j) => [b.id, { n: i + 1, k: j + 1, bets: l, dutch: l.length > 1, firstInLeg: j === 0, lastInLeg: j === l.length - 1 }] as const)));
  // BT-269: the rungs before the one being played are one line, but on the Ladders page
  const before = ladderLog ? 0 : earlierRungs(bets);
  const [shutFor, setShutFor] = useState('');
  const landed = !!found && found.mark !== shutFor && foundEarlier(bets, found);
  const keptOpen = folds.isOpen(earlierKey(rolloverId), false, true);
  const earlierOpen = landed || keptOpen;
  const tucked = (b: Bet) => !earlierOpen && legOf.get(b.id)!.n <= before;
  const flipEarlier = () => {
    if (landed) setShutFor(found!.mark);
    if (!landed || keptOpen) folds.toggle(earlierKey(rolloverId), true);
  };
  const isSel = selected === key || raw.some((b) => (!unfolded || tucked(b)) && selected === `bet:${b.id}`);
  const pendingBet = bets.find((b) => b.result === 'pending' && !legOf.get(b.id)!.dutch);
  const names = (isLadder(bets) ? rungNames(bets, dutchNotes, nameCasing) : bets.map((b) => tidyText(b.betText || betLabel(b), nameCasing))).join(' → ');
  const books = [...new Set(bets.map((b) => b.book).filter(Boolean))];
  const situation = shared(bets, (b) => b.situation);
  const line = shotLine(raw, allBets);
  const both = twin && was ? halvesLine(was, raw, twin, allBets) : '';
  // BT-148: one bet is one row
  const one = shotRows(raw, allBets);
  const bankable = rollover.canBank(last);
  // BT-35: a ladder: rungs, no odds target, no Shot / Mini / Semi / Pepsi chip
  const ladder = isLadder(bets);
  const now = stage ? ridesNow(s) : null;
  // BT-264
  const cancellable = ladder && canCancel(bets);
  const startedOn = startBet(bets);
  // BT-146: the bets skipped on it, each after the rung it would have followed
  const skips = ladder ? skipsByRung(skippedBets, rolloverId, bets) : null;
  // BT-180: the money added to it, on the rung each piece went on, and what waits for the next one
  const adds = ladder ? joinedAdds(bets) : [];
  const waitingAdds = (ladder && ladderAdds.get(rolloverId)) || [];
  const joinedStart = (ladder && bets[0]!.ladder?.added) || [];
  const winNames = useWinNames();
  const progress = ladder ? ladderProgress(bets) : null;
  // a ladder still playing takes more legs: same stake, the odds multiply
  const playing = ladder ? playingDutch(bets) : null;
  // BT-197: a dutch takes single legs next to it
  const rung = playing ? asRung(playing) : ladder ? playingRung(bets) : null;
  // BT-186: folded, the dutch being played is settled from here
  const dutchNow = unfolded ? null : playing;
  const hasGoal = !!progress && (progress.goal.goalRungs != null || progress.goal.goalAmount != null);
  const strip = ladder ? ladderStrip(bets, formatMoney) : '';
  // BT-137: the PP its first stake came from
  const origin = ladder ? ladderOrigin(bets, batches) : null;
  const started = ladder ? startedFrom(bets, { bets: allBets, batches, dutchNotes, names: nameCasing }) : null;
  const openRow = useOpenRow();
  const [goalOpen, setGoalOpen] = useState(false);
  const toggleNB = useToggleNoBrainer();
  const router = useRouter();
  // the rollover's own label and notes (each bet under it keeps its own)
  const label = rolloverLabel(dutchNotes[rolloverId]);
  // BT-89: "Rollover", then its bets joined by " + " (a typed name wins)
  const title = ladder ? '' : rolloverName(dutchNotes[rolloverId], raw, dutchNotes, nameCasing);
  const annotateHere = () => {
    select(key);
    annotate(key);
  };
  const whatIfButton = isOpen && !ladder && (
    <button
      type="button"
      className={`rounded px-1 text-[10px] font-bold leading-4 ${whatIf.openId === rolloverId ? 'bg-sky-500/30 text-sky-100' : 'text-sky-400 hover:bg-sky-500/20 hover:text-sky-100'}`}
      title="What if: try a next-leg odd and see the final shot"
      aria-label="What if"
      aria-expanded={whatIf.openId === rolloverId}
      onClick={(e) => {
        e.stopPropagation();
        select(key);
        whatIf.toggle(rolloverId);
      }}
      data-testid="whatif-toggle"
    >
      what if
    </button>
  );
  const whatIfRow = isOpen && !ladder && whatIf.openId === rolloverId && (
    <tr className="border-b border-zinc-900 bg-sky-500/[0.04]" data-testid="whatif-row">
      <td />
      <td colSpan={COLS - 1} className="px-2 py-1.5">
        <WhatIfPanel
          shot={s}
          needs={s.needs}
          money={money}
          unitSize={bets[0]!.unitSize ?? units.unitSizes[money]}
          onPlace={(next) => {
            whatIf.close();
            rollover.addLeg(bets, next);
          }}
          onClose={whatIf.close}
        />
      </td>
    </tr>
  );
  const winButton = win && (
    <button
      className="whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-600/30"
      title={`Start a ladder with the ${formatMoney(win.amount, win.from.prefill.money)} this rollover paid; its first bet comes later`}
      onClick={(e) => {
        e.stopPropagation();
        startLadder(win.from);
      }}
      data-testid="rollover-start-ladder"
    >
      Start ladder
    </button>
  );
  const menu: MenuItem[] = [
    { label: 'Label', icon: '#', onClick: annotateHere },
    ...(bankable ? [{ label: 'Bank for rollover', icon: '⤴', onClick: () => rollover.bank(last) }] : []),
    ...(win ? [{ label: 'Start ladder', icon: '⇈', onClick: () => startLadder(win.from) }] : []),
    ...(startedId ? [{ label: 'View ladder', icon: '⇈', onClick: () => openLadder(startedId) }] : []),
    ...(isOpen && !ladder && splitOffered(rolloverId, allBets, units.unitSizes[money]) ? [{ label: 'Split in half', icon: '½', onClick: () => void splitShot(rolloverId) }] : []),
    ...(isOpen && part ? [{ label: 'Join back', icon: '∪', onClick: () => void joinShot(part.group) }] : []),
    ...(isOpen && !ladder ? [{ label: 'Close shot', icon: '■', onClick: () => rollover.close(bets) }] : []),
    ...twinItem(bets, key),
    ...waitingAdds.map((x) => ({ label: `Remove + ${formatMoney(x.amount, x.money)}`, icon: '−', onClick: () => removeLadderSeed(x) })),
    ...(ladder ? [{ label: hasGoal ? 'Change goal' : 'Set goal', icon: '◎', onClick: () => setGoalOpen(true) }] : []),
    ...(ladderLog ? [{ label: 'Show in Bets', icon: '↗', onClick: () => openRow(key, raw) }] : []),
    // BT-36: plan the remaining rungs in the Sim
    ...(ladder && chainPending(s.outcome) ? [{ label: 'Open in sim', icon: '↗', onClick: () => router.push(`/ladders?tab=sim&ladder=${encodeURIComponent(rolloverId)}`) }] : []),
    ...(cancellable ? [{ label: 'Cancel ladder', icon: '↺', onClick: () => rollover.cancelLadder(bets) }] : []),
    {
      label: ladder ? 'Delete ladder' : 'Delete rollover',
      icon: '🗑',
      danger: true,
      onClick: () => {
        const gone = async (own: Bet[]) => {
          dropLadderSeed(own[0]!.rolloverId!);
          for (const b of own) await remove(b.id);
        };
        const said = `Deleted a ${ladder ? 'ladder' : 'rollover'} (${bets.length} bets)`;
        if (twice.twins(raw)) return void twice.remove(`Delete the ${ladder ? 'ladder' : 'rollover'}`, bets, (own) => undoGroup(said, undefined, () => gone(own)));
        if (window.confirm(`Delete this ${ladder ? 'ladder' : 'rollover'} and its ${bets.length} ${bets.length === 1 ? 'bet' : 'bets'} (${names})?${startedOn ? ` This also deletes the won bet it started from (${tidyText(startedOn.betText || betLabel(startedOn), nameCasing)}).` : ''}${halfGoes(twin)} Ctrl+Z undoes it.`))
          void undoGroup(said, undefined, () => gone(bets));
      },
    },
  ];
  const editor = annotating === key && <Annotator kind="rollover" rolloverId={rolloverId} bets={raw} onClose={() => annotate(null)} />;
  if (one.rows === 1)
    return (
      <>
        <BetRow
          b={one.bet}
          twin={inHalf(one.bet, twin)}
          day={day}
          folds={folds}
          selected={selected}
          select={select}
          settle={settle}
          annotating={annotating}
          annotate={annotate}
          multi={multi}
          desc={desc}
          rollover={rollover}
          shot={{
            key,
            rolloverId,
            outcome: s.outcome,
            line: both || one.line,
            lineId: `${line.kind || 'rollover'}-line`,
            marks: (
              <>
                {whatIfButton}
                {label && normalize(label) !== normalize(one.bet.label) && <LabelChip label={label} bets={raw} link={groupLink(dutchNotes[rolloverId])} why={whyText(label, dutchNotes[rolloverId]?.labelReasons)} injury={dutchNotes[rolloverId]?.labelInjury} />}
                <DescriptionMark rowKey={key} bets={raw} control={desc} own={dutchTexts(dutchNotes[rolloverId])} />
              </>
            ),
            addLeg: isOpen ? () => rollover.addLeg(bets) : null,
            winButton,
            menu: [...(isOpen ? [{ label: 'Dutch leg', icon: '+', onClick: () => router.push(`/betting-tool?rollover=${encodeURIComponent(rolloverId)}`) }] : []), ...menu],
            editor,
          }}
        />
        {whatIfRow}
      </>
    );
  return (
    <>
      <tr className={`${ROW} ${GROUP_HEAD}`} data-testid="rollover-row" data-rollover-id={rolloverId} data-key={key} data-selected={isSel || undefined} data-multi={multi.has(key) || undefined} data-tone={tone} data-money={money} data-outcome={s.outcome} onClick={() => select(key)}>
        <td className={`px-1 align-top ${TONE_RAIL[tone]}`}>
          <span className="inline-flex pt-1">
            {!stage && <Chevron expanded={unfolded} noun={ladder ? 'rungs' : 'bets'} onClick={() => folds.toggle(key, ladder)} />}
          </span>
        </td>
        <td className={CELL}>
          {/* BT-241: what rides, in units with the units view */}
          {stage && now && (
            <div className={`pb-1 text-3xl font-bold tabular-nums leading-9 [overflow-wrap:anywhere] ${MONEY_TEXT[now.money] || 'text-zinc-100'}`} title="What rides on this ladder now" data-testid="stage-money">
              {formatMoney(now.amount, now.money)}
              {unitsView && last.unitSize ? <span className="ml-2 text-lg font-semibold text-zinc-400">{formatUnits(now.amount / last.unitSize)}</span> : null}
            </div>
          )}
          <div className={`${TEXT} flex flex-wrap items-center gap-x-1.5`} data-testid="bet-text" title={names}>
            <RecordNumber />
            {ladder ? (
              <>
                <span data-testid="type">
                  {ladderLog ? (
                    <button type="button" className={LADDER_LINK} title="Show it on the Bets page" onClick={(e) => (e.stopPropagation(), openRow(key, raw))} data-testid="ladder-name">
                      Ladder ×{legs.length}
                    </button>
                  ) : (
                    <>Ladder ×{legs.length}</>
                  )}
                </span>
                {ladderLegCount(bets) > legs.length && (
                  <span className="whitespace-nowrap text-xs font-normal text-zinc-400" data-testid="ladder-legs">
                    {ladderLegCount(bets)} legs
                  </span>
                )}
                {twice.twins(raw) && <TwiceChip />}
                <button
                  type="button"
                  className={`whitespace-nowrap rounded px-1 text-[10px] font-bold uppercase leading-4 tracking-wide ${progress!.reached ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/30' : 'bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/30'}`}
                  data-testid="ladder-goal"
                  title={`${progress!.reached ? 'Goal reached' : 'Ladder progress'}: click to ${hasGoal ? 'change the goal' : 'set a goal'}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setGoalOpen(!goalOpen);
                  }}
                >
                  {goalText(progress!, formatMoney)}
                  {progress!.reached && ' ✓'}
                </button>
                {/* BT-269: this table shows the rung in play only */}
                {!ladderLog && (
                  <button type="button" className="whitespace-nowrap rounded px-1 text-[11px] font-normal leading-4 text-zinc-400 hover:bg-zinc-800 hover:text-white" title="This ladder on the Ladders page, with every rung" onClick={(e) => (e.stopPropagation(), openLadder(rolloverId))} data-testid="all-rungs">
                    All rungs ↗
                  </button>
                )}
              </>
            ) : (
              <>
                <span className="min-w-0">
                  <span className="mr-1.5 inline-block whitespace-nowrap rounded border border-sky-400/40 bg-sky-400/10 px-1 align-[1px] text-[10px] font-bold uppercase leading-4 tracking-wide text-sky-300" data-testid="rollover-tag">
                    Rollover
                  </span>
                  <span data-testid="rollover-name">{title}</span>
                  <span className="ml-1 whitespace-nowrap text-xs font-normal text-zinc-500" data-testid="type">
                    ×{legs.length}
                  </span>
                </span>
                <TierChip odds={s.odds} banked={isOpen} />
                {twin ? <HalvesChip /> : <PartChip bets={raw} />}
                {twice.twins(raw) && <TwiceChip />}
                {whatIfButton}
              </>
            )}
            {bets.length > 1 && groupNoBrainer(bets, true) && <NoBrainerMarks bets={bets} />}
            {label && <LabelChip label={label} bets={raw} link={groupLink(dutchNotes[rolloverId])} why={whyText(label, dutchNotes[rolloverId]?.labelReasons)} injury={dutchNotes[rolloverId]?.labelInjury} />}
            {isSituation(situation) && <SituationTag bets={raw} situation={situation} />}
            <DescriptionMark rowKey={key} bets={raw} control={desc} own={dutchTexts(dutchNotes[rolloverId])} />
          </div>
          <SubLine
            parts={[
              !!line.text && !both && {
                text: line.text,
                node: (
                  <span className="text-sky-300" data-testid={`${line.kind}-line`}>
                    {line.text}
                  </span>
                ),
              },
              ladder && { text: names, node: <span className="text-zinc-300">{names}</span> },
              books.length > 0 && { text: books.join(', '), node: books.join(', ') },
            ]}
          />
          {both && <SplitWas text={both} />}
          {ladder && <GoalBars chain={bets} />}
          {/* BT-35: the rung strip wraps, never cut */}
          {ladder && (
            <div className="text-[12px] leading-5 text-indigo-200 [overflow-wrap:anywhere]" data-testid="ladder-strip">
              {strip}
            </div>
          )}
          {/* BT-139: on the Ladders page: both ways it can go (BT-227, in units with the units view), or what it came to */}
          {ladderLog && progress && (
            <div className="text-[12px] leading-5 text-zinc-300 [overflow-wrap:anywhere]" data-testid="ladder-line">
              {unitsView && ub && s.outcome === 'pending' ? ladderLine(chainSummary(ub.bets), progress, (n) => formatUnits(n / ub.per)) : ladderLine(s, progress, formatMoney)}
              {/* BT-229 */}
              {winLost(s) > 0 && <span className="text-red-300" data-testid="ladder-win-lost">{` · died with ${unitsView && us && ub ? formatUnits(chainSummary(ub.bets).given / ub.per) : formatMoney(winLost(s), profitMoney(money))} of a win`}</span>}
            </div>
          )}
          {/* BT-170: which bet started it */}
          {started && (
            <div className="text-[12px] leading-5 text-zinc-400 [overflow-wrap:anywhere]" data-testid="ladder-origin">
              Started from:{' '}
              <Link
                href={started.path}
                className="text-zinc-300 underline decoration-zinc-600 underline-offset-2 hover:text-white"
                title={started.row ? 'Show that bet' : 'Open the PP batch'}
                onClick={(e) => {
                  e.stopPropagation();
                  // a plain click also widens the money and period switches that would hide it
                  if (!started.row || e.ctrlKey || e.metaKey || e.shiftKey) return;
                  e.preventDefault();
                  openRow(started.row.key, started.row.bets);
                }}
                data-testid="ladder-from"
              >
                {started.name} · {started.how}
              </Link>
              {joinedStart.length > 0 && <span data-testid="ladder-joined">{` + ${formatMoney(sumAdds(joinedStart), money)} from ${winNames(joinedStart)}`}</span>}
              {started.warning && (
                <span className="text-amber-300" title={WARNING_TITLE[ladderFromKind(bets)]} data-testid="ladder-warning">
                  {' · '}⚠ {started.warning}
                </span>
              )}
            </div>
          )}
          {/* BT-139: a win whose PP or dutch is gone; with no record of what started it, nothing (BT-170) */}
          {ladderLog && ladder && !started && ladderFromKind(bets) !== 'bet' && (
            <div className="text-[12px] leading-5 text-zinc-400" data-testid="ladder-origin">
              {{ dutch: 'from a double dutch deleted since', pp: 'from a PP deleted since', win: 'from a rollover or dutch deleted since', bet: '' }[ladderFromKind(bets)]}
            </div>
          )}
          {rung && !stage && rollover.legFor === rolloverId && <AddLeg key={`${rung.id}:${rollover.legPick?.id ?? ''}`} chain={bets} rung={rung} pick={rollover.legPick} onAdd={(legs) => rollover.putLeg(bets, legs)} onClose={rollover.closeLeg} />}
          {ladder && chainPending(s.outcome) && <LadderPlan chain={bets} state={isOpen ? 'open' : 'playing'} rollover={rollover} onGoal={goalOpen || hasGoal ? null : () => setGoalOpen(true)} />}
          {ladder && !chainPending(s.outcome) && <LadderAfter chain={bets} rollover={rollover} />}
          {goalOpen && ladder && (
            <GoalEditor
              goal={ladderOf(bets)}
              money={money}
              onSave={(g) => {
                rollover.setGoal(bets, g);
                setGoalOpen(false);
              }}
              onClose={() => setGoalOpen(false)}
            />
          )}
          {editor}
        </td>
        <td className={NUM} data-testid="rollover-stake" data-col="stake" title={adds.length ? "The first bet's stake and the money added since: the rolled stakes are the same money" : "The first bet's stake: the rolled stakes are the same money"}>
          <span className={MONEY_TEXT[money] || 'text-zinc-200'}>{ts ? <Halves one={{ value: s.stake, units: us && us.stake }} two={{ value: ts.stake, units: tus && tus.stake }} money={money} /> : us && money === 'hypothetical' ? <UnitsAndMoney units={us.stake} money={s.stake} type={money} /> : us ? formatUnits(us.stake) : formatMoney(s.stake, money)}</span>
        </td>
        <td className={`${NUM} text-zinc-200`} data-testid="rollover-odds" data-col="odds" title={oddsHint}>
          {/* BT-118: what it was going for, whatever the result; BT-365: what it paid, with a cash-out in it */}
          <Odds text={formatOdds(chainTotalOdds(raw, allBets), 2)} hint={oddsHint} />
        </td>
        <td className={NUM} data-testid="profit" data-col="profit">
          <ProfitText value={s.profit} pending={chainPending(s.outcome)} money={profitMoney(money)} units={us ? us.profit : null} twin={ts && { value: ts.profit, units: tus && tus.profit }} />
          <StakeUnder>{us ? formatUnits(us.stake) : formatMoney(s.stake, money)}</StakeUnder>
          {origin?.counts && (
            <div className="whitespace-normal text-[11px] leading-4 text-zinc-500" title="The PP's own profit plus this ladder's: what both made, counted from the PP's stake" data-testid="from-the-pp">
              From the PP: {origin.total == null ? '-' : <span className={`whitespace-nowrap ${origin.total > 0 ? 'text-emerald-400' : origin.total < 0 ? 'text-red-400' : ''}`}>{formatMoney(origin.total, origin.money, true)}</span>}
            </div>
          )}
          <SwingLine bets={bets} twin={twin} />
        </td>
        <td className={CELL} data-col="result">
          <span className={`py-0.5 font-medium ${s.cashed || pill.tone === 'alive' ? 'inline-block rounded-xl px-1.5 text-[11px] leading-4' : 'whitespace-nowrap rounded-full px-2 text-xs'} ${isOpen && !ladder ? 'bg-sky-500/15 text-sky-300' : TONE_BADGE[pill.tone]}`} data-testid="result" data-tone={pill.tone}>
            {/* "Cashed" or "Alive" over its amount: the column has no room for both */}
            {pill.label}
          </span>
        </td>
        <td className={ACTIONS}>
          {/* folded, the bet's own row is not there to hold its cash-out box */}
          {!unfolded && pendingBet && settle.cashoutFor === pendingBet.id ? (
            <CashoutBox bet={pendingBet} onDone={(a) => settle.settleBet(pendingBet, 'cash-out', a, [pendingBet])} onClose={settle.cancelCashout} />
          ) : (
          <span className={BUTTONS}>
            {/* a finished ladder's is on its line (LadderLog) */}
            {ladder && stage && <LadderLinks id={rolloverId} />}
            {rung && !stage && (
              <button
                className="whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-600/30"
                title="Add a leg to the rung being played: same stake, the odds multiply"
                onClick={(e) => {
                  e.stopPropagation();
                  select(key);
                  rollover.addLeg(bets);
                }}
                data-testid="ladder-add-leg"
              >
                + Leg
              </button>
            )}
            {isOpen && ladder && !stage && (
              <>
                <button
                  className="rounded px-1.5 py-0.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-600/30"
                  title="The next rung: the whole payout is its stake"
                  onClick={(e) => {
                    e.stopPropagation();
                    select(key);
                    rollover.addLeg(bets);
                  }}
                  data-testid="next-rung"
                >
                  + Next rung
                </button>
                <button
                  className="whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-600/30"
                  title="Make the next rung a dutch: the whole payout is split across several selections (opens the Betting Tool)"
                  onClick={(e) => {
                    e.stopPropagation();
                    select(key);
                    router.push(dutchLadderPath(rolloverId));
                  }}
                  data-testid="dutch-rung"
                >
                  + Dutch rung
                </button>
                <button
                  className="whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-600/30"
                  title="Take the money: close the ladder as won at this amount"
                  onClick={(e) => {
                    e.stopPropagation();
                    rollover.take(bets);
                  }}
                  data-testid="take"
                >
                  Take {formatMoney(s.banked - s.waits, s.bankedMoney)}
                </button>
              </>
            )}
            {cancellable && !stage && (
              <button
                className="whitespace-nowrap rounded px-1.5 py-0.5 text-xs text-zinc-300 hover:bg-zinc-800 hover:text-white"
                title={CANCEL_TITLE}
                onClick={(e) => {
                  e.stopPropagation();
                  rollover.cancelLadder(bets);
                }}
                data-testid="cancel-ladder"
              >
                Cancel ladder
              </button>
            )}
            {isOpen && !ladder && (
              <>
                <button
                  className="rounded px-1.5 py-0.5 text-xs font-semibold text-sky-300 hover:bg-sky-600/30"
                  title="Add the next bet with the banked payout"
                  onClick={(e) => {
                    e.stopPropagation();
                    select(key);
                    rollover.addLeg(bets);
                  }}
                  data-testid="add-leg"
                >
                  + Add leg
                </button>
                <button
                  className="whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-semibold text-sky-300 hover:bg-sky-600/30"
                  title="Dutch the banked payout across several selections as the next leg (opens the Betting Tool)"
                  onClick={(e) => {
                    e.stopPropagation();
                    select(key);
                    router.push(`/betting-tool?rollover=${encodeURIComponent(rolloverId)}`);
                  }}
                  data-testid="dutch-leg"
                >
                  + Dutch leg
                </button>
                <button
                  className="rounded px-1.5 py-0.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-white"
                  title="Close the shot: no more legs"
                  onClick={(e) => {
                    e.stopPropagation();
                    rollover.close(bets);
                  }}
                  data-testid="close-shot"
                >
                  Close
                </button>
              </>
            )}
            {pendingBet &&
              QUICK_RESULTS.map(({ r, key: k, cls }) => (
                <button
                  key={r}
                  className={`rounded px-1.5 py-0.5 text-xs font-semibold ${cls}`}
                  title={RESULT_LABEL[r]}
                  aria-label={`Mark ${RESULT_LABEL[r]}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    settle.settleBet(pendingBet, r, null, [pendingBet]);
                  }}
                >
                  {k}
                </button>
              ))}
            {pendingBet && <CashoutButton onClick={() => settle.startCashout(pendingBet.id)} />}
            {dutchNow && <DutchSettleButtons dutchId={dutchNow[0]!.dutchId!} bets={dutchWaiting(dutchNow)} onSettle={(a) => settle.settleDutch(dutchNow[0]!.dutchId!, dutchNow, a)} />}
            <span className={HOVER_ONLY} data-testid="row-actions">
              {/* BT-53: Bank on the chain's row banks its last bet, the same as the child row's Bank */}
              {bankable && (
                <button
                  className="rounded px-1.5 py-0.5 text-xs font-semibold text-sky-300 hover:bg-sky-600/30"
                  title="Bank for rollover: keep the payout for the next bet"
                  onClick={(e) => {
                    e.stopPropagation();
                    rollover.bank(last);
                  }}
                  data-testid="bank"
                >
                  Bank
                </button>
              )}
              {winButton}
              {/* the label button, when the row has no settle or leg buttons to share the column with (always in the ⋯ menu) */}
              {!isOpen && !pendingBet && <AnnotateButton onClick={annotateHere} />}
              <RowMenu
                label={ladder ? 'More ladder actions' : 'More rollover actions'}
                onPoint={() => select(key, true)}
                items={[...(pendingBet ? settleItems(pendingBet, settle, [pendingBet]) : []), { label: groupNoBrainer(raw, raw.every((b) => b.rolloverId)) ? 'Remove no brainer' : 'Mark no brainer', icon: '★', onClick: () => void toggleNB(raw) }, ...menu]}
              />
            </span>
          </span>
          )}
        </td>
      </tr>
      {unfolded && before > 0 && (() => {
        const end = !earlierOpen && before === legs.length && !waitingAdds.length;
        return (
          <tr className={`border-b border-zinc-900 ${end ? GROUP_END : ''}`} data-testid="earlier-rungs">
            <td className={`relative px-1 align-top ${TONE_RAIL[tone]}`}>
              <Connector last={end} />
            </td>
            <td colSpan={COLS - 1} className="py-0.5 pl-3">
              <button type="button" className="inline-flex h-6 items-center gap-1.5 rounded px-1.5 text-[11px] font-semibold text-zinc-400 hover:bg-zinc-800 hover:text-white" aria-expanded={earlierOpen} title={earlierOpen ? 'Hide the rungs before this one' : 'Show the rungs before this one'} onClick={flipEarlier}>
                {earlierText(bets, before)}
                <span aria-hidden className={`inline-block transition-transform ${earlierOpen ? 'rotate-90' : ''}`}>›</span>
              </button>
            </td>
          </tr>
        );
      })()}
      {unfolded && bets.map((b, i) => tucked(b) ? null : (
        <Fragment key={b.id}>
        {/* BT-205: skipped bets and added money are outside the rungs' blocks: a gap on both sides of them */}
        {ladder && i > 0 && !tucked(bets[i - 1]!) && legOf.get(b.id)!.firstInLeg && !skips?.has(i - 1) && adds.some((x) => x.at === i) && <RungGap tone={tone} />}
        {adds.map(({ add, at }) => at === i && <AddedRow key={add.id} parts={[add]} amount={add.amount} money={b.money} rung={legOf.get(b.id)!.n} span={COLS - 1} rail={{ node: <Connector last={false} />, cls: TONE_RAIL[tone], end: '' }} />)}
        {ladder && legOf.get(b.id)!.firstInLeg && ((i > 0 && !tucked(bets[i - 1]!)) || adds.some((x) => x.at === i)) && <RungGap tone={tone} />}
        {ladder && b.type === 'solo' && !legOf.get(b.id)!.dutch && !foldedBet(b) && (
          <SoloRungRow b={b} goesOn={chainPending(s.outcome)} twin={inHalf(b, twin)} n={legOf.get(b.id)!.n} groupTone={tone} current={b.result === 'pending' || (isOpen && i === bets.length - 1)} selected={isSel || selected === `bet:${b.id}`} onSelect={(quiet) => select(`bet:${b.id}`, quiet)} settle={settle} rollover={rollover} onFold={() => folds.toggle(`bet:${b.id}`)} open={ladderLog ? () => openRow(`bet:${b.id}`, [b]) : undefined} />
        )}
        {ladder && legOf.get(b.id)!.dutch && legOf.get(b.id)!.firstInLeg && (
          <DutchRungRow goesOn={chainPending(s.outcome)} splits={legOf.get(b.id)!.bets} n={legOf.get(b.id)!.n} groupTone={tone} current={legOf.get(b.id)!.bets.some((x) => x.result === 'pending') || (isOpen && legOf.get(b.id)!.n === legs.length)} selected={isSel || (shut(legOf.get(b.id)!.bets) && legOf.get(b.id)!.bets.some((x) => selected === `bet:${x.id}`))} onSelect={(quiet) => select(key, quiet)} settle={settle} rollover={rollover} unitsView={unitsView} unfolded={!shut(legOf.get(b.id)!.bets)} onFold={() => folds.toggle(`dutch:${b.dutchId}`)} last={shut(legOf.get(b.id)!.bets) && legOf.get(b.id)!.n === legs.length && !skips?.has(bets.length - 1) && !waitingAdds.length} />
        )}
        {!shut(legOf.get(b.id)!.bets) && <BetRow
          b={b}
          twin={inHalf(b, twin)}
          day={day}
          folds={folds}
          selected={selected}
          select={select}
          settle={settle}
          annotating={annotating}
          annotate={annotate}
          multi={multi}
          desc={desc}
          rollover={rollover}
          link={{ groupTone: tone, index: i, leg: legOf.get(b.id)!, last: i === bets.length - 1 && !showsLegs(b, folds, ladder, legOf.get(b.id)!.bets) && !(ladder && singlesOf(legOf.get(b.id)!.bets).length) && !skips?.has(i) && !waitingAdds.length, chainKey: key, chain: bets, ladder, goesOn: chainPending(s.outcome), ...(ladder && !legOf.get(b.id)!.dutch ? (b.type === 'solo' && !foldedBet(b) ? { under: true } : { head: true, ...(b.type === 'solo' ? { onFold: () => folds.toggle(`bet:${b.id}`) } : {}) }) : {}), ...(ladder && ladderLog ? { open: () => openRow(`bet:${b.id}`, [b]) } : {}), current: ladder && !legOf.get(b.id)!.dutch && (b.result === 'pending' || (isOpen && i === bets.length - 1)) }}
        />}
        {/* BT-197: the single legs next to a dutch, once, under its splits */}
        {ladder && legOf.get(b.id)!.lastInLeg && !shut(legOf.get(b.id)!.bets) && singlesOf(legOf.get(b.id)!.bets).map((l, j, all) => (
          <SingleLegRow key={l.id} leg={l} n={j + 1} splits={legOf.get(b.id)!.bets} groupTone={tone} last={i === bets.length - 1 && j === all.length - 1 && !skips?.has(i) && !waitingAdds.length} selected={isSel} onSelect={(quiet) => select(key, quiet)} settle={settle} />
        ))}
        {!!skips?.get(i)?.length && <RungGap tone={tone} />}
        {skips?.get(i)?.map((x, j, l) => {
          const end = i === bets.length - 1 && j === l.length - 1 && !waitingAdds.length;
          return <SkippedRow key={x.id} s={x} day={day} rail={{ node: <Connector last={end} />, cls: TONE_RAIL[tone], end: end ? GROUP_END : '' }} />;
        })}
        </Fragment>
      ))}
      {unfolded && ladder && waitingAdds.length > 0 && !tucked(last) && !skips?.has(bets.length - 1) && <RungGap tone={tone} />}
      {unfolded &&
        waitingAdds.map((x, i) => {
          const end = i === waitingAdds.length - 1;
          return <AddedRow key={x.id} parts={seedParts(x)} amount={x.amount} money={x.money} seed={x} rung={legs.length + 1} span={COLS - 1} rail={{ node: <Connector last={end} />, cls: TONE_RAIL[tone], end: end ? GROUP_END : '' }} />;
        })}
      {/* BT-49: the "what if" box opens under the shot, never widening a column */}
      {whatIfRow}
    </>
  );
}

/** BT-186: a dutch that is a ladder's rung: one line for the whole of it, over its splits (which are settled on their own rows, or here). BT-200: `unfolded`: those rows show; when not, all they do is here. */
function DutchRungRow({ goesOn, splits, n, groupTone: rail, current, selected, onSelect, settle, rollover, unitsView, unfolded, onFold, last }: { goesOn: boolean; splits: Bet[]; n: number; groupTone: Tone; current: boolean; selected: boolean; onSelect(quiet?: boolean): void; settle: Settler; rollover: Rollover; unitsView: boolean; unfolded: boolean; onFold(): void; last: boolean }) {
  const { dutchNotes, names } = useApp();
  const watchItems = useWatchItems();
  const pickItems = usePickItems();
  const id = splits[0]!.dutchId!;
  const s = dutchSummary(splits);
  const singles = singlesOf(splits);
  const mixed = singles.length > 0;
  // BT-197: its buttons settle the dutch only: the splits whose own part is not in yet
  const waiting = dutchWaiting(splits);
  const money = splits[0]!.money;
  const ub = unitsView || money === 'hypothetical' ? asUnitBets(splits) : null;
  const us = ub && perUnit(dutchSummary(ub.bets), ub.per, ['stake', 'profit']);
  const tone = groupTone(s.outcome);
  const ish = isDutchIsh(splits);
  const oddsHint = mixed ? "The dutch's combined odds times the single legs'" : 'Combined odds: 1 / Σ(1/odds)';
  const profitOf = (bets: Bet[]) => bets.reduce((t, b) => t + ownProfit(b), 0);
  const multiWin = multiWinLabel(splits);
  // BT-201: marked as a whole, as a dutch outside a ladder
  const nb = isNoBrainer(splits);
  const toggleNB = useToggleNoBrainer();
  const cashing = unfolded ? undefined : splits.find((b) => b.id === settle.cashoutFor);
  const hiddenItems: MenuItem[] = unfolded
    ? []
    : [
        ...singles.flatMap((l) =>
          l.result !== 'pending'
            ? []
            : (['won', 'lost', 'void'] as const).map((r) => ({ label: `${tidyText(l.selection, names)}: ${RESULT_LABEL[r]}`, icon: RESULT_ICON[r]!, settle: true, onClick: () => settle.settleLeg(splits, splits[0]!, splits[0]!.legs.findIndex((x) => legKey(x) === legKey(l)), r) })),
        ),
        ...splits.flatMap((b) => (b.result === 'pending' ? [{ label: `Cash out ${tidyText(ownText(b.betText || betLabel(b), singles), names)}`, icon: RESULT_ICON['cash-out']!, settle: true, onClick: () => settle.startCashout(b.id) }] : [])),
      ];
  return (
    <tr className={`${ROW} ${RUNG_HEAD} ${last ? GROUP_END : ''}`} data-no-brainer={nb || undefined} data-rung={n} data-testid="dutch-rung-row" data-dutch-id={id} data-child data-selected={selected || undefined} data-tone={tone} data-money={money} onClick={() => onSelect()}>
      <td className={`relative px-1 align-top ${TONE_RAIL[rail]}`}>
        <Connector last={last} />
      </td>
      <td className={`${CELL} relative ${TONE_INNER[tone]} pl-3`}>
        <div className="flex items-start gap-1.5">
          <RungLabel n={n} current={current} fold={{ expanded: unfolded, noun: 'splits', onClick: onFold }} />
          <div className={`min-w-0 flex-1 ${TEXT}`} data-testid="bet-text">
            <span className="mr-1.5 inline-block whitespace-nowrap rounded border border-sky-400/40 bg-sky-400/10 px-1 align-[1px] text-[10px] font-bold uppercase leading-4 tracking-wide text-sky-300" data-testid="dutch-tag">
              {dutchTag(dutchType(dutchNotes[id], splits), ish)}
            </span>
            <span data-testid="dutch-name">{dutchName(dutchNotes[id], splits, names)}</span>
            <span className="ml-1 whitespace-nowrap text-xs font-normal text-zinc-500">×{splits.length}</span>
            {multiWin && <span className="ml-1.5 inline-block whitespace-nowrap rounded bg-emerald-400/20 px-1 align-[1px] text-[10px] font-bold uppercase leading-4 tracking-wide text-emerald-200">{multiWin}</span>}
            <SpotChip spot={commonSpot(ownLegsOf(splits))} />
            {nb && <NoBrainerMarks bets={splits} />}
            <AgainChip bets={splits} />
            <SwingRank bets={splits} />
          </div>
        </div>
        <DutchIfs bets={splits} unitBets={ub} money={money} />
        {mixed && <RungBar bet={splits[0]!} splits={splits} />}
      </td>
      <td className={NUM} data-testid="dutch-stake" data-col="stake">
        <span className={MONEY_TEXT[money] || 'text-zinc-200'}>{us && money === 'hypothetical' ? <UnitsAndMoney units={us.stake} money={s.stake} type={money} /> : us ? formatUnits(us.stake) : formatMoney(s.stake, money)}</span>
      </td>
      <td className={`${NUM} text-zinc-200`} data-col="odds" title={oddsHint}>
        <Odds text={formatOdds(voidedOdds(splits) ?? s.combinedOdds, 2)} hint={oddsHint} testId="dutch-odds" />
        <AllWinOdds bets={splits} />
      </td>
      <td className={NUM} data-testid="profit" data-col="profit">
        <ProfitText value={profitOf(splits)} pending={s.outcome === 'pending'} money={profitMoney(money)} units={ub && profitOf(ub.bets) / ub.per} />
        <StakeUnder>{us ? formatUnits(us.stake) : formatMoney(s.stake, money)}</StakeUnder>
      </td>
      <td className={CELL} data-col="result">
        <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${TONE_BADGE[tone]}`} title={missesTitle(dutchHits(splits))} data-testid="result">
          {rungWord(OUTCOME_LABEL[s.outcome], s.outcome === 'won', goesOn)}
        </span>
      </td>
      <td className={ACTIONS}>
        {cashing ? (
          <CashoutBox bet={cashing} onDone={(a) => settle.settleBet(cashing, 'cash-out', a, splits)} onClose={settle.cancelCashout} />
        ) : (
        <span className={BUTTONS}>
          {settle.undoShown === id ? (
            <button className="rounded px-1.5 py-0.5 text-xs font-semibold text-amber-300 hover:bg-amber-600/30" title="Undo the settle (Ctrl+Z)" onClick={settle.undo}>
              Undo
            </button>
          ) : (
            <DutchSettleButtons dutchId={id} bets={waiting} onSettle={(a) => settle.settleDutch(id, waiting, a)} />
          )}
          <span className={HOVER_ONLY} data-testid="row-actions">
            <RowMenu label="More dutch actions" onPoint={() => onSelect(true)} items={[...dutchSettleItems(id, waiting, settle), ...hiddenItems, { label: nb ? 'Remove no brainer' : 'Mark no brainer', icon: '★', onClick: () => void toggleNB(splits) }, ...pickItems(splits, ownLegsOf(splits)), ...watchItems(splits), { label: 'Remove from ladder', icon: '⤓', onClick: () => rollover.detach(splits[0]!) }]} />
          </span>
        </span>
        )}
      </td>
    </tr>
  );
}

/** BT-205: the header line of a rung that is one plain bet: the rung's figures, over the bet's own line (its game, marks and settle buttons). Folded, the bet's row is the header itself. */
function SoloRungRow({ b, goesOn, twin, n, groupTone: rail, current, selected, onSelect, settle, rollover, onFold, open }: { b: Bet; goesOn: boolean; twin?: Bet; n: number; groupTone: Tone; current: boolean; selected: boolean; onSelect(quiet?: boolean): void; settle: Settler; rollover: Rollover; onFold(): void; open?(): void }) {
  const { names } = useApp();
  const watchItems = useWatchItems();
  const pickItems = usePickItems();
  const toggleNB = useToggleNoBrainer();
  const tone = betTone(b);
  const [unitsView] = useUnitsView();
  const twinUnits = twin?.unitSize && (unitsView || twin.money === 'hypothetical') ? ownProfit(twin) / twin.unitSize : null;
  return (
    <tr className={`${ROW} ${RUNG_HEAD}`} data-no-brainer={b.noBrainer || undefined} data-rung={n} data-testid="rung-row" data-child data-selected={selected || undefined} data-tone={tone} data-money={b.money} onClick={() => onSelect()}>
      <td className={`relative px-1 align-top ${TONE_RAIL[rail]}`}>
        <Connector last={false} />
      </td>
      <td className={`${CELL} relative ${TONE_INNER[tone]} pl-3`}>
        <div className="flex items-start gap-1.5">
          <RungLabel n={n} current={current} open={open} fold={{ expanded: true, noun: 'bet', onClick: onFold }} />
          <div className={`min-w-0 flex-1 ${TEXT}`} data-testid="rung-name">
            {tidyText(b.betText || betLabel(b), names)}
            {b.noBrainer && <NoBrainerMarks bets={[b]} />}
            <AgainChip bets={[b]} />
            <SwingRank bets={[b]} />
          </div>
        </div>
      </td>
      <td className={NUM} data-testid="rung-stake" data-col="stake">
        <span className={MONEY_TEXT[b.money] || 'text-zinc-200'}>
          <StakeText b={b} twin={twin} />
        </span>
      </td>
      <td className={`${NUM} text-zinc-200`} data-testid="rung-odds" data-col="odds">
        <Odds text={formatOdds(b.odds)} />
      </td>
      <td className={NUM} data-testid="rung-profit" data-col="profit">
        <ProfitText value={ownProfit(b)} pending={b.result === 'pending'} money={profitMoney(b.money)} unitSize={b.unitSize} twin={twin && { value: ownProfit(twin), units: twinUnits }} />
        <StakeUnder>
          <StakeText b={b} twin={twin} />
        </StakeUnder>
      </td>
      <td className={CELL} data-col="result">
        <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${TONE_BADGE[tone]}`} data-testid="rung-result">
          {rungWord(RESULT_LABEL[b.result], b.result === 'won', goesOn)}
        </span>
      </td>
      <td className={ACTIONS}>
        <span className={HOVER_ONLY} data-testid="row-actions">
          <RowMenu label="More rung actions" onPoint={() => onSelect(true)} items={[...settleItems(b, settle, [b]), { label: b.noBrainer ? 'Remove no brainer' : 'Mark no brainer', icon: '★', onClick: () => void toggleNB([b]) }, ...pickItems([b]), ...watchItems([b]), { label: 'Remove from ladder', icon: '⤓', onClick: () => rollover.detach(b) }]} />
        </span>
      </td>
    </tr>
  );
}

/** A bet's stake as its row says it: money, units in the units view, both in hypothetical money. */
function StakeText({ b, twin }: { b: Bet; twin?: Bet }) {
  const [unitsView] = useUnitsView();
  const unitsOf = (x: Bet) => ((unitsView || x.money === 'hypothetical') && x.unitSize ? x.stake / x.unitSize : null);
  if (twin) return <Halves one={{ value: b.stake, units: unitsOf(b) }} two={{ value: twin.stake, units: unitsOf(twin) }} money={b.money} />;
  const onBonus = b.hypoBonus && <span className="block text-[10px] leading-tight text-violet-300" title={HYPO_BONUS_TITLE} data-testid="on-hypo-bonus">bonus</span>;
  if (b.money === 'hypothetical' && b.unitSize) return (
      <>
        <UnitsAndMoney units={b.stake / b.unitSize} money={b.stake} type={b.money} />
        {onBonus}
      </>
    );
  return <>{unitsView && b.unitSize ? formatUnits(b.stake / b.unitSize) : formatMoney(b.stake, b.money)}{onBonus}</>;
}

/** BT-197: a single leg next to a ladder's dutch: it is on every split, so what is changed here is changed on all of them. */
function SingleLegRow({ leg: l, n, splits, groupTone: rail, last, selected, onSelect, settle }: { leg: Leg; n: number; splits: Bet[]; groupTone: Tone; last: boolean; selected: boolean; onSelect(quiet?: boolean): void; settle: Settler }) {
  const { names, nba, update, undoGroup } = useApp();
  const findMatch = useFindMatch(splits);
  const [hadOpen, setHadOpen] = useState(false);
  const watchItems = useWatchItems();
  const pickItems = usePickItems();
  const at = (b: Bet) => b.legs.findIndex((x) => legKey(x) === legKey(l));
  const first = splits[0]!;
  const save = (patch: Partial<Leg>) => undoGroup('Leg changed', `rollover:${first.rolloverId}`, () => Promise.all(splits.map((b) => update(b.id, { legs: b.legs.map((x, j) => (j === at(b) ? { ...x, ...patch } : x)) }, {}).catch(() => undefined))));
  const toggleNB = () => undoGroup(l.noBrainer ? 'No brainer removed from a leg' : 'Leg marked no brainer', `rollover:${first.rolloverId}`, () => Promise.all(splits.map((b) => update(b.id, markLeg(b, at(b), !l.noBrainer), {}).catch(() => undefined))));
  const onPick = (r: Result) => settle.settleLeg(splits, first, at(first), r);
  const tone = resultTone(l.result);
  const board = boardMark(l, first.gameDate, nba.schedule, nba.teams, findMatch);
  const lead = leadOf(first, at(first));
  // lost on another leg, it can still be marked: the "?" is for a bet that is over
  const over = splits.every((b) => b.result !== 'pending') ? first : { ...first, result: 'pending' as const };
  return (
    <tr className={`${ROW} ${last ? GROUP_END : ''}`} data-testid="single-leg-row" data-child data-selected={selected || undefined} data-tone={tone} onClick={() => onSelect()}>
      <td className={`relative px-1 align-top ${TONE_RAIL[rail]}`}>
        <Connector last={last} />
      </td>
      <td className={`${CELL} relative ${TONE_INNER[tone]} pl-3`}>
        <div className="flex items-start gap-1.5">
          <span className="mt-px shrink-0 text-[10px] leading-4 text-zinc-500" data-testid="single-label" title="A single leg next to the dutch: it must win too">
            + Leg
          </span>
          <div className="min-w-0 flex-1 [overflow-wrap:anywhere]" data-testid="bet-text">
            <Cell bare flow kind="text" field="selection" sport={l.sport} game={l.game} value={l.selection} display={tidyText(l.selection, names)} label={`Single leg ${n} selection`} extraClass={TEXT} onSave={(v) => v.trim() && save({ selection: v })} />
            <HadNote leg={l} />
            <Actual leg={l} at={{ bet: first.id, i: at(first) }} />
            {board && <GameLinkMarks links={[board]} />}
            <SpotChip spot={l.spot} />
            {l.noBrainer && <NoBrainerMarks leg={l} />}
          </div>
        </div>
        {hadOpen && <HadEditor leg={l} onSave={(is) => void save(is)} onClose={() => setHadOpen(false)} />}
        <SubLine
          parts={[
            { text: displayGame(l.game, l.sport, names), node: <><Cell bare inline kind="text" field="game" sport={l.sport} value={l.game} display={displayGame(l.game, l.sport, names)} empty="no game" label={`Single leg ${n} game`} onSave={(v) => save({ game: v })} /><WatchedMark bets={[first]} leg={l} /></> },
            { text: l.sport, node: <Cell bare inline kind="text" field="sport" value={l.sport} empty="sport" label={`Single leg ${n} sport`} onSave={(v) => save({ sport: v })} /> },
            { text: l.market, node: <Cell bare inline kind="text" field="market" sport={l.sport} game={l.game} value={l.market} empty="market" label={`Single leg ${n} market`} onSave={(v) => save({ market: v })} /> },
            partOf(l),
          ]}
        />
        <Extras row leg={l} at={{ bet: first.id, i: at(first) }} />
      </td>
      <td />
      <Cell kind="odds" testId="odds" value={formatOdds(l.odds)} label={`Single leg ${n} odds`} onSave={(v) => save({ odds: v.trim() ? (oddsFromText(v) ?? l.odds) : null })} right />
      <td />
      <td className={CELL} data-col="result">
        <LegResult leg={l} bet={over} n={n} onPick={onPick} />
        {lead && <LeadChip text={lead.chip} title={lead.hint} className="ml-1 align-middle" />}
        {l.overtime && <OvertimeChip mark={l.overtime} className="ml-1 align-middle" />}
      </td>
      <td className={ACTIONS}>
        <RowMenu bare label={`Single leg ${n} actions`} onPoint={() => onSelect(true)} items={[...legItems(l, over, onPick), ...leadItem(first, at(first), () => settle.settleLead(splits, first, at(first))), ...hadItem(l, l, () => setHadOpen(true)), ...pickItems(splits, [l]), ...watchItems([first], l), { label: l.noBrainer ? 'Remove no brainer' : 'Mark no brainer', icon: '★', onClick: () => void toggleNB() }]} />
      </td>
    </tr>
  );
}

/** The legs of a rung's dutch that are the dutch's: not the singles next to it. */
const ownLegsOf = (splits: Bet[]): Leg[] => splits.flatMap((b) => ownIndexes(b, singlesOf(splits)).map((i) => b.legs[i]!));

const LADDER_LINK = 'underline decoration-zinc-600 underline-offset-2 hover:text-white';

/** What a ladder's ⚠ means, by where it came from. */
const WARNING_TITLE = {
  pp: 'What the PP and the ladder made together is hidden until that PP is won again',
  dutch: "Until that dutch has two wins again, this ladder's first stake counts as your own money",
  win: undefined,
  bet: undefined,
};

/** BT-29: a bet shown under its rollover shot. */
interface ChainLink {
  index: number;
  /** BT-54: the leg it is in (a dutch leg's splits share one), shown "Bet 2 · dutch". */
  leg: { n: number; dutch: boolean; firstInLeg: boolean; lastInLeg: boolean; /** Its place in a dutch leg, from 1, and that leg's bets. */ k: number; bets: Bet[] };
  /** The shot's tone: its rail runs down the left of every bet under it. */
  groupTone: Tone;
  last: boolean;
  chainKey: string;
  chain: Bet[];
  /** BT-170: on the Ladders page: shows this rung on the Bets page. */
  open?(): void;
  /** BT-205: this row is its rung's header line (a combination, or a plain bet folded: `onFold` opens it); `under`: it is the bet's line under one. */
  head?: boolean;
  onFold?(): void;
  under?: boolean;
  /** BT-35: a ladder's rung ("Rung 2"); the rung being played is highlighted. */
  ladder?: boolean;
  current?: boolean;
  /** BT-239: the chain is not over. */
  goesOn?: boolean;
}

/** BT-148: a rollover's only bet: its row is the rollover's too, with the rollover's state, buttons and menu on it. */
interface OnlyBet {
  key: string;
  rolloverId: string;
  outcome: ChainOutcome;
  /** "Banked H$ 1.520,00 @ 1.52 · needs …", and its test id. */
  line: string;
  lineId: string;
  /** After the bet's own marks: "what if", the rollover's label, the notes. */
  marks: ReactNode;
  addLeg: (() => void) | null;
  winButton: ReactNode;
  menu: MenuItem[];
  /** The rollover's label box, when it is open. */
  editor: ReactNode;
}

interface Split {
  /** The dutch's tone: its rail runs down the left of every split. */
  groupTone: Tone;
  index: number;
  last: boolean;
  /** The dutch's key: the split is shown selected with it. */
  dutchKey: string;
  /** The dutch's shared book and situation: a split shows its own only when they differ. */
  book: string;
  situation: string;
  /** Every bet of the dutch, and the label they all share (BT-27). */
  group: Bet[];
  sharedLabel: string;
}

function BetRow({ b, twin, was, folds, selected, multi, desc, select, settle, split, link, shot, annotating, annotate, rollover }: { b: Bet; twin?: Bet; was?: string; split?: Split; link?: ChainLink; shot?: OnlyBet } & RowProps) {
  const { update, checkHad, undoGroup, remove, openEdit, openNew, names, bets: allBets, gameLinks, units, nba, batches } = useApp();
  const findMatch = useFindMatch([b]);
  const start = useGameStart([b]);
  const gameDay = start?.day ?? (b.gameDate || b.placedDate);
  const twice = useTwice();
  const twinItem = useTwinItem();
  const watchItems = useWatchItems();
  const pickItems = usePickItems();
  const router = useRouter();
  const toggleLegNB = useToggleLegNoBrainer();
  // BT-136: the PP batch it was logged from, while that has the leg still
  const logged = b.source?.kind === 'pp-legs' ? b.source : null;
  const ppBatch = logged ? batches.find((x) => x.id === logged.batch && ppLegsOf(b, x).length > 0) : undefined;
  const openBatch = () => ppBatch && router.push(`/pp/${ppBatch.id}`);
  // BT-38: amounts in units when the view is on and the bet has a unit size
  const [unitsView] = useUnitsView();
  const inUnits = unitsView && b.unitSize ? (n: number, signed = false) => formatUnits(n / b.unitSize!, signed) : undefined;
  const unitsOf = (x: Bet, n: number) => ((unitsView || x.money === 'hypothetical') && x.unitSize ? n / x.unitSize : null);
  // an edit in a cell is one undo step (Ctrl+Z)
  const save = (patch: Partial<BetInput>) => update(b.id, patch, {}).catch(() => undefined);
  // 2026-11-28: the Stake cell takes units too ("1u", "0,5u"), at the bet's own unit size (else the current one)
  const stakeFromCell = (v: string, bet: Bet): Partial<BetInput> => {
    const r = readStake(v, bet.money, bet.unitSize ? { ...units.unitSizes, [bet.money]: bet.unitSize } : units.unitSizes);
    if (!r?.ok || !(r.amount > 0)) return { stake: bet.stake };
    // a bet with no unit size takes the one its units were read with
    return r.units != null && !bet.unitSize ? { stake: r.amount, unitSize: units.unitSizes[bet.money] } : { stake: r.amount };
  };
  const saveLeg = (i: number, patch: Partial<Leg>) => save({ legs: b.legs.map((l, j) => (j === i ? { ...l, ...patch } : l)) });

  const nested = !!split;
  // BT-197: the single legs next to the ladder's dutch it is a split of: they have rows of their own, and this one says what
  // the split's own part did
  const rungSplits = link?.ladder && link.leg.dutch ? link.leg.bets : [];
  const singles = singlesOf(rungSplits);
  const ownLegs = new Set(ownIndexes(b, singles));
  const mineLegs = b.legs.filter((_, i) => ownLegs.has(i));
  // BT-333: a spot every split has is said once, on the dutch's row
  const groupSpot = split ? spotOfBets(split.group) : link?.leg.dutch ? commonSpot(ownLegsOf(link.leg.bets)) : '';
  const rowSpot = groupSpot ? '' : commonSpot(mineLegs);
  const mine = singles.length ? splitView(b, rungSplits) : b;
  const times = singles.length ? singlesOdds(singles) : null;
  const expanded = showsLegs(b, folds, link?.ladder, rungSplits);
  const solo = b.type === 'solo';
  const combo = b.type === 'combination';
  const tone = betTone(mine);
  const key = `bet:${b.id}`;
  // the row it is selected as
  const rowId = shot?.key ?? key;
  const indent = nested || !!link;
  // a split or a shot's bet: under its group's row, on the group's rail
  const child = indent;
  const subDutch = !!link?.leg.dutch;
  const isSel = selected === key || selected === rowId || (nested && selected === split.dutchKey) || (!!link && selected === link.chainKey);
  const inMulti = multi.has(rowId) || (nested && multi.has(split.dutchKey)) || (!!link && multi.has(link.chainKey));
  // BT-29: Bank on a won or positive cash-out bet or dutch split (in a shot only its last bet, once closed)
  const bankable = rollover.canBank(b);
  const cover = useCover();
  // BT-35: a won plain bet can become rung 1 of a ladder
  const startable = !nested && !link && rollover.canStartLadder(b);
  // a dutch's bets are logged without bet text: its selection is the text, edited on the leg (also under its shot
  // once a split is banked)
  const fromDutch = nested || !!b.dutchId;
  // BT-267: a bet with legs has its legs' marks
  const overtime = overtimeOf(b);
  const textOnLeg = !b.betText && solo && fromDutch;
  const rawText = b.betText || (fromDutch ? betLabel(b) : '');
  const text = rawText && tidyText(ownText(rawText, singles), names);
  const hits = comboHits(b);
  const leg0 = b.legs[0];
  const pending = b.result === 'pending';
  const lead = betLead(b);
  const returns = pending ? `Returns ${formatMoney(winReturn(b), profitMoney(b.money))} if it wins` : undefined;
  // BT-27: the label chip (a split shows its own only when it differs from the dutch's), a solo's actual, losing legs
  const chip = b.label && !(nested && normalize(b.label) === normalize(split.sharedLabel) && !b.labelLink && !b.labelWhy && !b.labelReasons?.length && !b.labelInjury) ? b.label : '';
  // BT-207: a solo's pick as a leg: its text may be the bet's only
  const soloLeg: Leg | null = solo && leg0 ? { ...leg0, selection: pickText(leg0.selection, b.betText), part: b.part, timeLeft: b.timeLeft, had: b.had, result: b.result } : null;
  // the pick whose "Had coming in" box is open, by its place
  const [hadOpen, setHadOpen] = useState<number | null>(null);
  // the same pick on the other splits of its dutch is the same count
  const saveHad = (i: number, is: CameIn) => {
    // BT-342: a number typed over takes what was believed off, and is held against the box score like a new bet's
    const over = (l: Leg, was: number | null | undefined): Leg => ({ ...l, ...is, ...(is.had === (was ?? null) && is.scoreIn === (l.scoreIn ?? null) ? {} : { facts: withoutHad(l) }) });
    if (solo) return void checkHad([{ ...b, had: is.had, legs: b.legs.map((l) => over(l, b.had)) }], b).then(([x]) => save({ had: x!.had, legs: x!.legs }));
    const same = legKey(b.legs[i]!);
    const on = (group.some((x) => x.id === b.id) ? group : [b]).filter((x) => x.type === 'combination' && x.legs.some((l) => legKey(l) === same && partTag(l.part)));
    void checkHad(on.map((x) => ({ ...x, legs: x.legs.map((l) => (legKey(l) === same ? over(l, l.had) : l)) })), b).then((next) => undoGroup(`${is.scoreIn ? 'Score' : 'Had'} coming in saved`, undefined, () => Promise.all(next.map((x) => update(x.id, { legs: x.legs }, {}).catch(() => undefined)))));
  };
  // BT-186: the splits of a ladder's dutch settle a leg they share together
  const group = split?.group ?? (link?.ladder ? link.leg.bets : [b]);
  const losses = losingLegs(b, split?.group ?? (link?.ladder && link.leg.dutch ? link.leg.bets : [])).filter((x) => !singles.some((l) => normalize(l.selection) === normalize(x.name)));
  // BT-52: every bet cell has its notes mark, so the text always flows inline with what follows it
  const flow = true;
  const annotateHere = () => {
    select(rowId);
    annotate(key);
  };
  const setType = (v: string) => {
    if (v === 'combination' && b.legs.filter((l) => l.selection || l.game).length < 2) openEdit({ ...b, type: 'combination', legs: b.legs.filter((l) => l.selection || l.game || l.market) });
    else void save({ type: v as Bet['type'] });
  };
  return (
    <>
      <tr className={`${ROW} ${link?.head ? RUNG_HEAD : ''} ${child && (split?.last ?? link!.last) ? GROUP_END : ''}`} data-no-brainer={(b.noBrainer && !nested) || undefined} data-testid={shot ? 'rollover-row' : 'bet-row'} data-rollover-id={shot?.rolloverId} data-outcome={shot?.outcome} data-bet-id={b.id} data-rung={link?.head ? link.leg.n : undefined} data-child={child || undefined} data-key={rowId} data-nested={nested || undefined} data-split-of={nested ? split.dutchKey.slice(6) : undefined} data-selected={isSel || undefined} data-multi={inMulti || undefined} data-tone={tone} data-money={b.money} onClick={() => select(rowId)}>
        <td className={`relative px-1 align-top ${child ? TONE_RAIL[(split ?? link)!.groupTone] : TONE_EDGE[tone]}`}>
          {nested && <Connector last={split.last} />}
          {link && <Connector last={link.last} />}
          {combo && !link?.head && !(singles.length && ownLegs.size < 2) && (
            <span className={`${indent ? 'relative ml-3' : ''} inline-flex pt-1`}>
              <Chevron expanded={expanded} noun="legs" onClick={() => folds.toggle(key)} />
            </span>
          )}
        </td>
        <td className={`${CELL} ${child ? `relative ${TONE_INNER[tone]} ${subDutch || link?.under ? 'pl-8' : 'pl-3'}` : ''}`}>
          {/* BT-54: a dutch leg's splits in a shot: a second bracket joins them */}
          {subDutch && (
            <>
              <span aria-hidden data-testid="sub-connector" className={`absolute left-3 border-l border-zinc-500 ${link!.leg.firstInLeg ? 'top-4' : 'top-0'} ${link!.leg.lastInLeg ? 'h-0' : 'bottom-0'}`} />
              <span aria-hidden className="absolute left-3 top-4 w-3.5 border-t border-zinc-500" />
            </>
          )}
          <div className="flex items-start gap-1.5">
            {link?.head && <RungLabel n={link.leg.n} current={!!link.current} open={link.open} fold={link.onFold ? { expanded: false, noun: 'bet', onClick: link.onFold } : { expanded, noun: 'legs', onClick: () => folds.toggle(key) }} />}
            {link && !link.head && !link.under && (
              <span className={`mt-px shrink-0 text-[10px] leading-4 ${link.current ? 'rounded bg-indigo-500/20 px-1 font-semibold text-indigo-200' : 'text-zinc-500'}`} data-testid="chain-label" data-current={link.current || undefined}>
                {link.open ? (
                  <button type="button" className={LADDER_LINK} title="Show this bet on the Bets page" onClick={(e) => (e.stopPropagation(), link.open!())} data-testid="rung-link">
                    Split {link.leg.k}
                  </button>
                ) : (
                  <>
                    {link.ladder ? `Split ${link.leg.k}` : `Bet ${link.leg.n}`}
                  </>
                )}
                {link.leg.dutch && !link.ladder && ' · dutch'}
              </span>
            )}
            {!indent && <RecordNumber />}
            {/* a stand-alone solo is tagged "Solo", as a dutch is "Dutch ×n" (splits and a shot's bets have their own label) */}
            {solo && !indent && (
              <span className="mt-0.5 shrink-0 rounded border border-cyan-400/40 bg-cyan-400/15 px-1 text-[10px] font-bold uppercase leading-4 tracking-wide text-cyan-300" data-testid="type">
                Solo
              </span>
            )}
            {/* a stand-alone combo gets the same chip in its own color; double click still changes its type */}
            {combo && (!indent || link?.head) && (
              <span className="mt-0.5 shrink-0" data-testid="type">
                <Cell bare kind="select" options={['solo', 'combination']} labels={{ solo: 'Solo', combination: 'Combo' }} display={`Combo ×${b.legs.length}`} extraClass="rounded border border-fuchsia-400/40 bg-fuchsia-400/15 px-1 text-[10px] font-bold uppercase leading-4 tracking-wide text-fuchsia-300 hover:bg-fuchsia-400/25" value={b.type} label="Type" onSave={setType} />
              </span>
            )}
            {nested && (
              <span className="mt-px shrink-0 text-[10px] leading-4 text-zinc-500" data-testid="split-label">
                Split {split.index + 1}
              </span>
            )}
            <div className={`min-w-0 flex-1 ${nested ? 'text-[13px]' : ''}`} data-testid="bet-text">
              {textOnLeg ? (
                <Cell bare flow={flow} kind="text" field="selection" sport={leg0?.sport} game={leg0?.game} value={leg0?.selection ?? ''} display={text} label="Bet" extraClass={TEXT} onSave={(v) => saveLeg(0, { selection: v })} />
              ) : (
                <Cell bare flow={flow} kind="text" field="betText" value={b.betText} display={text} label="Bet" extraClass={TEXT} empty="(no text)" onSave={(v) => save({ betText: v })} />
              )}
              {soloLeg && <HadNote leg={soloLeg} />}
              {soloLeg && <Actual leg={soloLeg} at={{ bet: b.id, i: 0 }} />}
              <SpotChip spot={rowSpot} />
              {!indent && b.splitFrom && (twin ? <HalvesChip /> : <PartChip bets={[b]} />)}
              {!indent && twice.twins([b]) && <TwiceChip />}
              {!nested && <CancelledChip bets={[b]} />}
              {b.noBrainer && !nested && <NoBrainerMarks bets={[b]} />}
              {/* BT-221: a plain rung's is on its header line */}
              {!link?.under && <AgainChip bets={[b]} />}
              {!link?.under && <SwingRank bets={[b]} />}
              <ConfidenceMark bet={b} />
              {!nested && <OccasionChips tags={occasionTags(b)} />}
              <MissionMark bets={[b]} />
              {pending && b.bankOnWin && !b.rolloverId && !b.dutchId && <BankOnWinMark bet={b} />}
              {chip && <LabelChip label={chip} bets={[b]} link={b.labelLink} why={whyText(b.label, b.labelReasons, b.labelWhy)} injury={b.labelInjury} />}
              {/* BT-52: a dutch split or a chain's bet has its own notes, opened by hand (the switch opens its row's) */}
              {shot ? shot.marks : <DescriptionMark rowKey={key} bets={[b]} control={desc} byHand={nested || !!link} />}
              <WouldaChip bet={b} fmt={inUnits} />
              {b.toLadder && (
                <span className="ml-1.5 whitespace-nowrap rounded bg-indigo-500/15 px-1 align-[1px] text-[10px] font-bold leading-4 text-indigo-200" title={`${formatMoney(b.toLadder.amount, profitMoney(b.money))} of what this ${b.dutchId ? 'split' : 'bet'} ${b.dutchId ? 'paid' : 'won'} went to a ladder: it counts there, not in ${b.dutchId ? 'the dutch' : 'this bet'}`} data-testid="to-ladder">
                  → ladder
                </span>
              )}
              {!shot && (link || b.banked) && !b.ladder && <TierChip odds={b.dutchId && (!link || link.index === 0) ? firstFactor(b, allBets) : b.odds} banked={b.banked && (link ? link.index === link.chain.length - 1 : rollover.chainOf(b).length === 1)} />}
            </div>
          </div>
          {hadOpen != null && soloLeg && <HadEditor leg={soloLeg} onSave={(is) => saveHad(0, is)} onClose={() => setHadOpen(null)} />}
          <SubLine
            parts={[
              // a dutch's marks are on its own row: a split has its game's board only (BT-242)
              gamePart([b], names, gameMarks(split ? [] : linksForBets(gameLinks, [b]), [b], nba.schedule, nba.teams, findMatch).filter((m) => !split || m.site === 'gameboard')),
              solo
                ? leg0?.sport && { text: leg0.sport, node: <Cell bare inline kind="text" field="sport" value={leg0.sport} label="Sport" onSave={(v) => saveLeg(0, { sport: v })} /> }
                : (() => {
                    const sports = [...new Set(b.legs.map((l) => l.sport).filter(Boolean))].join(', ');
                    return sports && { text: sports, node: sports };
                  })(),
              solo ? leg0?.market && !nested && { text: leg0.market, node: <Cell bare inline kind="text" field="market" sport={leg0.sport} game={leg0.game} value={leg0.market} label="Market" onSave={(v) => saveLeg(0, { market: v })} /> } : marketsPart(legMarkets(b.legs)),
              (!nested || b.book !== split.book) && { text: b.book, node: <span data-testid="book"><Cell bare inline kind="text" field="book" value={b.book} label="Book" empty="no book" onSave={(v) => save({ book: v })} /></span> },
              // BT-271: its game's day, always, before the start
              {
                text: formatGameDay(gameDay),
                node: (
                  <span className="whitespace-nowrap" data-testid="game-date">
                    <Cell bare inline kind="date" value={formatDate(b.gameDate)} display={formatGameDay(gameDay)} label="Game date" onSave={(v) => save({ gameDate: parseDateInput(v) ?? b.gameDate })} />
                  </span>
                ),
              },
              startPart(start),
              !!times && { text: `${formatOdds(b.odds / times, 2)} × ${formatOdds(times, 2)}`, node: <span><Odds text={formatOdds(b.odds / times, 2)} hint="Its own odds" /> × <Odds text={formatOdds(times, 2)} hint="The single legs of the rung" /></span> },
              combo && indent && !link?.head && !singles.length && {
                text: `Combo ×${b.legs.length}`,
                node: (
                  <span data-testid="type">
                    <Cell bare inline kind="select" options={['solo', 'combination']} labels={{ solo: 'Solo', combination: 'Combo' }} display={`Combo ×${b.legs.length}`} extraClass="text-zinc-300" value={b.type} label="Type" onSave={setType} />
                  </span>
                ),
              },
              !(nested && split.situation === b.situation) && { text: b.situation === 'live' ? 'LIVE' : 'PRE', node: <SituationTag bets={[b]} situation={b.situation} /> },
              // BT-94: the part of the game, never inside the bet text
              partOf(b),
              resultLinePart(betResultLine(b)),
            ]}
          />
          {soloLeg && <Extras row leg={soloLeg} at={{ bet: b.id, i: 0 }} />}
          {!shot && was && <SplitWas text={`Split shot ${was}`} />}
          {shot && (
            <div className="text-[12px] leading-5 text-sky-300 [overflow-wrap:anywhere]" data-testid={shot.lineId}>
              {shot.line}
            </div>
          )}
          <CoverLine text={cover.line(b)} />
          {link?.ladder && !singles.length && <RungBar bet={b} />}
          {losses.length > 0 && <LossLine entries={losses} />}
          {annotating === key && <Annotator kind="bet" bet={b} group={group} onClose={() => annotate(null)} />}
          {shot?.editor}
        </td>
        <Cell kind="number" testId="stake" value={String(b.stake)} display={<StakeText b={b} twin={twin} />} extraClass={MONEY_TEXT[b.money] || undefined} title={[b.money !== 'real' ? MONEY_TITLE[b.money] : '', returns].filter(Boolean).join(' · ') || undefined} label="Stake" onSave={(v) => save(stakeFromCell(v, b))} right />
        <Cell kind="odds" testId="odds" value={formatOdds(b.odds)} {...(isEstimated(b) ? { display: <EstimatedOdds bet={b} />, title: `Estimated: ${formatOdds(b.fullOdds!, 2)} with the void leg taken off. Double click to type what the book pays` } : {})} label="Odds" onSave={(v) => save({ odds: oddsFromText(v) ?? b.odds })} right />
        <td className={NUM} data-testid="profit" data-col="profit">
          <ProfitText value={ownProfit(b)} pending={pending} money={profitMoney(b.money)} unitSize={b.unitSize} twin={twin && { value: ownProfit(twin), units: unitsOf(twin, ownProfit(twin)) }} />
          <StakeUnder>
            <StakeText b={b} twin={twin} />
          </StakeUnder>
          <SwingLine bets={[b]} twin={twin && [twin]} />
        </td>
        <td className={CELL} data-col="result">
          <ResultCell bet={mine} lives={!!link?.head && !!link.goesOn} fmt={inUnits} title={hits ? missesTitle(hits) : undefined} onPick={(r) => settle.settleBet(b, r, null, group)} onWouldHave={(w) => {
            select(rowId);
            settle.wouldHave(b, w);
          }} />
          {/* BT-104: inside the fixed-width result column, so no column moves */}
          {lead && <LeadChip text={lead.chip} title={lead.hint} className="ml-1 align-middle" />}
          {overtime && <OvertimeChip mark={overtime} className="ml-1 align-middle" />}
        </td>
        <td className={ACTIONS}>
          {settle.cashoutFor === b.id ? (
            <CashoutBox bet={b} onDone={(a) => settle.settleBet(b, 'cash-out', a, group)} onClose={settle.cancelCashout} />
          ) : nested ? (
            <span className={BUTTONS}>
              {pending && <CashoutButton onClick={() => settle.startCashout(b.id)} />}
              <span className={HOVER_ONLY} data-testid="row-actions">
                {bankable && (
                  <button
                    className="rounded px-1.5 py-0.5 text-xs font-semibold text-sky-300 hover:bg-sky-600/30"
                    title="Bank for rollover: this split's payout starts a shot"
                    onClick={(e) => {
                      e.stopPropagation();
                      rollover.bank(b);
                    }}
                    data-testid="bank"
                  >
                    Bank
                  </button>
                )}
                <AnnotateButton onClick={annotateHere} />
                {ppBatch && (
                  <IconButton label="Open the PP batch" onClick={openBatch}>
                    PP
                  </IconButton>
                )}
                {/* BT-100: one split is edited on its own; the dutch's top line follows from its bets */}
                <IconButton label="Edit" onClick={() => openEdit(b)}>
                  ✎
                </IconButton>
              </span>
              <RowMenu
                bare
                label="Split actions"
                onPoint={() => select(rowId, true)}
                items={[
                  ...settleItems(b, settle, group),
                  ...(bankable ? [{ label: 'Bank for rollover', icon: '⤴', onClick: () => rollover.bank(b) }] : []),
                  { label: 'Label / result', icon: '#', onClick: annotateHere },
                  ...(solo ? hadItem(b, soloLeg, () => setHadOpen(0)) : []),
                  ...(ppBatch ? [{ label: 'Open the PP batch', icon: '↗', onClick: openBatch }] : []),
                  { label: 'Edit', icon: '✎', onClick: () => openEdit(b) },
                  ...pickItems([b], mineLegs),
                  ...watchItems([b]),
                ]}
              />
            </span>
          ) : (
            (
              <span className={BUTTONS}>
                {/* BT-18 / BT-23: W / L / V always on unsettled bets (a settled one changes from its result pill) */}
                {mine.result === 'pending' &&
                  QUICK_RESULTS.map(({ r, key: k, cls }) => (
                    <button key={r} className={`rounded px-1.5 py-0.5 text-xs font-semibold ${cls}`} title={RESULT_LABEL[r]} aria-label={`Mark ${RESULT_LABEL[r]}`} onClick={() => settle.settleBet(b, r, null, group)}>
                      {k}
                    </button>
                  ))}
                {pending && <CashoutButton onClick={() => settle.startCashout(b.id)} />}
                {shot?.addLeg && (
                  <button
                    className="whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-semibold text-sky-300 hover:bg-sky-600/30"
                    title="Add the next bet with the banked payout"
                    onClick={(e) => {
                      e.stopPropagation();
                      select(rowId);
                      shot.addLeg!();
                    }}
                    data-testid="add-leg"
                  >
                    + Leg
                  </button>
                )}
                <span className={HOVER_ONLY} data-testid="row-actions">
                  {bankable && (
                    <button
                      className="rounded px-1.5 py-0.5 text-xs font-semibold text-sky-300 hover:bg-sky-600/30"
                      title="Bank for rollover: keep the payout for a later bet"
                      onClick={(e) => {
                        e.stopPropagation();
                        rollover.bank(b);
                      }}
                      data-testid="bank"
                    >
                      Bank
                    </button>
                  )}
                  {cover.can(b) && (
                    <span className="order-last basis-full">
                      <button
                        className="whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-semibold text-teal-300 hover:bg-teal-600/30"
                        title="Cover from banked: what this cash-out is short of its stake comes off a banked win"
                        onClick={(e) => {
                          e.stopPropagation();
                          cover.open(b);
                        }}
                        data-testid="cover"
                      >
                        Cover from banked
                      </button>
                    </span>
                  )}
                  {startable && (
                    <button
                      className="whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-600/30"
                      title="Start a ladder: this win is rung 1, its whole payout goes on the next rung"
                      onClick={(e) => {
                        e.stopPropagation();
                        rollover.startLadder(b);
                      }}
                      data-testid="start-ladder"
                    >
                      Start ladder
                    </button>
                  )}
                  {shot?.winButton}
                  <NoBrainerButton bets={[b]} />
                  <AnnotateButton onClick={annotateHere} />
                  <RambleLink href={rambleBetUrl(b.id)} />
                  <IconButton label="Edit" onClick={() => openEdit(b)}>
                    ✎
                  </IconButton>
                  <RowMenu
                    label={shot ? 'More rollover actions' : 'More actions'}
                    onPoint={() => select(rowId, true)}
                    items={[
                      ...settleItems(mine, settle, group),
                      ...(shot?.menu.filter((m) => !m.danger) ?? []),
                      ...(bankable && !shot ? [{ label: 'Bank for rollover', icon: '⤴', onClick: () => rollover.bank(b) }] : []),
                      ...cover.items(b),
                      ...(b.rolloverId && !nested ? [{ label: `Remove from ${link?.ladder ? 'ladder' : 'rollover'}`, icon: '⤓', onClick: () => rollover.detach(b) }] : []),
                      ...(solo ? hadItem(b, soloLeg, () => setHadOpen(0)) : []),
                      ...(ppBatch ? [{ label: 'Open the PP batch', icon: '↗', onClick: openBatch }] : []),
                      { label: 'Duplicate', icon: '⧉', onClick: () => openNew(duplicateForm(b)) },
                      ...(!indent && !shot ? twinItem([b], rowId) : []),
                      ...pickItems([b], mineLegs),
                      ...watchItems([b]),
                      ...(!nested && !link && canBeRungOne(b) ? [{ label: 'Start ladder', icon: '⇈', onClick: () => rollover.startLadder(b) }] : []),
                      {
                        label: 'Delete',
                        icon: '🗑',
                        danger: true,
                        onClick: () => {
                          if (twice.twins([b])) return void twice.remove('Delete', [b], ([x]) => remove(x!.id));
                          if (window.confirm(`Delete this bet (${formatMoney(b.stake, b.money)} @${formatOdds(b.odds)} ${text})?${halfGoes(twin)} Ctrl+Z undoes it.`)) void remove(b.id);
                        },
                      },
                      ...(shot?.menu.filter((m) => m.danger) ?? []),
                    ]}
                  />
                </span>
              </span>
            )
          )}
        </td>
      </tr>
      {(nested || !!link) && desc.isOpen(key, [b], true) && <DescriptionRow rowKey={key} bets={[b]} cols={COLS} control={desc} />}
      {expanded && combo && b.legs.length === 0 && (
        <tr className="border-b border-zinc-900 text-xs" data-testid="no-legs">
          <td />
          <td colSpan={COLS - 1} className="px-2 py-1.5 text-zinc-500">
            No legs entered.{' '}
            <button className="text-emerald-400 hover:underline" onClick={() => openEdit(b)}>
              ✎ Add legs
            </button>
          </td>
        </tr>
      )}
      {expanded &&
        b.legs.map((l, i) => {
          if (singles.length && !ownLegs.has(i)) return null;
          const lt = resultTone(l.result);
          const legLost = l.result === 'lost' || l.result === 'half-lost';
          // BT-170, BT-242: the leg's game on the whiteboard (its name stays the box that is edited)
          const board = boardMark(l, b.gameDate, nba.schedule, nba.teams, findMatch);
          const legLead = leadOf(b, i);
          return (
            <tr key={l.id} className={`group ${ROW} text-xs`} data-no-brainer={(combo && l.noBrainer && !nested) || undefined} data-testid="leg-row" data-leg-of={b.id} data-lost={legLost || undefined} data-tone={lt}>
              <td className={`relative px-1 ${TONE_EDGE[lt]}`}>
                <Connector last={i === b.legs.length - 1 && !singles.length && (nested ? split.last : link ? link.last : true)} />
              </td>
              <td className={`${CELL} ${indent ? 'pl-9' : 'pl-5'}`}>
                <div className="flex items-start gap-1.5">
                  <span className="mt-px shrink-0 text-[10px] leading-4 text-zinc-500">Leg {i + 1}</span>
                  <div className="min-w-0 flex-1 [overflow-wrap:anywhere]" data-testid="bet-text">
                    <Cell bare flow={!!l.actual || l.had != null || !!l.scoreIn || !!board} kind="text" field="selection" sport={l.sport} game={l.game} value={l.selection} display={tidyText(l.selection, names)} label={`Leg ${i + 1} selection`} extraClass="text-zinc-200" onSave={(v) => saveLeg(i, { selection: v })} />
                    <HadNote leg={l} />
                    <Actual leg={l} at={{ bet: b.id, i }} />
                    {board && <GameLinkMarks links={[board]} />}
                    {!rowSpot && !groupSpot && <SpotChip spot={l.spot} />}
                    {combo && l.noBrainer && !nested && <NoBrainerMarks leg={l} />}
                  </div>
                </div>
                {hadOpen === i && <HadEditor leg={l} onSave={(is) => saveHad(i, is)} onClose={() => setHadOpen(null)} />}
                <SubLine
                  parts={[
                    { text: displayGame(l.game, l.sport, names), node: <><Cell bare inline kind="text" field="game" sport={l.sport} value={l.game} display={displayGame(l.game, l.sport, names)} empty="no game" label={`Leg ${i + 1} game`} onSave={(v) => saveLeg(i, { game: v })} /><WatchedMark bets={[b]} leg={l} /></> },
                    { text: l.sport, node: <Cell bare inline kind="text" field="sport" value={l.sport} empty="sport" label={`Leg ${i + 1} sport`} onSave={(v) => saveLeg(i, { sport: v })} /> },
                    { text: l.market, node: <Cell bare inline kind="text" field="market" sport={l.sport} game={l.game} value={l.market} empty="market" label={`Leg ${i + 1} market`} onSave={(v) => saveLeg(i, { market: v })} /> },
                    partOf(l),
                  ]}
                />
                <Extras row leg={l} at={{ bet: b.id, i }} />
              </td>
              <td />
              <Cell kind="odds" value={formatOdds(l.odds)} label={`Leg ${i + 1} odds`} onSave={(v) => saveLeg(i, { odds: v.trim() ? (oddsFromText(v) ?? l.odds) : null })} right />
              <td />
              <td className={CELL} data-col="result">
                <LegResult leg={l} bet={b} n={i + 1} onPick={(r) => settle.settleLeg(group, b, i, r)} />
                {legLead && <LeadChip text={legLead.chip} title={legLead.hint} className="ml-1 align-middle" />}
                {l.overtime && <OvertimeChip mark={l.overtime} className="ml-1 align-middle" />}
              </td>
              {/* a dutch is marked as a whole, on its own row */}
              <td className={ACTIONS}>
                {combo && !nested && (
                  <span className={HOVER_ONLY} data-testid="row-actions">
                    <LegNoBrainerButton bet={b} index={i} />
                  </span>
                )}
                <RowMenu
                  bare
                  label={`Leg ${i + 1} actions`}
                  onPoint={() => select(rowId, true)}
                  items={[
                    ...legItems(l, b, (r) => settle.settleLeg(group, b, i, r)),
                    ...(combo ? leadItem(b, i, () => settle.settleLead(group, b, i)) : []),
                    ...hadItem(l, l, () => setHadOpen(i)),
                    ...(combo && !nested ? [{ label: l.noBrainer ? 'Remove no brainer' : 'Mark no brainer', icon: '★', onClick: () => toggleLegNB(b, i) }] : []),
                    { label: 'Edit bet', icon: '✎', onClick: () => openEdit(b) },
                    ...pickItems(group.some((x) => x.id === b.id) ? group : [b], [l]),
                    ...watchItems([b], l),
                  ]}
                />
              </td>
            </tr>
          );
        })}
    </>
  );
}

/** BT-35: a ladder's goal: a number of rungs or a target amount (either can be empty). Enter saves, Esc closes. */
function GoalEditor({ goal, money, onSave, onClose }: { goal: { goalRungs: number | null; goalAmount: number | null }; money: Money; onSave(g: { goalRungs: number | null; goalAmount: number | null }): void; onClose(): void }) {
  const { units } = useApp();
  const [amount, setAmount] = useState(goal.goalAmount == null ? '' : String(goal.goalAmount));
  return (
    <form
      className="mt-1 flex flex-wrap items-center gap-2 text-xs"
      data-testid="goal-editor"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const g = readGoal(amount, money, units.unitSizes);
        if (!g.ok || (g.amount == null && goal.goalAmount == null)) return;
        onSave({ goalRungs: null, goalAmount: g.amount });
      }}
    >
      <span className="text-zinc-400">Goal:</span>
      <GoalBox autoFocus className="field py-0.5 text-xs" money={money} value={amount} onChange={setAmount} />
      <button type="submit" className="btn py-0.5 text-xs">
        Save goal
      </button>
      {(goal.goalRungs != null || goal.goalAmount != null) && (
        <button type="button" className="py-0.5 text-zinc-400 hover:text-white" onClick={() => onSave({ goalRungs: null, goalAmount: null })}>
          Remove goal
        </button>
      )}
    </form>
  );
}

/** BT-34: "C", blue, after W / L / V: opens the cash-out box on this bet. */
function CashoutButton({ onClick }: { onClick(): void }) {
  return (
    <button
      className="rounded px-1.5 py-0.5 text-xs font-bold text-blue-500 hover:bg-blue-600/40 hover:text-blue-300"
      title="Cash-out"
      aria-label="Mark Cash-out"
      data-testid="cashout-button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      C
    </button>
  );
}

/**
 * C (or the C button, or Cash-out on the result pill): the money returned or a percentage of the full payout, typed in
 * place (BT-34). The line under it shows both values and the profit. Enter saves, Esc closes (BT-26).
 */
export function CashoutBox({ bet, onDone, onClose }: { bet: Bet; onDone(amount: number): void; onClose(): void }) {
  const [text, setText] = useState('');
  const [mode, setMode] = useCashoutMode();
  const box = useRef<HTMLFormElement>(null);
  // BT-38: "1,45u" in units of the bet's own unit size (else the current one of its money type)
  const { units } = useApp();
  const unitSize = bet.unitSize ?? units.unitSizes[bet.money];
  const read = readCashout(text, mode, bet.stake, bet.odds, unitSize);
  const noUnit = !read && /\du$/i.test(text.trim()) && !unitSize;
  const shownMode: CashoutMode = text.trim().endsWith('%') ? 'percent' : mode;
  const sym = MONEY_SYMBOL[bet.money];
  return (
    <form
      ref={box}
      className="flex flex-col items-end gap-0.5 whitespace-normal"
      data-testid="cashout-box"
      onClick={(e) => e.stopPropagation()}
      onSubmit={(e) => {
        e.preventDefault();
        if (read) onDone(read.amount);
      }}
      onBlur={(e) => {
        if (!box.current?.contains(e.relatedTarget as Node | null)) onClose();
      }}
    >
      <span className="inline-flex items-center gap-1">
        <input
          autoFocus
          className="field w-36 py-0.5 text-xs"
          placeholder={shownMode === 'percent' ? '% of full payout' : `Cash-out ${sym} returned`}
          aria-label="Cash-out amount"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              onClose();
            }
          }}
        />
        <span role="radiogroup" aria-label="Cash-out typed as" className="inline-flex rounded border border-zinc-700 text-[11px]">
          {(['amount', 'percent'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={shownMode === m}
              className={`px-1.5 py-0.5 ${shownMode === m ? 'bg-blue-500/25 text-blue-200' : 'text-zinc-400 hover:text-white'}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setMode(m);
                // the sign and the toggle say the same thing: drop a "%" that now contradicts it
                if (m === 'amount') setText((t) => t.replace(/\s*%\s*$/, ''));
              }}
            >
              {m === 'amount' ? sym : '%'}
            </button>
          ))}
        </span>
      </span>
      {noUnit && (
        <span className="max-w-[224px] text-right text-[11px] leading-4 text-amber-300" data-testid="cashout-preview">
          No unit size for {sym}: set it on the Bankroll page
        </span>
      )}
      {read && (
        <span className="max-w-[224px] text-right text-[11px] leading-4 text-zinc-400" data-testid="cashout-preview">
          {cashoutLine(read, bet.money)} · profit <span className={read.profit > 0 ? 'text-emerald-400' : read.profit < 0 ? 'text-red-400' : 'text-zinc-300'}>{formatMoney(read.profit, bet.money, true)}</span>
        </span>
      )}
    </form>
  );
}

/** BT-105: opens SelfChat's Bets chat on this bet, dutch or game, in a new tab (bettracker never reads the messages). */
function RambleLink({ href }: { href: string }) {
  return (
    <a className="rounded px-1.5 py-0.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-white" href={href} target="_blank" rel="noopener noreferrer" title="Ramble about it in SelfChat" aria-label="Ramble" data-testid="ramble" onClick={(e) => e.stopPropagation()}>
      💬
    </a>
  );
}

function IconButton({ label, onClick, children }: { label: string; onClick(): void; children: ReactNode }) {
  return (
    <button className="rounded px-1.5 py-0.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-white" title={label} aria-label={label} onClick={onClick}>
      {children}
    </button>
  );
}

/** A void leg's price was taken off the total by the app: the book's own can be typed over it. */
function EstimatedOdds({ bet }: { bet: Bet }) {
  return (
    <>
      {formatOdds(bet.odds)}
      <span className="block text-[10px] font-normal leading-3 text-amber-300" data-testid="odds-estimated">
        estimated
      </span>
    </>
  );
}

const LEG_KEYS: { r: Result; key: string; cls: string }[] = [...QUICK_RESULTS, { r: 'pending', key: '?', cls: 'hover:bg-zinc-600/40 text-zinc-400' }];

/**
 * BT-28: a leg's result. Pending on a pending bet: W / L / V buttons. Pending on a settled bet: "?" (not known which
 * leg lost) with W / L. Settled: its result; a click brings the buttons back to change it (? = back to pending).
 */
function LegResult({ leg, bet, n, onPick }: { leg: Leg; bet: Bet; n: number; onPick(r: Result): void }) {
  const [editing, setEditing] = useState(false);
  const unknown = leg.result === 'pending' && bet.result !== 'pending';
  const keys = editing ? LEG_KEYS.filter((k) => k.r !== leg.result) : leg.result !== 'pending' ? [] : unknown ? QUICK_RESULTS.filter((k) => k.r !== 'void') : QUICK_RESULTS;
  const pick = (r: Result) => {
    setEditing(false);
    onPick(r);
  };
  const buttons = keys.map(({ r, key: k, cls }) => (
    <button
      key={r}
      className={`rounded px-1.5 py-0.5 text-xs font-semibold ${cls}`}
      title={`Leg ${n}: ${RESULT_LABEL[r]}`}
      aria-label={`Mark leg ${n} ${RESULT_LABEL[r]}`}
      onClick={(e) => {
        e.stopPropagation();
        pick(r);
      }}
    >
      {k}
    </button>
  ));
  return (
    <span className="inline-flex items-center gap-0.5 whitespace-nowrap" data-testid="leg-result" data-result={leg.result} data-unknown={unknown || undefined} onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}>
      {unknown && !editing && (
        <span className="px-1 text-xs font-semibold text-zinc-400" title="Not known which leg lost: click the one that did">
          ?
        </span>
      )}
      {leg.result !== 'pending' && !editing ? (
        <button className={`rounded px-1 py-0.5 text-xs font-medium ${TONE_TEXT[resultTone(leg.result)]} hover:bg-zinc-800`} title="Click to change" aria-label={`Leg ${n} result: ${RESULT_LABEL[leg.result]}`} onClick={(e) => { e.stopPropagation(); setEditing(true); }}>
          {RESULT_LABEL[leg.result]}
        </button>
      ) : (
        buttons
      )}
    </span>
  );
}

function ResultCell({ bet, lives = false, onPick, title, onWouldHave, fmt }: { bet: Bet; /** BT-239: a rung of a ladder that goes on: won, it says "Lives". */ lives?: boolean; onPick(r: Result): void; title?: string; onWouldHave?(w: WouldHave): void; fmt?: (n: number) => string }) {
  const [editing, setEditing] = useState(false);
  if (editing)
    return (
      <select
        autoFocus
        className="field py-0.5 text-xs"
        aria-label="Result"
        defaultValue={bet.result}
        onBlur={() => setEditing(false)}
        onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}
        onChange={(e) => {
          setEditing(false);
          onPick(e.target.value as Result);
        }}
      >
        {RESULTS.map((r) => (
          <option key={r} value={r}>
            {RESULT_LABEL[r]}
          </option>
        ))}
      </select>
    );
  // BT-34: a cash-out shows the amount returned and its share of the full payout, on the pill and in its tooltip
  const cashout = bet.result === 'cash-out' && bet.cashout != null ? cashoutLabel(bet.cashout, bet.stake, bet.odds, bet.money, fmt) : '';
  if (cashout) {
    const amount = cashout.slice(cashout.indexOf(' · ') + 3);
    // BT-37: the pill keeps its size, W / L sit beside it. BT-51: while no would-have is set they stay on screen (in
    // the space the hover ones used, so nothing moves); once answered they show on hover only, to change or clear it.
    const open = !bet.wouldHave;
    return (
      <span className="group/co relative inline-block">
        <button
          className={`relative rounded-xl px-2 py-0.5 text-left text-xs font-medium leading-4 ${TONE_BADGE[betTone(bet)]}`}
          onClick={() => setEditing(true)}
          title={[cashout, title, 'click to change'].filter(Boolean).join(' · ')}
          data-testid="result"
        >
          <span className="block whitespace-nowrap">{betResultLabel(bet)}</span>
          <span className="block text-[10px] font-normal tabular-nums slim:whitespace-normal" data-testid="cashout-amount">
            {amount}
          </span>
        </button>
        {onWouldHave && (
          <span className={`absolute left-full top-1/2 z-10 flex -translate-y-1/2 gap-px pl-0.5 ${open ? '' : 'invisible group-hover/co:visible'}`} title={open ? 'W / L: what would have happened' : undefined} data-testid="woulda-keys" data-open={open || undefined}>
            {(['won', 'lost'] as const).map((w) => (
              <button
                key={w}
                className={`rounded px-0.5 text-[10px] font-bold leading-4 hover:bg-zinc-800 ${bet.wouldHave === w ? 'text-zinc-200' : 'text-zinc-500'}`}
                title={bet.wouldHave === w ? `Clear "woulda ${w}" (${w === 'won' ? 'W' : 'L'})` : `Woulda ${w} (${w === 'won' ? 'W' : 'L'})`}
                aria-label={`Woulda ${w}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onWouldHave(w);
                }}
              >
                {w === 'won' ? 'W' : 'L'}
              </button>
            ))}
          </span>
        )}
      </span>
    );
  }
  return (
    <button
      className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${TONE_BADGE[betTone(bet)]}`}
      onClick={() => setEditing(true)}
      title={[title, 'click to change'].filter(Boolean).join(' · ')}
      data-testid="result"
    >
      {rungWord(RESULT_LABEL[bet.result], bet.result === 'won', lives)}
    </button>
  );
}

type CellProps = {
  value: string;
  label: string;
  onSave(v: string): unknown;
  display?: ReactNode;
  right?: boolean;
  /** Render without its own <td> (inside the Bet cell). */
  bare?: boolean;
  /** Inline, inside the muted line. */
  inline?: boolean;
  /** Inline in the bet text line, so an actual or a label chip can follow on the same line (BT-27). */
  flow?: boolean;
  /** Muted text shown when there is no value (default "-"). */
  empty?: string;
  /** Extra classes and tooltip on the shown value (H$ stakes, BT-14). */
  extraClass?: string;
  title?: string;
  /** The <td>'s test id and data-col (stake, odds). */
  testId?: string;
} & (
  | { kind: 'text'; field: Field; sport?: string; game?: string }
  | { kind: 'number' }
  | { kind: 'odds' }
  | { kind: 'date' }
  | { kind: 'select'; options: string[]; labels?: Record<string, string> }
);

/**
 * A cell that turns into an input on a double click (BT-25 / BT-26: a single click selects the row), or Enter when
 * focused. Enter or blur saves, Esc cancels.
 */
function Cell(props: CellProps) {
  const { suggestFor, listFor } = useApp();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(props.value);
  const done = useRef(false);
  const start = () => {
    if (editing) return;
    done.current = false;
    setDraft(props.value);
    setEditing(true);
  };
  const commit = () => {
    if (done.current) return;
    done.current = true;
    setEditing(false);
    if (draft.trim() !== props.value.trim()) void props.onSave(draft.trim());
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      commit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      done.current = true;
      setEditing(false);
    }
  };
  const td = `px-2 py-1.5 align-top ${props.right ? 'whitespace-nowrap text-right tabular-nums' : ''}`;
  const wrap = (inner: ReactNode) =>
    props.bare ? (
      inner
    ) : (
      <td className={td} data-testid={props.testId} data-col={props.testId}>
        {inner}
      </td>
    );
  if (!editing) {
    const shown = props.display ?? (props.kind === 'select' ? (props.labels?.[props.value] ?? capitalize(props.value)) : props.value);
    return wrap(
      <span
        role="button"
        tabIndex={0}
        aria-label={`Edit ${props.label}`}
        title={props.title ?? 'Double click to edit'}
        {...(props.kind === 'odds' ? oddsTip(props.value, props.title) : {})}
        className={`${props.inline ? '-mx-1 inline px-1' : props.flow ? 'inline' : props.right ? '-mr-1 block pr-1' : 'block'} min-h-4 cursor-text rounded hover:bg-zinc-800 ${props.bare || props.extraClass ? '' : 'text-zinc-200'} ${props.extraClass ?? ''}`}
        onDoubleClick={start}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            start();
          }
        }}
      >
        {shown || <span className={props.empty ? 'font-normal text-zinc-600' : 'text-zinc-700'}>{props.empty ?? '-'}</span>}
      </span>,
    );
  }
  const cls = 'field py-0.5 text-sm font-normal';
  return wrap(
    <span className={props.inline ? 'inline-block w-48 align-middle' : 'block'} onClick={(e) => e.stopPropagation()}>
      {props.kind === 'text' ? (
        <Autocomplete autoFocus className={`${cls} w-full`} value={draft} onChange={setDraft} openList={props.field === 'book' ? () => listFor('book') : undefined} getSuggestions={(q) => suggestFor(props.field, q, props.sport, props.game)} onBlur={commit} onKeyDown={keys} aria-label={props.label} />
      ) : props.kind === 'select' ? (
        <select
          autoFocus
          className={cls}
          value={draft}
          aria-label={props.label}
          onChange={(e) => {
            setEditing(false);
            if (e.target.value !== props.value) void props.onSave(e.target.value);
          }}
          onBlur={() => setEditing(false)}
          onKeyDown={keys}
        >
          {props.options.map((o) => (
            <option key={o} value={o}>
              {props.labels?.[o] ?? capitalize(o)}
            </option>
          ))}
        </select>
      ) : props.kind === 'odds' ? (
        <OddsInput autoFocus className={`${cls} w-full min-w-0`} value={draft} onChange={setDraft} onBlur={commit} onKeyDown={keys} aria-label={props.label} />
      ) : props.kind === 'date' ? (
        <DateField autoFocus small value={draft} onChange={setDraft} onBlur={commit} onKeyDown={keys} aria-label={props.label} />
      ) : (
        <input autoFocus className={`${cls} w-full min-w-0`} value={draft} inputMode={props.kind === 'number' ? 'decimal' : undefined} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={keys} aria-label={props.label} />
      )}
    </span>,
  );
}

/** BT-84: the dutch name's editor: Enter or leaving saves (empty = back to the automatic name), Esc cancels. */
function DutchNameInput({ value, onDone }: { value: string; onDone(v: string | null): void }) {
  const [draft, setDraft] = useState(value);
  const done = useRef(false);
  const finish = (v: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(v);
  };
  return (
    <input
      autoFocus
      className="field w-full min-w-0 py-0.5 text-sm font-normal"
      aria-label="Dutch name"
      value={draft}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => finish(draft)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== 'Escape') return;
        e.preventDefault();
        e.stopPropagation();
        finish(e.key === 'Enter' ? draft : null);
      }}
    />
  );
}

const RESULT_ICON: Partial<Record<Result, string>> = { won: '✓', lost: '✕', void: '○', 'cash-out': 'C', 'half-won': '½', 'half-lost': '½', pending: '?' };

/** BT-154: a pending bet settled from its menu, by the same code as its buttons. */
export const settleItems = (b: Bet, settle: Settler, group: Bet[]): MenuItem[] => [
  ...(b.result !== 'pending'
    ? []
    : (['won', 'lost', 'void', 'cash-out', 'half-won', 'half-lost'] as const).map((r) => ({
        label: RESULT_LABEL[r],
        icon: RESULT_ICON[r]!,
        settle: true,
        onClick: () => (r === 'cash-out' ? settle.startCashout(b.id) : settle.settleBet(b, r, null, group)),
      }))),
  ...(b.type === 'solo' ? leadItem(b, 0, () => settle.settleLead(group, b, 0)) : []),
];

/** BT-256: "Won by 20+ lead", on a pregame moneyline only. */
const leadItem = (b: Bet, i: number, onClick: () => void): MenuItem[] => {
  const rule = canWinByLead(b, i);
  return rule ? [{ label: rule.menu, icon: '✓', settle: true, onClick }] : [];
};

/** BT-154: the same for a dutch: which of its splits won (each by name while they are few; the "Pick W…" button takes any set). */
function dutchSettleItems(dutchId: string, bets: Bet[], settle: Settler): MenuItem[] {
  const pending = bets.filter((b) => b.result === 'pending');
  if (!pending.length) return [];
  const item = (label: string, r: Result, action: DutchRowAction): MenuItem => ({ label, icon: RESULT_ICON[r]!, settle: true, onClick: () => settle.settleDutch(dutchId, bets, action) });
  return [
    ...(pending.length >= 2 && pending.length <= 4 ? pending.map((b, i) => item(`Only ${betLabel(b)} won`, 'won', [i])) : []),
    item('All won', 'won', 'all'),
    item('None won', 'lost', 'none'),
    ...('name' in sharedLegOf(dutchQueue(dutchId, bets)[0]) ? [item('Shared leg lost', 'lost', 'shared')] : []),
    item('Void all', 'void', 'void'),
  ];
}

/** BT-154: a leg's results, the ones its own buttons offer (LegResult). */
const legItems = (leg: Leg, bet: Bet, onPick: (r: Result) => void): MenuItem[] =>
  (['won', 'lost', 'void', 'pending'] as const)
    .filter((r) => r !== leg.result && !(r === 'void' && leg.result === 'pending' && bet.result !== 'pending'))
    .map((r) => ({ label: r === 'pending' ? 'Not settled' : RESULT_LABEL[r], icon: RESULT_ICON[r]!, settle: true, onClick: () => onPick(r) }));

const capitalize = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
