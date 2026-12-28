'use client';

// BT-293: pointing at odds (or reaching them with Tab) says them both ways, "1.76 · -132", in a small pop-up over the page:
// nothing on the row moves. One pop-up for the whole app (`OddsTips`, in Shell.tsx): a number only carries `oddsTip`.

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { bothOdds } from '@/lib/oddsReadout';

const GAP = 4;
/** The top bar, which the pop-up never goes under. */
const BAR = 60;

/**
 * What odds on screen carry to get the pop-up. `text`: the number as shown; `hint`: what its tooltip said, now the
 * pop-up's second line; `under`: open under it (a number stands right over this one).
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
    const over = (e: MouseEvent) => {
      const el = oddsAt(e.target);
      setTip((t) => (el ? (t?.el === el ? t : { el, by: 'pointer' }) : t?.by === 'pointer' ? null : t));
    };
    const focus = (e: FocusEvent) => {
      const el = oddsAt(e.target);
      if (!el) setTip(null);
      else if (el.matches(':focus-visible')) setTip({ el, by: 'focus' });
    };
    const blur = () => setTip((t) => (t?.by === 'focus' ? null : t));
    const leave = () => setTip((t) => (t?.by === 'pointer' ? null : t));
    const out = () => setTip(null);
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
    const over = at.top - GAP - h;
    const under = at.bottom + GAP;
    const down = over < BAR || (el.dataset.oddsUnder != null && under + h <= window.innerHeight);
    box.current.style.left = `${Math.max(8, at.right - w)}px`;
    box.current.style.top = `${down ? under : over}px`;
    box.current.style.visibility = el.isConnected && at.bottom > BAR && at.top < window.innerHeight ? 'visible' : 'hidden';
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
