'use client';

// BT-146: a skipped bet's row (on its day, or in its ladder), the box asking why, and what the skips came to on Analytics.
import { useState, type ReactNode } from 'react';
import { formatDayMonth } from '@/lib/dates';
import { betLabel } from '@/lib/dutch';
import { formatMoney, formatOdds } from '@/lib/money';
import { occasionTags } from '@/lib/occasion';
import { partTag } from '@/lib/part';
import { asBet, nextSkipResult, skipReasons, skipReport, SKIP_RESULT_LABEL, type SkippedBet, type SkipResult } from '@/lib/skippedBets';
import { legGames, legMarkets } from '@/lib/table';
import { tidyText } from '@/lib/tidy';
import { formatUnits } from '@/lib/units';
import { OnlyTag } from './OnlySituation';
import { whyText } from '@/lib/labelReasons';
import { LabelChip } from './Annotator';
import { useApp } from './AppProvider';
import { CopyPicture } from './CopyPicture';
import { Autocomplete } from './Autocomplete';
import { useUnitsView } from './Money';
import { NoBrainerChip } from './NoBrainer';
import { OccasionChips } from './Occasion';
import { Odds } from './OddsTips';
import { SITUATION_TAG, SITUATION_TEXT, SITUATION_TONE } from './situationStyle';

/** Why it was skipped: the whys typed before are offered. */
export function SkipWhy({ value, onChange, className = 'field', autoFocus }: { value: string; onChange(v: string): void; className?: string; autoFocus?: boolean }) {
  const { skippedBets } = useApp();
  return <Autocomplete autoFocus={autoFocus} className={className} value={value} onChange={onChange} getSuggestions={(q) => skipReasons(skippedBets, q)} maxLength={200} placeholder="Why you skipped it" aria-label="Why skipped" />;
}

/** "Skip" on a planned pick: asks why, then skips it. `over` (BT-165): its day is over, so what it would have done can be said too. */
export function SkipAsk({ onSkip, onClose, over = false }: { onSkip(why: string, result: SkipResult): void; onClose(): void; over?: boolean }) {
  const [why, setWhy] = useState('');
  const [result, setResult] = useState<SkipResult>('pending');
  return (
    <form
      className="flex w-full items-start gap-2 text-xs"
      data-testid="skip-ask"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || e.defaultPrevented) return;
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (why.trim()) onSkip(why, result);
      }}
    >
      <span className="w-64">
        <SkipWhy autoFocus className="field py-0.5 text-xs" value={why} onChange={setWhy} />
      </span>
      {over &&
        MARKS.filter((m) => m.r !== 'void').map((m) => (
          <button key={m.r} type="button" aria-pressed={result === m.r} className={`whitespace-nowrap rounded border border-zinc-700 px-1.5 py-0.5 ${result === m.r ? m.on : 'text-zinc-400 hover:text-white'}`} onClick={() => setResult(nextSkipResult(result, m.r))}>
            {SKIP_RESULT_LABEL[m.r]}
          </button>
        ))}
      <button type="submit" className="btn py-0.5 text-xs" disabled={!why.trim()}>
        Skip it
      </button>
      <button type="button" className="py-0.5 text-zinc-400 hover:text-white" onClick={onClose}>
        Close
      </button>
    </form>
  );
}

const MARKS: { r: SkipResult; key: string; on: string }[] = [
  { r: 'won', key: 'W', on: 'bg-emerald-500/20 text-emerald-300' },
  { r: 'lost', key: 'L', on: 'bg-red-500/20 text-red-300' },
  { r: 'void', key: 'V', on: 'bg-zinc-600/40 text-zinc-100' },
];

