'use client';

// Money won and banked (open rollover shots, never ladders), waiting for its next bet: a top-bar figure with one small
// gauge per shot (how far its odds are toward the 1.80 target), and a list that opens each one on the Bets page.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { formatDayMonth } from '@/lib/dates';
import { formatMoney, formatOdds } from '@/lib/money';
import { bankedItems, bankedTotals, needsText, tierOf, type BankedItem } from '@/lib/rollover';
import { useApp } from './AppProvider';
import { splitOffered } from '@/lib/splitShot';
import { BankedCard } from './BankedCard';
import { useRest } from './hoverRule';
import { PartChip } from './SplitShot';
import { MONEY_TEXT } from './moneyStyle';
import { WhatIfPanel } from './WhatIf';

/** A shot's gauge: filled toward the target (sky), full and brighter once there. */
function Gauge({ it, wide = false }: { it: BankedItem; wide?: boolean }) {
  const p = it.progress;
  const color = p >= 1 ? 'bg-emerald-400' : 'bg-sky-400';
  return (
    <span className={`relative inline-block overflow-hidden rounded-sm bg-zinc-700 ${wide ? 'h-1.5 w-full self-center' : 'h-1 w-3'}`} data-testid="banked-gauge">
      <span className={`absolute inset-y-0 left-0 ${color}`} style={{ width: `${Math.round(p * 100)}%` }} />
    </span>
  );
}

