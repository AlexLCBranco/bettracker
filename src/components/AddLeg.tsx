'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { asLegs, DUTCH_PLAYING, playingDutch, type NewLeg } from '@/lib/ladderLegs';
import { copiedFrom, copyLegs, fillRows, type CopiedFrom, type CopySource } from '@/lib/copyBet';
import { loadTool, saveTool, toolWithDutch } from '@/lib/dutchCopy';
import { formatMoney, formatOdds, oddsFromText } from '@/lib/money';
import { playingPays, type RungPays } from '@/lib/nextRung';
import { formatDate, parseDateInput } from '@/lib/dates';
import { sharedWords } from '@/lib/pickWords';
import { offPlanText } from '@/lib/plannedBets';
import { RESULT_LABEL, type Bet, type PlannedPick, type Result } from '@/lib/types';
import { useApp } from './AppProvider';
import { Autocomplete } from './Autocomplete';
import { CopyFromBet, replaceTyped } from './CopyFromBet';
import { originalsOf, useDropOriginal } from './DropOriginal';
import { DayInput } from './LadderPlan';
import { OddsInput } from './OddsInput';
import { useOffPlan, useTakeOff } from './OffPlan';
import { dutchLadderPath } from './useOpenLadder';

const LEG_RESULTS: Result[] = ['pending', 'won', 'lost', 'void'];
/** A leg being typed; `rest`: what else the bet it was copied from says of it (BT-187). */
interface Draft {
  text: string;
  price: string;
  nb: boolean;
  /** Copied from a settled bet (BT-198): how the leg went, his to change; missing = a leg still to play. */
  result?: Result;
  rest?: Partial<NewLeg>;
  /** BT-265: which of the copies it is from (`CopiedFrom`). */
  copied?: string;
}
const EMPTY: Draft = { text: '', price: '', nb: false };
const oddsOf = (d: Draft) => (d.price.trim() ? oddsFromText(d.price) : null);
const typedOf = (rows: Draft[], day: string) => JSON.stringify([rows.map((d) => [d.text.trim(), oddsOf(d), d.nb, d.result]), day.trim()]);

/**
 * One more leg on a ladder still playing: what it is and its odds. Stays open for the next one; Esc closes it. `pick`: the
 * planned one being placed. A combination copied into it (BT-187) is a line per leg. `rung`: a dutch as the one bet it is
 * (`asRung`): the leg goes next to it (BT-197). `onPays`: it stands on the Ladders page for good (BT-241), and says what
 * the rung would pay with the legs typed.
 */
