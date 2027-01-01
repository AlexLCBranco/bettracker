'use client';

// BT-27: the label chip, the line of losing legs, and the small inline editor (T, or "+ label / result") that sets a
// bet's label and what actually happened on each leg. Enter saves, Esc closes without saving.

import { forwardRef, useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { distinctLegs, knownLegResults, parseSoloLine, planActuals, soloLine, soloSettle, type LegEdit, type LossEntry } from '@/lib/actuals';
import { dutchLabel, groupLink, planDutchLabel, planRolloverLabel, rolloverLabel } from '@/lib/dutchNotes';
import { withRungResults } from '@/lib/settle';
import { joinLabelLink, splitLabelLink } from '@/lib/labelLink';
import { labelContext, normalize } from '@/lib/autocomplete';
import { RESULT_LABEL, type Bet, type LabelInjury, type Leg, type Result } from '@/lib/types';
import { isBullshitLabel, reasonsFor, sameReasons } from '@/lib/labelReasons';
import { COACHING_LABEL } from '@/lib/labelStarters';
import { chipDetail, injuryFor, injuryWords, sameInjury } from '@/lib/injuryInfo';
import { INJURY_LABEL, injuryTally, injuryTitle, isInjuryLabel } from '@/lib/injury';
import { formatMoney } from '@/lib/money';
import { nextTone, TONE_CHIP, TONE_COLOUR, toneOf, type LabelTone } from '@/lib/labelTone';
import { useApp } from './AppProvider';
import { Autocomplete } from './Autocomplete';
import { clearTop, useRest } from './hoverRule';
import { OvertimePicker } from './OvertimePicker';
import { pickText } from '@/lib/had';
import { ActualHint } from './PartChips';
import { isFootball } from '@/lib/tidy';
import { InjuryBox } from './InjuryBox';
import { ReasonsBox } from './ReasonsBox';

/** Small uppercase chip on the bet text's line; inline-block, so it wraps whole and never adds height to the line.
 *  Red for a negative label, green for a positive one, grey for a neutral one; clicking it moves the label (every bet
 *  with it) to the next tone. The injury label ("injury", "injured", "lesão"...) gets its own chip instead. */
export function LabelChip({ label, bets, link, why, injury }: { label: string; bets?: Bet[]; link?: string | null; why?: string | null; /** BT-289 */ injury?: LabelInjury | null }) {
  const bare = bets?.length && isInjuryLabel(label) ? <InjuryChip bets={bets} injury={injury} /> : <ToneChip label={label} why={why} />;
  // BT-110: a label with a why: a small mark, and the why shows on hovering or focusing the chip
  const chip = why ? <WhyHover why={why}>{bare}</WhyHover> : bare;
  if (!link) return chip;
  // BT-86: a label with a link: the chip as before, then a small ↗ that opens the link in a new tab
  return (
    <span className="whitespace-nowrap" data-testid="label-with-link">
      {chip}
      <a
        href={link}
        target="_blank"
        rel="noopener noreferrer"
        className={`ml-px inline-block rounded px-1 align-[1px] text-[10px] font-bold leading-4 hover:brightness-125 bg-sky-500/15 text-sky-300`}
        title={`Open the link: ${link}`}
        aria-label={`Open the link of label ${label}`}
        data-testid="label-link"
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        ↗
      </a>
    </span>
  );
}

/** The injury label's own chip: a bandage, a word of comfort and the injury tally on hover, a wince on click. */
export function InjuryChip({ bets, injury }: { bets: Bet[]; injury?: LabelInjury | null }) {
  const { bets: all, dutchNotes } = useApp();
  const tally = useMemo(() => injuryTally(all, dutchNotes), [all, dutchNotes]);
  const [wince, setWince] = useState(0);
  const title = [injuryWords(injury), injuryTitle(bets, tally, (n) => formatMoney(n))].filter(Boolean).join('\n');
  const detail = chipDetail(injury);
  return (
    <button
      type="button"
      key={wince}
      className={`injury-chip ml-1.5 inline-flex items-center gap-0.5 whitespace-nowrap rounded-full bg-gradient-to-r from-rose-500/25 via-orange-300/20 to-rose-500/25 pl-0.5 pr-1.5 align-[1px] text-[10px] font-bold uppercase leading-4 tracking-wide text-rose-100 ring-1 ring-rose-400/40 hover:brightness-125 ${wince ? 'injury-wince' : ''}`}
      title={title}
      aria-label={`Injury. ${title}`}
      data-testid="injury-chip"
      onClick={(e) => {
        e.stopPropagation();
        setWince((w) => w + 1);
      }}
    >
      <span className="injury-bandage inline-block" aria-hidden>
        🩹
      </span>
      Injury
      {detail && <span className="normal-case tracking-normal">{`· ${detail}`}</span>}
    </button>
  );
}

/** BT-110: shows the why while the chip is hovered (once the mouse rests on it, BT-371) or focused, clear of its row and the rows next to it. Fixed on the page, so the row's height and the
 *  table's clipping never change; ? marks that there is something to hover. */
function WhyHover({ why, children }: { why: string; children: ReactNode }) {
  const { shown: at, rest, now, off } = useRest<HTMLElement>();
  const id = useId();
  const tip = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (!at || !tip.current) return;
    tip.current.style.left = `${Math.max(8, Math.min(at.getBoundingClientRect().left, document.documentElement.clientWidth - tip.current.offsetWidth - 8))}px`;
    tip.current.style.top = `${clearTop(at, tip.current.offsetHeight)}px`;
  }, [at]);
  return (
    <span className="inline whitespace-nowrap" data-testid="label-why" aria-describedby={id} onMouseEnter={(e) => rest(e.currentTarget)} onMouseLeave={off} onFocus={(e) => now(e.currentTarget)} onBlur={off}>
      {children}
      <span aria-hidden className="ml-px inline-block align-[1px] text-[9px] font-bold leading-4 text-zinc-400" data-testid="label-why-mark">
        ?
      </span>
      <span
        ref={tip}
        id={id}
        role="tooltip"
        hidden={!at}
        className="pointer-events-none fixed z-50 max-w-xs rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs font-normal normal-case leading-snug tracking-normal whitespace-normal text-zinc-200 shadow-lg [overflow-wrap:anywhere]"
        data-testid="label-why-text"
      >
        {why}
      </span>
    </span>
  );
}

