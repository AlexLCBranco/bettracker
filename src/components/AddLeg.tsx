'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { asLegs, joinedOdds } from '@/lib/ladderLegs';
import { formatMoney, formatOdds, oddsFromText, profitMoney } from '@/lib/money';
import { formatDate, parseDateInput } from '@/lib/dates';
import type { Bet, PlannedPick } from '@/lib/types';
import { useApp } from './AppProvider';
import { Autocomplete } from './Autocomplete';
import { DayInput } from './LadderPlan';
import { OddsInput } from './OddsInput';
import { useOffPlan } from './OffPlan';
import { dutchLadderPath } from './useOpenLadder';

/** One more leg on a ladder still playing: what it is and its odds. Stays open for the next one; Esc closes it. `pick`: the planned one being placed. */
export function AddLeg({ rung, pick, onAdd, onClose }: { rung: Bet; pick?: PlannedPick | null; onAdd(leg: { selection: string; odds: number; sport?: string; noBrainer?: boolean; date?: string }): void; onClose(): void }) {
  const { suggestFor } = useApp();
  const router = useRouter();
  const [text, setText] = useState(pick?.selection ?? '');
  const [price, setPrice] = useState(pick?.odds == null ? '' : formatOdds(pick.odds));
  const [day, setDay] = useState(pick?.date ? formatDate(pick.date) : '');
  const [nb, setNb] = useState(false);
  const box = useRef<HTMLFormElement>(null);
  const odds = price.trim() ? oddsFromText(price) : null;
  const sport = asLegs(rung).at(-1)!.sport;
  const date = day.trim() ? parseDateInput(day) : '';
  const ready = !!text.trim() && odds != null && odds > 1 && date != null;
  // BT-165: a leg with no day of its own is played on the rung's
  const offPlan = useOffPlan([{ legs: [{ selection: text }], betText: '' }], date || rung.gameDate);
  const total = odds != null && odds > 1 ? joinedOdds([rung, { odds }]) : null;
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
        void offPlan.take(`Leg added: ${text.trim()}`, async () => (onAdd({ selection: text.trim(), odds: odds!, sport, noBrainer: nb, date: date ?? '' }), rung), `rollover:${rung.rolloverId}`);
        setNb(false);
        setText('');
        setPrice('');
        setDay('');
        box.current?.querySelector('input')?.focus();
      }}
    >
      <Autocomplete autoFocus className="field w-48 py-0.5 text-xs" value={text} onChange={setText} getSuggestions={(q) => (q ? suggestFor('selection', q, sport) : [])} placeholder="Jokic 8+ ast" aria-label="New leg" />
      <span className="w-28">
        <OddsInput className="field py-0.5 text-xs" value={price} onChange={setPrice} placeholder="1.64, -156" aria-label="New leg odds" />
      </span>
      <DayInput value={day} onChange={setDay} label="New leg game day" />
      <label className="flex items-center gap-1 py-0.5 text-zinc-300">
        <input type="checkbox" checked={nb} onChange={(e) => setNb(e.target.checked)} />
        No brainer
      </label>
      <button type="submit" className="btn py-0.5 text-xs" disabled={!ready}>
        Add leg
      </button>
      <button type="button" className="py-0.5 text-indigo-200 hover:underline" title="Split this rung's stake across several selections, each one with the legs already on it" onClick={() => router.push(dutchLadderPath(rung.rolloverId!))} data-testid="dutch-on-rung">
        Dutch instead
      </button>
      <button type="button" className="py-0.5 text-zinc-400 hover:text-white" onClick={onClose}>
        Close
      </button>
      {total != null && (
        <span className="basis-full text-zinc-400" data-testid="add-leg-preview">
          {formatOdds(rung.odds, 2)} → <b className="text-zinc-200">{formatOdds(total, 2)}</b>, pays {formatMoney(Math.round(rung.stake * (total - (rung.money === 'bonus' ? 1 : 0)) * 100) / 100, profitMoney(rung.money))}
        </span>
      )}
      {offPlan.lines}
    </form>
  );
}