export function AddLeg({ chain, rung, pick, onAdd, onClose, onPays }: { chain: Bet[]; rung: Bet; pick?: PlannedPick | null; onAdd(legs: NewLeg[]): Promise<boolean>; onClose(): void; onPays?(pays: RungPays | null): void }) {
  const { suggestFor, notify, undoGroup, dutchNotes } = useApp();
  const router = useRouter();
  const [rows, setRows] = useState<Draft[]>([{ ...EMPTY, text: pick?.selection ?? '', price: pick?.odds == null ? '' : formatOdds(pick.odds), ...(pick?.why || pick?.spot ? { rest: { why: pick.why, spot: pick.spot } } : {}) }]);
  const setRow = (i: number, patch: Partial<Draft>) => setRows((all) => all.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  const [day, setDay] = useState(pick?.date ? formatDate(pick.date) : '');
  // BT-265: what was copied, while a leg of it is here: adding the legs takes a planned one off the plan
  const [sources, setSources] = useState<CopiedFrom[]>([]);
  const copied = sources.filter((c) => rows.some((d) => d.copied === c.id));
  const planned = copied.flatMap((c) => c.pick ?? []);
  const original = useDropOriginal(originalsOf(copied));
  // what the box held as it opened or as the last copy left it: anything else was typed
  const [base, setBase] = useState(() => typedOf(rows, day));
  const [copies, setCopies] = useState(0);
  const takeOff = useTakeOff();
  const box = useRef<HTMLFormElement>(null);
  const priceRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!copies) return;
    priceRef.current?.focus();
    priceRef.current?.select();
  }, [copies]);
  const dutch = !!playingDutch(chain);
  const copyFrom = (from: CopySource): boolean => {
    const typed = typedOf(rows, day) !== base;
    if (from.kind === 'dutch') {
      if (typed && !replaceTyped()) return false;
      if (dutch) return (notify(DUTCH_PLAYING, 'error'), false);
      saveTool(toolWithDutch(loadTool(), from, dutchNotes[from.dutch], rung.rolloverId!));
      router.push(dutchLadderPath(rung.rolloverId!));
      return true;
    }
    // BT-265: in the next empty lines, then new ones; a leg typed or copied before stays
    const source = copiedFrom(from);
    const free = (d: Draft) => !d.text.trim() && !d.price.trim();
    const next = fillRows(rows, copyLegs(from).map(({ selection, odds, noBrainer, result, ...rest }): Draft => ({ text: selection, price: odds == null ? '' : formatOdds(odds), nb: !!noBrainer, result, rest, copied: source.id })), free);
    // the rung is played when its last leg is
    const date = [rows.every(free) ? '' : (parseDateInput(day) ?? ''), from.kind === 'planned' ? from.pick.date : from.bet.gameDate].sort().at(-1);
    const at = date ? formatDate(date) : '';
    setRows(next);
    setDay(at);
    if (!typed) setBase(typedOf(next, at));
    setSources([...copied.filter((c) => c.id !== source.id), source]);
    setCopies((n) => n + 1);
    return true;
  };
  const legs = rows.map((d) => ({ d, odds: oddsOf(d) }));
  const sport = asLegs(rung).at(-1)!.sport;
  const date = day.trim() ? parseDateInput(day) : '';
  const priced = legs.every((l) => l.odds != null && l.odds > 1);
  const named = rows.every((d) => d.text.trim());
  const typed = legs.map(({ d, odds }, i): NewLeg => ({ ...d.rest, selection: d.text.trim() || `leg ${i + 1}`, odds: odds ?? 0, sport: d.rest?.sport || sport, noBrainer: d.nb, ...(d.result ? { result: d.result } : {}), date: date ?? '' }));
  // what the rung becomes, or why it takes no such leg (BT-197, BT-198)
  const on = priced ? playingPays(chain, typed) : null;
  const refused = on && !on.ok ? on.error : '';
  const after = on?.ok ? on : null;
  const ready = priced && named && date != null && !refused;
  // BT-165: a leg with no day of its own is played on the rung's
  const offPlan = useOffPlan([{ legs: rows.map((d) => ({ selection: d.text })), betText: '' }], date || rung.gameDate, !planned.length);
  const amount = after?.pays.amount ?? null;
  const money = after?.pays.money;
  const total = after?.pays.odds ?? 0;
  // BT-280: the climb draws them, so a changed name is told too; as text, the same legs are the same thing
  const drawn = JSON.stringify(typed.map(({ selection, odds }) => ({ selection, odds })));
  useEffect(() => onPays?.(amount == null || !money ? null : { odds: total, amount, money, legs: JSON.parse(drawn) }), [onPays, amount, money, total, drawn]);
  return (
    <form
      ref={box}
      className="mt-1 flex flex-wrap items-start gap-2 text-xs"
      data-testid="add-leg-form"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || e.defaultPrevented) return;
        e.preventDefault();
        e.stopPropagation();
        onClose();
        // on the Ladders page it stays: out of the box, so Ctrl+Z is the page's again
        if (onPays) (e.target as HTMLElement).blur();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready) return;
        const what = `${rows.length > 1 ? 'Legs' : 'Leg'} added: ${rows.map((d) => d.text.trim()).join(', ')}`;
        const key = `rollover:${rung.rolloverId}`;
        const empty = () => {
          setRows([EMPTY]);
          setDay('');
          setBase(typedOf([EMPTY], ''));
          setSources([]);
          box.current?.querySelector('input')?.focus();
        };
        // BT-291, BT-333: a leg typed by hand that takes a pick off the plan has that pick's why and spot
        const legsOn = typed.map((l) => ({ ...l, why: l.why ?? offPlan.off.find((p) => p.why && sharedWords(p.selection, l.selection))?.why, spot: l.spot ?? offPlan.off.find((p) => p.spot && sharedWords(p.selection, l.selection))?.spot }));
        const add = async () => (void onAdd(legsOn), rung);
        const put = (fn: () => Promise<Bet>) => (planned.length ? takeOff(planned, `${what} · ${offPlanText(planned)}`, fn, key) : offPlan.take(what, fn, key));
        void original.ask().then((drop) => {
          if (drop === false) return;
          if (drop)
            // the original goes only once the leg is on
            void undoGroup(`${what}, the original deleted`, key, () => put(async () => ((await onAdd(legsOn)) && (await drop()), rung)));
          else void put(add);
          empty();
        });
      }}
    >
      {rows.map((d, i) => {
        // the first line has the day, which is the bet's; the others stand under it
        const name = i ? `New leg ${i + 1}` : 'New leg';
        return (
          <div key={i} className={`flex flex-wrap items-start gap-2 ${rows.length > 1 ? 'basis-full' : ''}`}>
            <Autocomplete autoFocus={!i && (!onPays || !!pick)} className="field w-48 py-0.5 text-xs" value={d.text} onChange={(text) => setRow(i, { text })} getSuggestions={(q) => (q ? suggestFor('selection', q, d.rest?.sport || sport) : [])} placeholder="Jokic 8+ ast" aria-label={name} />
            <span className="w-28">
              <OddsInput inputRef={i ? undefined : priceRef} className="field py-0.5 text-xs" value={d.price} onChange={(price) => setRow(i, { price })} placeholder="1.64, -156" aria-label={`${name} odds`} />
            </span>
            {!i && <DayInput value={day} onChange={setDay} label="New leg game day" />}
            <label className="flex items-center gap-1 py-0.5 text-zinc-300">
              <input type="checkbox" checked={d.nb} onChange={(e) => setRow(i, { nb: e.target.checked })} />
              No brainer
            </label>
            {d.result && (
              <select className="field w-24 py-0.5 text-xs" value={d.result} onChange={(e) => setRow(i, { result: e.target.value as Result })} aria-label={`${name} result`}>
                {LEG_RESULTS.map((r) => (
                  <option key={r} value={r}>
                    {RESULT_LABEL[r]}
                  </option>
                ))}
              </select>
            )}
            {rows.length > 1 && (
              <button type="button" className="px-1 py-0.5 text-zinc-400 hover:text-white" aria-label={`Leave out ${d.text}`} title="Leave this leg out" onClick={() => setRows((all) => all.filter((_, j) => j !== i))}>
                ✕
              </button>
            )}
          </div>
        );
      })}
      <button type="submit" className="btn py-0.5 text-xs" disabled={!ready}>
        {rows.length > 1 ? `Add ${rows.length} legs` : 'Add leg'}
      </button>
      <button type="button" className="py-0.5 text-indigo-200 hover:underline" title="Split this rung's stake across several selections, each one with the legs already on it" onClick={() => (dutch ? notify(DUTCH_PLAYING, 'error') : router.push(dutchLadderPath(rung.rolloverId!)))} data-testid="dutch-on-rung">
        Dutch instead
      </button>
      {(!onPays || pick) && (
        <button type="button" className="py-0.5 text-zinc-400 hover:text-white" onClick={onClose}>
          {onPays ? 'Clear' : 'Close'}
        </button>
      )}
      {!pick && <CopyFromBet ladder={rung.rolloverId} onPick={copyFrom} />}
      {original.line}
      {after && (
        <span className="basis-full text-zinc-400" data-testid="add-leg-preview">
          {formatOdds(rung.odds, 2)} → <b className="text-zinc-200">{formatOdds(total, 2)}</b>, {after.after.result === 'lost' ? 'the rung is lost' : <>pays {formatMoney(after.pays.amount, after.pays.money)}</>}
        </span>
      )}
      {refused && (
        <span role="alert" className="basis-full text-amber-300" data-testid="add-leg-refused">
          {refused}
        </span>
      )}
      {offPlan.lines}
    </form>
  );
}