function ToneChip({ label, why }: { label: string; why?: string | null }) {
  const { labelTones, setLabelTone } = useApp();
  const tone = toneOf(labelTones, label);
  const other = nextTone(tone);
  return (
    <button
      type="button"
      className={`ml-1.5 inline-block whitespace-nowrap rounded px-1 align-[1px] text-[10px] font-bold uppercase leading-4 tracking-wide hover:brightness-125 ${TONE_CHIP[tone]}`}
      title={why ? undefined : `Label: ${label} (${tone}). Click to make it ${other} (${TONE_COLOUR[other]})`}
      aria-label={`Label ${label}, ${tone}: make it ${other}`}
      data-testid="label-chip"
      data-tone={tone}
      onClick={(e) => {
        e.stopPropagation();
        void setLabelTone(label, other);
      }}
    >
      {label}
    </button>
  );
}

/** "✗ Jokic 12+ ass 11 · ✗ Celtics ML 111-112": one entry per losing leg, under the muted line, wrapping. */
export function LossLine({ entries }: { entries: LossEntry[] }) {
  return (
    <div className="text-[11px] leading-5 [overflow-wrap:anywhere]" data-testid="loss-line">
      {entries.map((e, i) => (
        <span key={i}>
          {i > 0 && <span className="text-zinc-700"> · </span>}
          <span className="text-red-400/80">✗{' '}{e.name}</span>
          {e.actual && <span className="text-zinc-300"> {e.actual}</span>}
        </span>
      ))}
    </div>
  );
}

type Props =
  | { kind: 'bet'; bet: Bet; group: Bet[]; onClose(): void }
  | { kind: 'dutch'; dutchId: string; bets: Bet[]; onClose(): void }
  // a rollover or ladder: its own label only (what happened is typed on each bet under it)
  | { kind: 'rollover'; rolloverId: string; bets: Bet[]; onClose(): void };

