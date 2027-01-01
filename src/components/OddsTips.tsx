'use client';

// BT-293: pointing at odds (or reaching them with Tab) says them both ways, "1.76 · -132", in a small pop-up over the page:
// nothing on the row moves. BT-371: once the mouse rests on the number, and clear of its row and the rows next to it. One pop-up for the whole app (`OddsTips`, in Shell.tsx): a number only carries `oddsTip`.

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { bothOdds } from '@/lib/oddsReadout';
import { clearTop, REST_MS } from './hoverRule';
import { barBottom } from './narrow';

/**
 * What odds on screen carry to get the pop-up. `text`: the number as shown; `hint`: what its tooltip said, now the
 * pop-up's second line; `under`: open under it (out of a table, where a number stands right over this one).
 */
export function oddsTip(text: string, hint?: string, under?: boolean) {
  if (!bothOdds(text)) return hint ? { title: hint } : {};
  // the empty title keeps the browser's own tooltip of the cell from showing over it
  return { title: '', 'data-odds': text, 'data-odds-hint': hint || undefined, 'data-odds-under': under || undefined };
}

/** Odds that are not a box to edit. */
export function Odds({ text, hint, under, testId }: { text: string; hint?: string; under?: boolean; testId?: string }) {
  const tip = oddsTip(text, hint, under);
  return (
    <span {...tip} tabIndex={'data-odds' in tip ? 0 : undefined} data-testid={testId}>
      {text}
    </span>
  );
}

interface Tip {
  el: HTMLElement;
  by: 'pointer' | 'focus';
}

const oddsAt = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>('[data-odds]') : null);

export function OddsTips() {
  const [tip, setTip] = useState<Tip | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    /** The number the mouse is on, its pop-up open or still to come. */
    let on: HTMLElement | null = null;
    let rest: ReturnType<typeof setTimeout> | undefined;
    const point = (el: HTMLElement | null) => {
      if (el === on) return;
      on = el;
      clearTimeout(rest);
      setTip((t) => (t?.by === 'pointer' ? null : t));
      if (el) rest = setTimeout(() => setTip({ el, by: 'pointer' }), REST_MS);
    };
    const over = (e: MouseEvent) => point(oddsAt(e.target));
    const focus = (e: FocusEvent) => {
      const el = oddsAt(e.target);
      if (!el) setTip(null);
      else if (el.matches(':focus-visible')) setTip({ el, by: 'focus' });
    };
    const blur = () => setTip((t) => (t?.by === 'focus' ? null : t));
    const leave = () => point(null);
    const out = () => {
      clearTimeout(rest);
      setTip(null);
    };
    // it follows its number
    const moved = () => setTip((t) => t && { ...t });
    document.addEventListener('mouseover', over);
    document.documentElement.addEventListener('mouseleave', leave);
    document.addEventListener('focusin', focus);
    document.addEventListener('focusout', blur);
    document.addEventListener('keydown', out, true);
    window.addEventListener('scroll', moved, true);
    window.addEventListener('resize', moved);
    return () => {
      clearTimeout(rest);
      document.removeEventListener('mouseover', over);
      document.documentElement.removeEventListener('mouseleave', leave);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('focusout', blur);
      document.removeEventListener('keydown', out, true);
      window.removeEventListener('scroll', moved, true);
      window.removeEventListener('resize', moved);
    };
  }, []);
  useLayoutEffect(() => {
    if (!tip || !box.current) return;
    const { el } = tip;
    const at = el.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h } = box.current;
    box.current.style.left = `${Math.max(8, at.right - w)}px`;
    box.current.style.top = `${clearTop(el, h, el.dataset.oddsUnder != null && !el.closest('tr') ? 'under' : 'over')}px`;
    box.current.style.visibility = el.isConnected && at.bottom > barBottom() + 3 && at.top < window.innerHeight ? 'visible' : 'hidden';
    el.setAttribute('aria-describedby', id);
    return () => el.removeAttribute('aria-describedby');
  }, [tip, id]);
  const text = tip && bothOdds(tip.el.dataset.odds ?? '');
  if (!text) return null;
  return createPortal(
    <div ref={box} id={id} role="tooltip" className="pointer-events-none fixed left-0 top-0 z-40 w-max max-w-64 rounded-[5px] border border-[#2a2f3a] bg-[#05070a] px-2 py-[3px] text-xs leading-[1.45] text-[#e6e8ec] shadow-2xl" data-testid="odds-tip">
      <p className="font-semibold tabular-nums" data-testid="odds-both">
        {text}
      </p>
      {tip.el.dataset.oddsHint && <p className="text-[11px] text-zinc-400">{tip.el.dataset.oddsHint}</p>}
    </div>,
    document.body,
  );
}
