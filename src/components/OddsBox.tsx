'use client';

// BT-77: a small "Odds" box in the top bar, on every page: type odds in any format and read the decimal odds, the
// tier and (for decimal) the American form as you type. O jumps to it, Esc clears it and leaves. It never changes a
// bet. The readout hangs under the box, so the top bar keeps its height.
// BT-79: "Place this bet" next to the readout (and Enter) opens the New bet form with those odds filled in. Nothing
// is saved until the form is.
// BT-124: "Add to a banked bet" beside it lists the banked shots with the total odds each would reach. Esc or a click outside closes the list.
// BT-320: a click anywhere on a line only ticks it; the button under the list opens the ticked shot's next leg ("+ Add leg")
// with the typed odds filled in, or (BT-260) one window for several: the same bet on each, typed once.

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { bankChoices } from '@/lib/bankInto';
import { formatMoney, formatOdds } from '@/lib/money';
import { oddsReadout, placeOdds } from '@/lib/oddsReadout';
import { useApp } from './AppProvider';
import { MONEY_TEXT } from './moneyStyle';

/** The key that jumps to the box (listed under "?" on the Bets page). */
export const ODDS_KEY = 'o';
const EVENT = 'bettracker:odds-box';
export const focusOddsBox = () => window.dispatchEvent(new Event(EVENT));