interface LegField {
  betId: string;
  index: number;
  name: string;
  actual: string;
  /** Combination legs only: the result toggle (✓ / ✗ / ·), and whether it was clicked. */
  result: Result | null;
  touched: boolean;
  leg: Leg;
}

const NEXT: Partial<Record<Result, Result>> = { pending: 'won', won: 'lost', lost: 'pending' };
const MARK: Partial<Record<Result, string>> = { won: '✓', lost: '✗', 'half-won': '½✓', 'half-lost': '½✗', void: '–' };

export function Annotator(props: Props) {
  const { update, suggestFor, notify, shareActuals, labelTones, setLabelTone, dutchNotes, saveDutchNote } = useApp();
  const group = props.kind === 'bet' ? props.group : props.bets;
  const soloBet = props.kind === 'bet' && props.bet.type === 'solo' ? props.bet : null;
  // BT-73: a dutch's label is its own (a split's stays on its split)
  const groupId = props.kind === 'dutch' ? props.dutchId : props.kind === 'rollover' ? props.rolloverId : '';
  const dutchNote = groupId ? dutchNotes[groupId] : undefined;
  const initialLabel = props.kind === 'dutch' ? dutchLabel(dutchNote, props.bets) : props.kind === 'rollover' ? rolloverLabel(dutchNote) : props.bet.label;

  const footballSolo = isFootball(soloBet?.legs[0]?.sport ?? '');
  const [line, setLine] = useState(() => (soloBet ? soloLine(soloBet) : ''));
  const initialLink = props.kind === 'bet' ? (props.bet.labelLink ?? '') : groupLink(dutchNote);
  // BT-86: the label field holds the label, then its link ("lost by one https://…")
  const [label, setLabel] = useState(() => joinLabelLink(initialLabel, initialLink));
  // the label's tone, once picked here (null: the label's own, red unless it was made positive)
  const [pick, setPick] = useState<LabelTone | null>(null);
  const typed = splitLabelLink(soloBet ? parseSoloLine(line).label : label);
  const currentLabel = typed.label;
  // 2026-12-05: a pending solo bet whose selection is a line can also be settled from what happened (opt-in)
  const settleAs = soloBet ? soloSettle(soloBet.legs[0]?.selection ?? '', parseSoloLine(line).actual, soloBet.result, { part: soloBet.part, had: soloBet.had, facts: soloBet.legs[0]?.facts }) : null;
  const [settle, setSettle] = useState(false);
  // BT-104: a bet's (a split's, a combination's) overtime mark
  const otBet = props.kind === 'bet' ? props.bet : null;
  const [overtime, setOvertime] = useState(otBet?.overtime ?? null);
  const tone = pick ?? toneOf(labelTones, currentLabel);
  // BT-110: why this bet got its label (a bet only: one line, optional); picking the coaching label puts the cursor here
  const initialWhy = props.kind === 'bet' ? (props.bet.labelWhy ?? '') : '';
  const [why, setWhy] = useState(initialWhy);
  const whyRef = useRef<HTMLInputElement>(null);
  // after the render that shows the box (it appears with the label)
  const focusWhy = () => setTimeout(() => whyRef.current?.focus(), 0);
  // BT-216: UNDENIABLE BULLSHIT has reasons, on a bet and on a dutch or rollover as a whole
  const initialReasons = props.kind === 'bet' ? (props.bet.labelReasons ?? []) : (dutchNote?.labelReasons ?? []);
  const [reasons, setReasons] = useState(initialReasons);
  // BT-289: INJURY says who and when he left
  const initialInjury = (props.kind === 'bet' ? props.bet.labelInjury : dutchNote?.labelInjury) ?? null;
  const [injury, setInjury] = useState(initialInjury);
  const [justPicked, setJustPicked] = useState(false);
  const picked = (label: string) => {
    setJustPicked(isBullshitLabel(splitLabelLink(label).label));
    if (props.kind === 'bet' && normalize(splitLabelLink(label).label) === normalize(COACHING_LABEL)) focusWhy();
  };
  const [legs, setLegs] = useState<LegField[]>(() => {
    if (soloBet) return [];
    const entries = props.kind === 'dutch' ? distinctLegs(props.bets) : props.kind === 'rollover' ? [] : props.bet.legs.map((leg, index) => ({ betId: props.bet.id, index, leg }));
    return entries.map(({ betId, index, leg }) => {
      const b = group.find((x) => x.id === betId)!;
      return {
        betId,
        index,
        name: leg.selection || leg.game || `Leg ${index + 1}`,
        actual: leg.actual,
        result: b.type === 'combination' ? knownLegResults(b, group)[index]! : null,
        touched: false,
        leg,
      };
    });
  });

  const save = (e?: FormEvent) => {
    e?.preventDefault();
    let edits: LegEdit[];
    const { label: newLabel, link: newLink } = typed;
    if (soloBet) {
      const parsed = parseSoloLine(line);
      edits = [{ betId: soloBet.id, index: 0, actual: parsed.actual }];
    } else edits = legs.map((l) => ({ betId: l.betId, index: l.index, actual: l.actual, ...(l.touched && l.result ? { result: l.result } : {}) }));
    const linkChanged = newLink !== initialLink;
    const whyChanged = props.kind === 'bet' && why.trim() !== initialWhy.trim();
    const newReasons = reasonsFor(newLabel, reasons);
    const reasonsChanged = !sameReasons(newReasons, initialReasons);
    const newInjury = injuryFor(newLabel, injury);
    const injuryChanged = !sameInjury(newInjury, initialInjury);
    const labelChanged = newLabel.trim() !== initialLabel.trim() || (props.kind === 'bet' && (linkChanged || whyChanged || reasonsChanged || injuryChanged));
    // BT-73: a dutch's label is saved on the dutch; splits that only carried its old shared label hand it over
    const dutchPlan = props.kind === 'dutch' ? planDutchLabel(dutchNote, props.bets, newLabel) : props.kind === 'rollover' ? planRolloverLabel(dutchNote, newLabel) : null;
    const labelFor = props.kind === 'bet' ? [props.bet.id] : (dutchPlan?.clear ?? []);
    if (pick && newLabel.trim() && pick !== toneOf(labelTones, newLabel)) void setLabelTone(newLabel, pick);
    const plan = withRungResults(group, planActuals(group, { legs: edits, ...(labelChanged ? { label: props.kind === 'bet' ? newLabel : '', labelFor, ...(props.kind === 'bet' ? { labelLink: newLink, labelWhy: why, labelReasons: newReasons, labelInjury: newInjury } : {}) } : {}) }));
    // BT-86: a dutch's (or rollover's) link is saved on it with its label (a legacy shared label becomes its own)
    const notePatch = dutchPlan || (groupId && (linkChanged || reasonsChanged || injuryChanged)) ? { ...(dutchPlan ? { label: dutchPlan.label } : dutchNote?.label == null ? { label: newLabel } : {}), ...(linkChanged || dutchPlan ? { labelLink: (dutchPlan ? dutchPlan.label : newLabel) ? newLink || null : null } : {}), ...(reasonsChanged ? { labelReasons: newReasons.length ? newReasons : null } : {}), ...(injuryChanged ? { labelInjury: newInjury } : {}) } : null;
    if (soloBet && settle && settleAs) {
      const p = plan.find((x) => x.id === soloBet.id);
      if (p) p.patch.result = settleAs;
      else plan.push({ id: soloBet.id, patch: { result: settleAs } });
    }
    if (otBet && overtime !== (otBet.overtime ?? null)) {
      const p = plan.find((x) => x.id === otBet.id);
      if (p) p.patch.overtime = overtime;
      else plan.push({ id: otBet.id, patch: { overtime } });
    }
    props.onClose();
    if (!plan.length && !notePatch) return;
    void shareActuals('Label / actual result saved', undefined, () => Promise.all([...(notePatch ? [saveDutchNote(groupId, notePatch, props.kind === 'rollover' ? 'rollover' : 'dutch')] : []), ...plan.map((p) => update(p.id, p.patch, {}))]))
      .then(() => notify('Saved'))
      .catch(() => undefined);
  };

  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      props.onClose();
    }
  };

  // BT-109: labels for the bet's (the dutch's) sport and market
  const ctx = labelContext(props.kind === 'bet' ? props.bet.legs : group.flatMap((b) => b.legs));
  const labelsFor = (q: string) => suggestFor('label', q, ctx.sport, undefined, ctx.market);
  const labelSuggestions = (q: string) => labelsFor(q);
  // the solo line: "#" starts the label, which is what gets suggested (recent labels on an empty line)
  const lineSuggestions = (q: string) => {
    const i = q.indexOf('#');
    if (i < 0) return q.trim() ? [] : labelsFor('').map((l) => `#${l}`);
    const before = q.slice(0, i).trim();
    return labelsFor(q.slice(i + 1)).filter((l) => normalize(l) !== normalize(q.slice(i + 1))).map((l) => `${before ? `${before} ` : ''}#${l}`);
  };

  return (
    <form
      role="dialog"
      aria-label="Label and actual result"
      className="mt-1 flex flex-wrap items-end gap-2 rounded-md border border-zinc-700 bg-zinc-900 p-2 text-xs font-normal"
      data-testid="annotator"
      onSubmit={save}
      onKeyDown={keys}
      onClick={(e) => e.stopPropagation()}
    >
      {soloBet ? (
        <label className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[11px] text-zinc-500">What happened, then #label, then a link if any (e.g. {footballSolo ? '2-1' : '24 pts'} #lost by one)</span>
          <Autocomplete autoFocus className="field py-0.5 text-xs" value={line} onChange={setLine} getSuggestions={lineSuggestions} onAccept={(v) => picked(parseSoloLine(v).label)} aria-label="Actual result and label" placeholder={`${footballSolo ? '2-1' : '24 pts'} #lost by one`} />
          {soloBet.legs[0] && <ActualHint leg={{ ...soloBet.legs[0], part: soloBet.part, had: soloBet.had, selection: pickText(soloBet.legs[0].selection, soloBet.betText), actual: parseSoloLine(line).actual, result: soloBet.result }} />}
        </label>
      ) : (
        <>
          {legs.map((l, i) => (
            <label key={`${l.betId}-${l.index}`} className="flex w-40 flex-col gap-0.5">
              <span className="flex items-center gap-1 text-[11px] text-zinc-400">
                {l.result && (
                  <button
                    type="button"
                    className={`w-6 shrink-0 rounded border border-zinc-700 text-center leading-4 ${l.result === 'won' || l.result === 'half-won' ? 'text-emerald-400' : l.result === 'lost' || l.result === 'half-lost' ? 'text-red-400' : 'text-zinc-500'}`}
                    title="Leg result: click for won, lost, not set"
                    aria-label={`${l.name} result: ${l.result}`}
                    data-testid="leg-result-toggle"
                    onClick={(e) => {
                      e.preventDefault();
                      setLegs((ls) => ls.map((x, j) => (j === i ? { ...x, result: NEXT[x.result!] ?? 'pending', touched: true } : x)));
                    }}
                  >
                    {MARK[l.result] ?? '·'}
                  </button>
                )}
                <span className="truncate" title={l.name}>
                  {l.name}
                </span>
              </span>
              <input
                autoFocus={i === 0}
                className="field py-0.5 text-xs"
                value={l.actual}
                aria-label={`Actual: ${l.name}`}
                placeholder={isFootball(l.leg.sport) ? '2-1' : 'what happened'}
                onChange={(e) => setLegs((ls) => ls.map((x, j) => (j === i ? { ...x, actual: e.target.value } : x)))}
              />
              <ActualHint leg={{ ...l.leg, actual: l.actual, result: l.result ?? l.leg.result }} />
            </label>
          ))}
          <label className="flex w-40 flex-col gap-0.5">
            <span className="text-[11px] text-zinc-500">Label (then a link if any)</span>
            <Autocomplete autoFocus={!legs.length} className="field py-0.5 text-xs" value={label} onChange={setLabel} getSuggestions={labelSuggestions} onAccept={picked} aria-label="Label" placeholder="lost by one" />
          </label>
        </>
      )}
      <InjuryButton
        on={isInjuryLabel(currentLabel)}
        onClick={() => {
          const next = isInjuryLabel(currentLabel) ? '' : INJURY_LABEL;
          if (soloBet) {
            const { actual } = parseSoloLine(line);
            setLine([actual, next ? `#${joinLabelLink(next, typed.link)}` : ''].filter(Boolean).join(' '));
          } else setLabel(joinLabelLink(next, typed.link));
        }}
      />
      {currentLabel.trim() && !isInjuryLabel(currentLabel) && <ToneToggle tone={tone} onChange={setPick} />}
      {props.kind === 'bet' && currentLabel.trim() && <WhyBox ref={whyRef} value={why} onChange={setWhy} />}
      <ReasonsBox label={currentLabel} value={reasons} onChange={setReasons} focusFirst={justPicked} />
      <InjuryBox label={currentLabel} value={injury} onChange={setInjury} on={() => (props.kind === 'bet' ? [props.bet] : props.bets)} />
      {otBet && <OvertimePicker value={overtime} result={soloBet && settle && settleAs ? settleAs : otBet.result} onChange={setOvertime} />}
      {settleAs && (
        <button
          type="button"
          className={`rounded border px-1.5 py-0.5 text-[11px] ${settle ? 'border-emerald-600 text-emerald-300' : 'border-zinc-700 text-zinc-400 hover:text-white'}`}
          aria-pressed={settle}
          title={`${soloBet!.legs[0]?.selection}: also set the result to ${RESULT_LABEL[settleAs]} on save`}
          onClick={() => setSettle((s) => !s)}
          data-testid="settle-from-actual"
        >
          {settle ? '✓ ' : ''}Settle: {RESULT_LABEL[settleAs]}
        </button>
      )}
      <span className="flex items-center gap-1">
        <button type="submit" className="btn btn-primary py-0.5 text-xs">
          Save
        </button>
        <button type="button" className="btn py-0.5 text-xs" onClick={props.onClose}>
          Esc
        </button>
      </span>
    </form>
  );
}