export function BankedBar() {
  const { bets, loaded, units, splitShot } = useApp();
  // BT-49: the shot whose "what if" box is open in the list
  const [whatIf, setWhatIf] = useState<string | null>(null);
  // BT-143: the item focused, or whose "@ 1.50 · 2 bets" the mouse rests on (BT-371), and whose bets the card shows
  const { shown: card, rest, now, off } = useRest<{ id: string; at: HTMLElement; list: HTMLElement }>();
  const router = useRouter();
  const items = useMemo(() => bankedItems(bets), [bets]);
  const totals = useMemo(() => bankedTotals(items), [items]);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  // the list ends at the window's bottom edge and scrolls inside, its first and last lines always in view
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const fit = () => {
      const el = panel.current;
      if (el) el.style.maxHeight = `${Math.max(160, window.innerHeight - el.getBoundingClientRect().top - 8)}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [open]);
  // a "what if" box opened (or grown by its results) low in the list scrolls into view
  const tryBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = tryBox.current;
    if (!whatIf || !el) return;
    const watch = new ResizeObserver(() => el.scrollIntoView({ block: 'nearest' }));
    watch.observe(el);
    return () => watch.disconnect();
  }, [whatIf]);
  if (!loaded || !items.length) return null;
  const shown = items.slice(0, 8);
  const canSplit = new Set(open ? items.filter((it) => splitOffered(it.rolloverId, bets, units.unitSizes[it.money])).map((it) => it.rolloverId) : []);
  const of = (id: string, at: HTMLElement) => ({ id, at, list: at.closest<HTMLElement>('[role=dialog]')! });
  const go = (id: string) => {
    setOpen(false);
    router.push(`/?tab=banked&sel=${encodeURIComponent(`rollover:${id}`)}`);
  };
  return (
    <div ref={box} className="relative slim:order-4">
      <button
        className="flex flex-col whitespace-nowrap half:py-1.5 rounded-md border border-sky-900 px-2 py-0.5 text-left leading-tight hover:border-sky-600"
        aria-label={`Banked: ${items.length}`}
        aria-expanded={open}
        title="Banked: won money waiting for its next bet (click for the list)"
        onClick={() => {
          off();
          setOpen((o) => !o);
        }}
        data-testid="banked"
      >
        <span className="text-[10px] text-sky-300 half:text-xs">
          ⤴ <span data-testid="banked-count">{items.length}</span> <span className="half:hidden">banked</span>
        </span>
        <span className="whitespace-nowrap text-xs font-semibold tabular-nums text-sky-100 half:hidden" data-testid="banked-total">
          {totals.map((t) => (
            <span key={t.money} className={`mr-1.5 last:mr-0 ${MONEY_TEXT[t.money]}`}>
              {formatMoney(t.amount, t.money)}
            </span>
          ))}
        </span>
        <span className="mt-0.5 flex gap-0.5 half:hidden" aria-hidden>
          {shown.map((it) => (
            <Gauge key={it.rolloverId} it={it} />
          ))}
          {items.length > shown.length && <span className="text-[9px] leading-none text-zinc-500">+{items.length - shown.length}</span>}
        </span>
      </button>
      {open && (
        <div ref={panel} role="dialog" aria-label="Banked shots" className="absolute right-0 top-full z-40 mt-1 flex w-[500px] flex-col rounded-md border border-zinc-700 bg-zinc-900 p-2 text-xs shadow-xl" data-testid="banked-panel">
          <p className="px-1 pb-2 text-zinc-400">
            {items.length} banked since the date shown, oldest first · the next bet&apos;s stake is the whole amount
          </p>
          <ul className="grid min-h-0 grid-cols-[auto_1fr_64px_auto_auto] gap-x-2 overflow-y-auto overscroll-contain" data-testid="banked-list">
            {items.map((it) => {
              const tier = tierOf(it.odds);
              return (
                <li key={it.rolloverId} className="col-span-full grid grid-cols-subgrid">
                  {/* one line per shot; pointing at it swaps the date for its buttons */}
                  <div className="group relative col-span-full grid grid-cols-subgrid">
                    <button
                      className="col-span-full grid grid-cols-subgrid items-baseline whitespace-nowrap rounded px-1.5 py-1 text-left group-hover:bg-zinc-800"
                      onClick={() => go(it.rolloverId)}
                      onFocus={(e) => now(of(it.rolloverId, e.currentTarget))}
                      onBlur={off}
                      aria-describedby={card?.id === it.rolloverId && whatIf !== it.rolloverId ? 'banked-card' : undefined}
                      data-testid="banked-item"
                    >
                      <span className={`font-semibold tabular-nums ${MONEY_TEXT[it.money] || 'text-zinc-100'}`}>{formatMoney(it.amount, it.money)}</span>
                      <span
                        className="-mx-1 rounded px-1 text-zinc-400 hover:bg-zinc-700 hover:text-zinc-200"
                        onMouseEnter={(e) => rest(of(it.rolloverId, e.currentTarget.closest('button')!))}
                        onMouseLeave={off}
                        data-testid="banked-odds"
                      >
                        {`@ ${formatOdds(it.odds, 2)}${tier ? ` ${tier}` : ''}${it.legs > 1 ? ` · ${it.legs} bets` : ''}`}
                        <PartChip bets={bets.filter((b) => b.rolloverId === it.rolloverId)} />
                      </span>
                      <Gauge it={it} wide />
                      <span className="text-[10px] text-zinc-500">{needsText(it)}</span>
                      <span
                        className={`min-w-[72px] text-right text-zinc-500 group-focus-within:invisible group-hover:invisible [@media(hover:none)]:invisible ${whatIf === it.rolloverId ? 'invisible' : ''}`}
                        data-testid="banked-since"
                      >
                        {formatDayMonth(it.since)}
                      </span>
                    </button>
                    <span
                      className={`absolute inset-y-0 right-1.5 flex items-center gap-1 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100 ${whatIf === it.rolloverId ? '' : 'opacity-0'}`}
                      data-testid="banked-actions"
                    >
                      {canSplit.has(it.rolloverId) && (
                        <button
                          className="rounded px-1 text-[10px] font-bold leading-4 text-sky-400 hover:bg-sky-500/20 hover:text-sky-100"
                          title="Split in half: two banked shots, each with its own next bet"
                          onClick={() => {
                            off();
                            setWhatIf(null);
                            void splitShot(it.rolloverId);
                          }}
                          data-testid="banked-split"
                        >
                          split
                        </button>
                      )}
                      <button
                        className={`rounded px-1 text-[10px] font-bold leading-4 ${whatIf === it.rolloverId ? 'bg-sky-500/30 text-sky-100' : 'text-sky-400 hover:bg-sky-500/20 hover:text-sky-100'}`}
                        title="What if: try a next-leg odd and see the final shot"
                        aria-label="What if"
                        aria-expanded={whatIf === it.rolloverId}
                        onClick={() => setWhatIf((x) => (x === it.rolloverId ? null : it.rolloverId))}
                        data-testid="banked-whatif-toggle"
                      >
                        what if
                      </button>
                    </span>
                  </div>
                  {card?.id === it.rolloverId && whatIf !== it.rolloverId && <BankedCard id="banked-card" rolloverId={it.rolloverId} item={card.at} list={card.list} />}
                  {whatIf === it.rolloverId && (
                    <div ref={tryBox} className="col-span-full mx-1.5 mb-1 rounded border border-sky-900/60 bg-zinc-950/60 p-1.5">
                      <WhatIfPanel
                        shot={{ odds: it.odds, banked: it.amount, stake: it.stake }}
                        needs={it.needs}
                        money={it.money}
                        unitSize={it.unitSize ?? units.unitSizes[it.money]}
                        onPlace={(next) => {
                          setWhatIf(null);
                          setOpen(false);
                          router.push(`/?tab=banked&sel=${encodeURIComponent(`rollover:${it.rolloverId}`)}&leg=${next}`);
                        }}
                        onClose={() => setWhatIf(null)}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="mt-2 border-t border-zinc-800 px-1 pt-2">
            <Link href="/?tab=banked" className="text-zinc-400 hover:text-white" onClick={() => setOpen(false)}>
              Banked tab →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
