'use client';

import { useRef, useState } from 'react';
import { asLegs, joinedOdds } from '@/lib/ladderLegs';
import { formatMoney, formatOdds, oddsFromText, profitMoney } from '@/lib/money';
import type { Bet } from '@/lib/types';
import { useApp } from './AppProvider';
import { Autocomplete } from './Autocomplete';
import { OddsInput } from './OddsInput';

/** One more leg on a ladder still playing: what it is and its odds. Stays open for the next one; Esc closes it. */
export function AddLeg({ rung, onAdd, onClose }: { rung: Bet; onAdd(leg: { selection: string; odds: number; sport?: string; noBrainer?: boolean }): void; onClose(): void }) {
  const { suggestFor } = useApp();
  const [text, setText] = useState('');
  const [price, setPrice] = useState('');
  const [nb, setNb] = useState(false);
  const box = useRef<HTMLFormElement>(null);
  const odds = price.trim() ? oddsFromText(price) : null;
  const sport = asLegs(rung).at(-1)!.sport;
  const ready = !!text.trim() && odds != null && odds > 1;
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
        onAdd({ selection: text.trim(), odds: odds!, sport, noBrainer: nb });
        setNb(false);
        setText('');
        setPrice('');
        box.current?.querySelector('input')?.focus();
      }}
    >
      <Autocomplete autoFocus className="field w-48 py-0.5 text-xs" value={text} onChange={setText} getSuggestions={(q) => (q ? suggestFor('selection', q, sport) : [])} placeholder="Jokic 8+ ast" aria-label="New leg" />
      <span className="w-28">
        <OddsInput className="field py-0.5 text-xs" value={price} onChange={setPrice} placeholder="1.64, -156" aria-label="New leg odds" />
      </span>
      <label className="flex items-center gap-1 py-0.5 text-zinc-300">
        <input type="checkbox" checked={nb} onChange={(e) => setNb(e.target.checked)} />
        No brainer
      </label>
      <button type="submit" className="btn py-0.5 text-xs" disabled={!ready}>
        Add leg
      </button>
      <button type="button" className="py-0.5 text-zinc-400 hover:text-white" onClick={onClose}>
        Close
      </button>
      {total != null && (
        <span className="basis-full text-zinc-400" data-testid="add-leg-preview">
          {formatOdds(rung.odds, 2)} → <b className="text-zinc-200">{formatOdds(total, 2)}</b>, pays {formatMoney(Math.round(rung.stake * (total - (rung.money === 'bonus' ? 1 : 0)) * 100) / 100, profitMoney(rung.money))}
        </span>
      )}
    </form>
  );
}