/** BT-110: the label's why on this bet, one line; Enter saves (the editor's form), empty is allowed. */
export const WhyBox = forwardRef<HTMLInputElement, { value: string; onChange(v: string): void; className?: string }>(function WhyBox({ value, onChange, className }, ref) {
  return (
    <label className={`flex min-w-0 flex-col gap-0.5 ${className ?? 'w-56'}`}>
      <span className="text-[11px] text-zinc-500">Why (shown on hover)</span>
      <input ref={ref} className="field py-0.5 text-xs" value={value} maxLength={200} aria-label="Label why" placeholder="what happened, in one line" onChange={(e) => onChange(e.target.value)} />
    </label>
  );
});

/** One click sets (or clears) the injury label. */
function InjuryButton({ on, onClick }: { on: boolean; onClick(): void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={`rounded border px-1.5 py-0.5 text-xs ${on ? 'border-rose-400/50 bg-rose-500/20 text-rose-100' : 'border-zinc-700 text-zinc-400 hover:text-white'}`}
      title={on ? 'Clear the injury label' : 'Label it an injury: someone got hurt and took the bet with them'}
      data-testid="injury-button"
      onClick={(e) => {
        e.preventDefault();
        onClick();
      }}
    >
      🩹 Injury
    </button>
  );
}

/** Positive (green) / negative (red) / neutral (grey) for the label being typed: the tone is the label's, for every bet with it. */
export function ToneToggle({ tone, onChange }: { tone: LabelTone; onChange(t: LabelTone): void }) {
  const opt = (t: LabelTone, text: string, on: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={tone === t}
      className={`rounded px-1.5 py-0.5 text-xs ${tone === t ? on : 'text-zinc-500 hover:text-white'}`}
      title={`A ${t} label: ${TONE_COLOUR[t]} on every bet with it`}
      onClick={(e) => {
        e.preventDefault();
        onChange(t);
      }}
    >
      {text}
    </button>
  );
  return (
    <span role="radiogroup" aria-label="Label tone" className="flex items-center gap-0.5 rounded border border-zinc-700 p-0.5" data-testid="label-tone">
      {opt('positive', '+ Positive', TONE_CHIP.positive)}
      {opt('negative', '− Negative', TONE_CHIP.negative)}
      {opt('neutral', '○ Neutral', TONE_CHIP.neutral)}
    </span>
  );
}
