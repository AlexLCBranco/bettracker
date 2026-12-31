'use client';

// BT-332: Analytics' search box, and the Overview's row of chips. What there is to find is src/lib/analyticsSections.ts.

import { useEffect, useRef, useState } from 'react';
import { findSections, SECTIONS, TAB_LABEL, type Section, type Tab } from '@/lib/analyticsSections';
import { useApp } from './AppProvider';
import { useView } from './useView';

export function FindStat({ go }: { go(s: Section): void }) {
  const [text, setText] = useState('');
  const [at, setAt] = useState(0);
  const [open, setOpen] = useState(false);
  const found = findSections(text);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
  }, [at]);
  const type = (v: string) => {
    setText(v);
    setAt(0);
    setOpen(true);
  };
  const pick = (s: Section) => {
    type('');
    go(s);
  };
  const shown = open && !!text.trim();
  return (
    <div className="relative" onBlur={() => setOpen(false)}>
      <input
        type="search"
        className="field w-52 py-1 text-xs"
        placeholder="Find a stat"
        aria-label="Find a stat"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={shown}
        aria-controls="found-stats"
        aria-activedescendant={shown && found[at] ? `found-${at}` : undefined}
        autoComplete="off"
        value={text}
        onChange={(e) => type(e.target.value)}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            type('');
          } else if (e.key === 'Enter' && found[at]) {
            e.preventDefault();
            e.currentTarget.blur();
            pick(found[at]);
          } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && found.length) {
            e.preventDefault();
            setAt((at + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length);
          }
        }}
      />
      {shown && (
        <ul ref={list} id="found-stats" role="listbox" aria-label="Stats found" className="absolute right-0 z-40 mt-1 max-h-80 w-80 overflow-y-auto rounded-md border border-zinc-700 bg-zinc-900 py-1 text-sm shadow-xl">
          {found.length === 0 && <li className="px-3 py-1.5 text-zinc-500">No stat by that name</li>}
          {found.map((s, i) => (
            // the box keeps the focus until the click is done
            <li key={s.id} id={`found-${i}`} role="option" aria-selected={i === at} className={`flex cursor-pointer items-baseline justify-between gap-3 px-3 py-1.5 ${i === at ? 'bg-zinc-800 text-white' : 'text-zinc-200'}`} onMouseDown={(e) => e.preventDefault()} onMouseMove={() => setAt(i)} onClick={() => pick(s)}>
              <span>{s.name}</span>
              <span className="shrink-0 text-xs text-zinc-500">{TAB_LABEL[s.tab]}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** `without`: sections not drawn now. */
export function SectionChips({ go, without }: { go(s: Section): void; without: string[] }) {
  return (
    <nav aria-label="Jump to" className="sticky top-(--bar) z-20 -mt-4 flex flex-wrap gap-1 bg-background py-2" data-testid="section-chips">
      {SECTIONS.filter((s) => s.chip && !without.includes(s.name)).map((s) => (
        <button key={s.id} type="button" className="chip px-2 text-xs" title={`Go to ${s.name}`} onClick={() => go(s)}>
          {s.chip}
        </button>
      ))}
    </nav>
  );
}

/** A tab is drawn a moment after the click: this many frames are waited for a section. */
const FRAMES = 60;

/** Lands on a section: the page scrolls to it and it flashes once. The section is a step of ← →: going back to it lands on it again. */
export function useLanding(tab: Tab): (s: Section) => void {
  const { notify } = useApp();
  const [id, setId] = useView<string | null>('section', null);
  // the same one asked for twice
  const [asked, setAsked] = useState(0);
  const done = useRef<string | null>(null);
  useEffect(() => {
    const s = SECTIONS.find((x) => x.id === id);
    if (!s) return void (done.current = null);
    const key = `${id}|${asked}`;
    if (s.tab !== tab || done.current === key) return;
    let frame = 0;
    let left = FRAMES;
    const land = () => {
      const el = document.querySelector<HTMLElement>(s.at);
      if (!el) {
        if (left-- > 0) frame = requestAnimationFrame(land);
        else {
          done.current = key;
          notify(`${s.name}: nothing to show yet`);
        }
        return;
      }
      done.current = key;
      const over = [document.querySelector('header'), document.querySelector('[data-testid=section-chips]')].reduce((h, x) => h + (x?.getBoundingClientRect().height ?? 0), 0);
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - over - 12 });
      el.classList.remove('found-flash');
      void el.offsetWidth;
      el.classList.add('found-flash');
      el.addEventListener('animationend', () => el.classList.remove('found-flash'), { once: true });
    };
    frame = requestAnimationFrame(land);
    return () => cancelAnimationFrame(frame);
  }, [id, asked, tab, notify]);
  return (s) => {
    setId(s.id);
    setAsked((n) => n + 1);
  };
}
