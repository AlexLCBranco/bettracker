'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { asLegs, DUTCH_PLAYING, joinedOdds, legsOnRung, playingDutch, rungAfter, type NewLeg } from '@/lib/ladderLegs';
import { copyLegs, type CopySource } from '@/lib/copyBet';
import { formatMoney, formatOdds, oddsFromText, profitMoney } from '@/lib/money';
import { ridesOn } from '@/lib/rollover';
import { formatDate, parseDateInput } from '@/lib/dates';
import { offPlanText } from '@/lib/plannedBets';
import type { Bet, PlannedBet, PlannedPick } from '@/lib/types';
import { useApp } from './AppProvider';
import { Autocomplete } from './Autocomplete';
import { CopyFromBet, replaceTyped } from './CopyFromBet';
import { DayInput } from './LadderPlan';
import { OddsInput } from './OddsInput';
import { useOffPlan, useTakeOff } from './OffPlan';
import { dutchLadderPath } from './useOpenLadder';

/** A leg being typed; `rest`: what else the bet it was copied from says of it (BT-187). */
interface Draft {
  text: string;
  price: string;
  nb: boolean;
  rest?: Partial<NewLeg>;
}
const EMPTY: Draft = { text: '', price: '', nb: false };
const oddsOf = (d: Draft) => (d.price.trim() ? oddsFromText(d.price) : null);
const typedOf = (rows: Draft[], day: string) => JSON.stringify([rows.map((d) => [d.text.trim(), oddsOf(d), d.nb]), day.trim()]);

/**
 * One more leg on a ladder still playing: what it is and its odds. Stays open for the next one; Esc closes it. `pick`: the
 * planned one being placed. A combination copied into it (BT-187) is a line per leg. `rung`: a dutch as the one bet it is
 * (`asRung`): the leg goes next to it (BT-197).
 */
export function AddLeg({ chain, rung, pick, onAdd, onClose }: { chain: Bet[]; rung: Bet; pick?: PlannedPick | null; onAdd(legs: NewLeg[]): void; onClose(): void }) {
  const { suggestFor, notify } = useApp();
  const router = useRouter();
  const [rows, setRows] = useState<Draft[]>([{ ...EMPTY, text: pick?.selection ?? '', price: pick?.odds == null ? '' : formatOdds(pick.odds) }]);
  const setRow = (i: number, patch: Partial<Draft>) => setRows((all) => all.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  const [day, setDay] = useState(pick?.date ? formatDate(pick.date) : '');
  // the planned bet copied: adding the leg takes it off the plan
  const [planned, setPlanned] = useState<PlannedBet | null>(null);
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
  const copyFrom = (from: CopySource): boolean => {
    if (typedOf(rows, day) !== base && !replaceTyped()) return false;
    const next = copyLegs(from).map(({ selection, odds, noBrainer, ...rest }): Draft => ({ text: selection, price: odds == null ? '' : formatOdds(odds), nb: !!noBrainer, rest }));
    const date = from.kind === 'pending' ? from.bet.gameDate : from.pick.date;
    const at = date ? formatDate(date) : '';
    setRows(next);
    setDay(at);
    setBase(typedOf(next, at));
    setPlanned(from.kind === 'planned' ? from.pick : null);
    setCopies((n) => n + 1);
    return true;
  };
  const legs = rows.map((d) => ({ d, odds: oddsOf(d) }));
  const sport = asLegs(rung).at(-1)!.sport;
  const date = day.trim() ? parseDateInput(day) : '';
  const priced = legs.every((l) => l.odds != null && l.odds > 1);
  const named = rows.every((d) => d.text.trim());
  const typed = legs.map(({ d, odds }, i): NewLeg => ({ ...d.rest, selection: d.text.trim() || `leg ${i + 1}`, odds: odds ?? 0, sport: d.rest?.sport || sport, noBrainer: d.nb, date: date ?? '' }));
  // BT-197: next to a dutch, what it becomes, or why it takes no such leg
  const dutch = !!playingDutch(chain);
  const on = dutch && priced ? legsOnRung(chain, typed) : null;
  const refused = on && !on.ok ? on.error : '';
  const after = on?.ok ? rungAfter(chain, on.patches) : null;
  const ready = priced && named && date != null && !refused;
  // BT-165: a leg with no day of its own is played on the rung's
  const offPlan = useOffPlan([{ legs: rows.map((d) => ({ selection: d.text })), betText: '' }], date || rung.gameDate, !planned);
  const total = after ? after.odds : priced && !dutch ? joinedOdds([rung, ...legs.map((l) => ({ odds: l.odds! }))]) : null;
  const pays = after ? ridesOn(after).amount : total == null ? 0 : Math.round(rung.stake * (total - (rung.money === 'bonus' ? 1 : 0)) * 100) / 100;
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
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready) return;
        const what = `${rows.length > 1 ? 'Legs' : 'Leg'} added: ${rows.map((d) => d.text.trim()).join(', ')}`;
        const key = `rollover:${rung.rolloverId}`;
        const add = async () => (onAdd(typed), rung);
        void (planned ? takeOff([planned], `${what} · ${offPlanText([planned])}`, add, key) : offPlan.take(what, add, key));
        setRows([EMPTY]);
        setDay('');
        setBase(typedOf([EMPTY], ''));
        setPlanned(null);
        box.current?.querySelector('input')?.focus();
      }}
    >
      {rows.map((d, i) => {
        // the first line has the day, which is the bet's; the others stand under it
        const name = i ? `New leg ${i + 1}` : 'New leg';
        return (
          <div key={i} className={`flex flex-wrap items-start gap-2 ${rows.length > 1 ? 'basis-full' : ''}`}>
            <Autocomplete autoFocus={!i} className="field w-48 py-0.5 text-xs" value={d.text} onChange={(text) => setRow(i, { text })} getSuggestions={(q) => (q ? suggestFor('selection', q, d.rest?.sport || sport) : [])} placeholder="Jokic 8+ ast" aria-label={name} />
            <span className="w-28">
              <OddsInput inputRef={i ? undefined : priceRef} className="field py-0.5 text-xs" value={d.price} onChange={(price) => setRow(i, { price })} placeholder="1.64, -156" aria-label={`${name} odds`} />
            </span>
            {!i && <DayInput value={day} onChange={setDay} label="New leg game day" />}
            <label className="flex items-center gap-1 py-0.5 text-zinc-300">
              <input type="checkbox" checked={d.nb} onChange={(e) => setRow(i, { nb: e.target.checked })} />
              No brainer
            </label>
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
      <button type="button" className="py-0.5 text-zinc-400 hover:text-white" onClick={onClose}>
        Close
      </button>
      {!pick && <CopyFromBet ladder={rung.rolloverId} onPick={copyFrom} />}
      {total != null && (
        <span className="basis-full text-zinc-400" data-testid="add-leg-preview">
          {formatOdds(rung.odds, 2)} → <b className="text-zinc-200">{formatOdds(total, 2)}</b>, pays {formatMoney(pays, profitMoney(rung.money))}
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
