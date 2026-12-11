'use client';

// BT-94: "Part of game", picked with one click: Full game · 1H · 2H · 1Q · 2Q · 3Q · 4Q · OT · More. More opens one
// small optional "Time left" box, free text as written ("5 min left in 3Q").
import { PART_LABEL, PARTS, readPart, type GamePart } from '@/lib/part';

export function PartChips({ part, timeLeft, onChange, label = 'Part of game', small }: { part: GamePart | undefined; timeLeft: string | undefined; onChange(part: GamePart, timeLeft: string): void; label?: string; small?: boolean }) {
  const p = readPart(part);
  const size = small ? 'px-1.5 py-0 text-[11px]' : 'px-2 py-0.5 text-xs';
  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label={label} data-testid="part-chips">
      {PARTS.map((x) => (
        <button
          key={x}
          type="button"
          aria-pressed={p === x}
          className={`rounded border ${size} ${p === x ? 'border-emerald-500 bg-emerald-500/15 text-white' : 'border-zinc-700 text-zinc-400 hover:text-white'}`}
          onClick={() => onChange(x, x === 'more' ? (timeLeft ?? '') : '')}
        >
          {PART_LABEL[x]}
        </button>
      ))}
      {p === 'more' && (
        <input
          className={`field ml-1 w-44 ${small ? 'py-0 text-[11px]' : 'py-0.5 text-xs'}`}
          value={timeLeft ?? ''}
          onChange={(e) => onChange('more', e.target.value)}
          placeholder="5 min left in 3Q"
          aria-label={`${label}: time left`}
          maxLength={60}
        />
      )}
    </div>
  );
}

/** The small tag on a bet's (or leg's) muted line: "2H", "More · 5 min left in 3Q". */
export function PartTag({ text }: { text: string }) {
  return (
    <span className="font-semibold text-sky-300/80" data-testid="part-tag">
      {text}
    </span>
  );
}
