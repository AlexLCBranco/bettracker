'use client';

import { useState } from 'react';
import { cleanTag, SPECIAL_LABEL, toggleTag, TV_LABEL } from '@/lib/occasion';

// BT-120: the "TV game" and "Special game" tick boxes (New bet, Edit bet, Log dutch, quick add) and their small tags.
// Sky blue, so they never read as the yellow no brainer mark or a red label.

const TAG = 'inline-block whitespace-nowrap rounded bg-sky-400/20 px-1 align-[1px] text-[10px] font-bold uppercase leading-4 tracking-wide text-sky-200';

/** The small tags beside "No brainer" on a row (each occasion, "TV"); nothing when there are none. */
export function OccasionChips({ tags }: { tags: string[] }) {
  if (!tags.length) return null;
  return (
    <>
      {tags.map((t) => (
        <span key={t} className={`ml-1.5 ${TAG}`} title={t === 'TV' ? TV_LABEL : `${SPECIAL_LABEL}: ${t}`} data-testid="occasion-chip">
          {t}
        </span>
      ))}
    </>
  );
}

/** The two tick boxes, to sit on a line of tick boxes. `tvTitle`: where an automatic tick came from. */
export function OccasionTicks({ tv, onTv, special, onSpecial, tvTitle, compact }: { tv: boolean; onTv: (on: boolean) => void; special: string[] | null; onSpecial: (s: string[] | null) => void; tvTitle?: string; compact?: boolean }) {
  const cls = `flex w-fit items-center gap-1.5 ${compact ? 'whitespace-nowrap text-xs text-zinc-400' : 'text-sm text-zinc-300'}`;
  return (
    <>
      <label className={cls} title={tvTitle || 'The game is on (US national) TV'}>
        <input type="checkbox" checked={tv} onChange={(e) => onTv(e.target.checked)} aria-label={TV_LABEL} />
        {TV_LABEL}
      </label>
      <label className={cls} title="A special occasion: Christmas Day, NBA Cup, against his old team ... (pick them in the list that opens)">
        {/* unticking clears the occasions chosen */}
        <input type="checkbox" checked={special != null} onChange={(e) => onSpecial(e.target.checked ? [] : null)} aria-label={SPECIAL_LABEL} />
        {SPECIAL_LABEL}
      </label>
    </>
  );
}

/** The list "Special game" opens: the occasions to tick (more than one allowed) and "add your own". */
export function SpecialList({ special, choices, onChange }: { special: string[]; choices: string[]; onChange: (s: string[]) => void }) {
  const [own, setOwn] = useState('');
  // entries added here stay in the list when unticked (until they are saved on a bet they are not remembered)
  const [added, setAdded] = useState<string[]>([]);
  const shown = [...choices, ...added.filter((a) => !choices.some((c) => c.toLowerCase() === a.toLowerCase()))];
  const on = (c: string) => special.some((s) => s.toLowerCase() === c.toLowerCase());
  const add = () => {
    const t = cleanTag(own);
    if (!t) return;
    if (!on(t)) onChange(toggleTag(special, t));
    setAdded((a) => [...a, t]);
    setOwn('');
  };
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-sky-500/30 bg-sky-500/5 px-3 py-1.5 text-xs text-zinc-300" role="group" aria-label="Special game occasions" data-testid="special-list">
      {shown.map((c) => (
        <label key={c} className="flex items-center gap-1 whitespace-nowrap">
          <input type="checkbox" checked={on(c)} onChange={() => onChange(toggleTag(special, c))} aria-label={c} />
          {c}
        </label>
      ))}
      <span className="flex items-center gap-1">
        <input
          className="field w-36 py-0.5 text-xs"
          value={own}
          placeholder="add your own"
          aria-label="Add your own occasion"
          title="Typed here and added with Enter: ticked now, and offered in this list next time"
          onChange={(e) => setOwn(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
              e.preventDefault();
              e.stopPropagation();
              add();
            }
          }}
        />
        <button type="button" className="btn px-1.5 py-0.5 text-xs" disabled={!cleanTag(own)} onClick={add} aria-label="Add occasion">
          +
        </button>
      </span>
    </div>
  );
}