export function OddsBox() {
  const { openNew, bets, loaded } = useApp();
  const path = usePathname();
  const router = useRouter();
  const [text, setText] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const focus = () => {
      ref.current?.focus();
      ref.current?.select();
    };
    window.addEventListener(EVENT, focus);
    return () => window.removeEventListener(EVENT, focus);
  }, []);
  const readout = oddsReadout(text);
  // BT-124: the banked shots these odds can go on
  const next = readout?.ok ? Number(placeOdds(text)) : null;
  const choices = useMemo(() => (loaded && next != null && next > 1 ? bankChoices(bets, next) : []), [bets, loaded, next]);
  const [picking, setPicking] = useState(false);
  const [ticks, setTicks] = useState<string[]>([]);
  const ticked = choices.map((c) => c.item.rolloverId).filter((id) => ticks.includes(id));
  const tick = (id: string) => setTicks((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]));
  const wrap = useRef<HTMLDivElement>(null);
  const showPick = picking && choices.length > 0;
  useEffect(() => {
    if (!showPick) return;
    const away = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setPicking(false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      setPicking(false);
    };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc, true);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc, true);
    };
  }, [showPick]);
  const bankInto = ([first, ...also]: string[], odds: number) => {
    setPicking(false);
    setTicks([]);
    setText('');
    ref.current?.blur();
    router.push(`/?tab=banked&sel=${encodeURIComponent(`rollover:${first}`)}&leg=${odds}${also.length ? `&also=${encodeURIComponent(also.join(','))}` : ''}`);
  };
  // BT-79: the New bet form with these odds; from another page, on the Bets page
  const place = () => {
    const odds = placeOdds(text);
    if (odds == null) return;
    setText('');
    ref.current?.blur();
    openNew({ odds });
    if (path !== '/') router.push('/');
  };
  return (
    <div ref={wrap} className="relative shrink-0">
      <input
        ref={ref}
        className="field h-8 w-24 py-0 text-xs"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setPicking(false);
          setTicks([]);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            place();
            return;
          }
          if (e.key !== 'Escape') return;
          e.preventDefault();
          e.stopPropagation();
          if (showPick) return setPicking(false);
          setText('');
          ref.current?.blur();
        }}
        placeholder="Odds (O)"
        aria-label="Odds converter"
        title="Odds in any format (-210, 4/9, 1,48): the decimal odds as you type. Several with ; are multiplied. Enter opens New bet with these odds. O jumps here, Esc clears"
        autoComplete="off"
        spellCheck={false}
        data-testid="odds-box"
      />
      {readout && (
        <div className={`absolute left-0 top-full z-40 mt-1 flex items-center gap-2 whitespace-nowrap rounded-md border bg-zinc-900 px-2 py-1 text-xs font-semibold tabular-nums shadow-lg ${readout.ok ? 'border-zinc-700 text-zinc-100' : 'border-red-800 text-red-300'}`}>
          <span role="status" data-testid="odds-readout">
            {readout.text}
          </span>
          {readout.ok && (
            <button
              type="button"
              className="rounded bg-sky-600/20 px-1.5 py-0.5 font-semibold text-sky-300 hover:bg-sky-600/40 hover:text-sky-100"
              onClick={place}
              title="Opens New bet with these odds filled in (Enter). Nothing is saved until you save the form."
              data-testid="odds-place"
            >
              Place this bet
            </button>
          )}
          {readout.ok && choices.length > 0 && (
            <button
              type="button"
              className={`rounded px-1.5 py-0.5 font-semibold ${showPick ? 'bg-sky-500/30 text-sky-100' : 'bg-sky-600/20 text-sky-300 hover:bg-sky-600/40 hover:text-sky-100'}`}
              onClick={() => {
                setTicks([]);
                setPicking((p) => !p);
              }}
              aria-expanded={showPick}
              title="Put these odds on a banked bet as its next leg: tick one or several in the list"
              data-testid="odds-bank"
            >
              Add to a banked bet
            </button>
          )}
        </div>
      )}
      {readout?.ok && showPick && (
        <div role="dialog" aria-label="Add to a banked bet" className="absolute left-0 top-full z-50 mt-9 w-[440px] rounded-md border border-zinc-700 bg-zinc-900 p-2 text-xs shadow-xl" data-testid="odds-bank-list">
          <p className="px-1 pb-2 text-zinc-400">
            Banked, newest first · @ {formatOdds(next!, 2)} as the next leg
          </p>
          <ul className="max-h-[60vh] space-y-1 overflow-y-auto">
            {choices.map(({ item, label, result }) => (
              <li key={item.rolloverId}>
                <label
                  className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 focus-within:bg-zinc-800 hover:bg-zinc-800"
                  title="Tick one or several, then press the button below"
                  data-testid="odds-bank-item"
                  data-rollover-id={item.rolloverId}
                >
                  <input
                    type="checkbox"
                    className="shrink-0"
                    checked={ticks.includes(item.rolloverId)}
                    onChange={() => tick(item.rolloverId)}
                    onKeyDown={(e) => {
                      // Space is the box's own key
                      if (e.key !== 'Enter') return;
                      e.preventDefault();
                      e.stopPropagation();
                      if (!e.repeat) tick(item.rolloverId);
                    }}
                    aria-label={`Tick ${label || 'banked bet'}`}
                  />
                  <span className="min-w-0 flex-1 truncate text-zinc-200" data-testid="odds-bank-label">
                    {label || 'Banked bet'}
                  </span>
                  <span className={`shrink-0 font-semibold tabular-nums ${MONEY_TEXT[item.money] || 'text-zinc-100'}`}>{formatMoney(item.amount, item.money)}</span>
                  <span className="shrink-0 tabular-nums text-zinc-400">@ {formatOdds(item.odds, 2)}</span>
                  <span className="shrink-0 tabular-nums text-zinc-500">→</span>
                  <span className="shrink-0 font-semibold tabular-nums text-zinc-100" data-testid="odds-bank-total">
                    {formatOdds(result.odds, 2)}
                    {result.tier && <span className="ml-1 rounded bg-sky-500/15 px-1 text-[10px] font-bold uppercase leading-4 tracking-wide text-sky-200">{result.tier}</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {ticked.length > 0 && (
            <button type="button" className="btn btn-primary mt-2 w-full justify-center" onClick={() => bankInto(ticked, next!)} title={ticked.length === 1 ? "Opens this bet's next leg with these odds filled in. Nothing is saved until you save the form." : 'Opens the bet window once: saving puts the bet on each ticked one, with its own banked money'} data-testid="odds-bank-many">
              Add to {ticked.length} banked {ticked.length === 1 ? 'bet' : 'bets'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