/** `day`: the date it is under. `rail`: in a ladder, the line joining it to the ladder's row, and its colour. */
export function SkippedRow({ s, day, rail }: { s: SkippedBet; day?: string; rail?: { node: ReactNode; cls: string; end: string } }) {
  const { names, saveSkippedBet, removeSkippedBet, openSkipped } = useApp();
  const [unitsView] = useUnitsView();
  const b = asBet(s);
  const text = tidyText(b.betText || betLabel(b), names);
  const sub = [
    legGames(b.legs, names).join(', '),
    [...new Set(b.legs.map((l) => l.sport).filter(Boolean))].join(', '),
    legMarkets(b.legs).join(', '),
    b.book,
    b.gameDate !== day && `game ${formatDayMonth(b.gameDate)}`,
    b.type === 'combination' && `Combo ×${b.legs.length}`,
    partTag(b.part, b.timeLeft),
  ].filter(Boolean);
  const units = b.unitSize && (unitsView || b.money === 'hypothetical') ? formatUnits(b.stake / b.unitSize) : null;
  return (
    <tr className={`group border-b border-zinc-900 text-zinc-500 hover:bg-zinc-900/50 ${rail?.end ?? ''}`} data-testid="skipped-bet" data-result={s.result}>
      <td className={`relative px-1 align-top ${rail?.cls ?? ''}`}>{rail?.node}</td>
      <td className={`px-2 py-1.5 align-top ${rail ? 'pl-3' : ''}`}>
        <div className="flex items-start gap-1.5">
          <span className="mt-0.5 shrink-0 rounded border border-dashed border-zinc-600 px-1 text-[10px] font-bold uppercase leading-4 tracking-wide text-zinc-400" title="Not placed: it counts in no total">
            Skipped
          </span>
          <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <button type="button" className="text-left font-semibold text-zinc-400 hover:underline" title="Change it" onClick={() => openSkipped(s)}>
              {text}
            </button>
            {b.noBrainer && <NoBrainerChip />}
            <OccasionChips tags={occasionTags(b)} />
            {b.label && <LabelChip label={b.label} why={whyText(b.label, b.labelReasons, b.labelWhy)} injury={b.labelInjury} />}
          </div>
        </div>
        <div className="text-xs leading-5 text-zinc-300 [overflow-wrap:anywhere]" data-testid="skip-why">
          Why: {s.why}
        </div>
        <div className="text-[11px] leading-5">
          {sub.map((x) => `${x} · `)}
          <span className={`${SITUATION_TAG} ${SITUATION_TONE[b.situation]}`}>{SITUATION_TEXT[b.situation]}</span>
        </div>
      </td>
      <td className="whitespace-nowrap px-2 py-1.5 text-right align-top tabular-nums" data-testid="stake" title={s.bet.stake == null ? undefined : 'The stake it would have had'}>
        {s.bet.stake == null ? '' : (units ?? formatMoney(b.stake, b.money))}
        {units && b.money === 'hypothetical' && <span className="ml-1.5 text-[11px]">{formatMoney(b.stake, b.money)}</span>}
      </td>
      <td className="whitespace-nowrap px-2 py-1.5 text-right align-top tabular-nums" data-testid="odds">
        {s.bet.odds != null && <Odds text={formatOdds(b.odds, 2)} />}
      </td>
      <td data-col="profit" />
      <td className="px-2 py-1.5 align-top">
        {s.result !== 'pending' && (
          <span className={`inline-block rounded px-1.5 text-[11px] font-medium leading-4 ${MARKS.find((m) => m.r === s.result)!.on}`} data-testid="skip-result">
            {SKIP_RESULT_LABEL[s.result]}
          </span>
        )}
      </td>
      <td className="whitespace-nowrap px-2 py-1 text-right align-top">
        {MARKS.map((m) => (
          <button
            key={m.r}
            type="button"
            className={`rounded px-1.5 py-0.5 text-xs font-semibold ${s.result === m.r ? m.on : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'}`}
            aria-pressed={s.result === m.r}
            aria-label={SKIP_RESULT_LABEL[m.r]}
            title={s.result === m.r ? 'Clear it' : SKIP_RESULT_LABEL[m.r]}
            onClick={() => saveSkippedBet({ ...s, result: nextSkipResult(s.result, m.r) }, s)}
          >
            {m.key}
          </button>
        ))}
        <button type="button" className="ml-1 rounded px-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white" title="Remove this skipped bet" aria-label={`Remove skipped ${text}`} onClick={() => removeSkippedBet(s)}>
          ✕
        </button>
      </td>
    </tr>
  );
}

/** Analytics: the skipped bets of the period, and how many would have won, by why. Nothing when there are none. */
export function SkippedBox({ skips }: { skips: SkippedBet[] }) {
  if (!skips.length) return null;
  const { reasons, ...all } = skipReport(skips);
  const rows = reasons.length > 1 ? [...reasons, { why: 'All', ...all }] : reasons;
  return (
    <section className="card p-5 text-sm" data-testid="skipped-box">
      <CopyPicture what="Skipped bets" />
      <h2 className="font-semibold">
        Skipped bets
        <OnlyTag />
      </h2>
      <p className="mb-2 text-xs text-zinc-500">Bets you did not place: they count in no other figure.</p>
      <table className="w-full max-w-2xl tabular-nums">
        <thead>
          <tr className="border-b border-zinc-800 text-left text-xs text-zinc-400">
            <th className="py-1 pr-3 font-medium">Why</th>
            {['Skipped', 'Woulda won', 'Woulda lost'].map((h) => (
              <th key={h} className="px-3 py-1 text-right font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((x, i) => (
            <tr key={i} className={i === reasons.length ? 'border-t border-zinc-800 font-semibold' : ''} data-testid="skipped-reason">
              <td className="py-1 pr-3 [overflow-wrap:anywhere]">{x.why}</td>
              <td className="px-3 py-1 text-right">{x.count}</td>
              <td className="px-3 py-1 text-right">{x.won}</td>
              <td className="px-3 py-1 text-right">{x.lost}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
