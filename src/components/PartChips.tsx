'use client';

// BT-94: "Part of game", picked with one click: Full game · 1H · 2H · 1Q · 2Q · 3Q · 4Q · OT · More. More opens one
// small optional "Time left" box, free text as written ("5 min left in 3Q"). BT-337: on football 1H · 2H · ET, and the score coming in.
import { actualHint, otherCount } from '@/lib/had';
import { MIN_TITLE } from '@/lib/minutes';
import type { Leg } from '@/lib/types';
import { PART_LABEL, partsFor, readPart, type GamePart } from '@/lib/part';

/** `score` (BT-362): the pick is on a team: the score coming in, and no minutes. `fromLegs` (BT-267): the bet's row while it has legs: it says what they are on, and is not clicked. */
export function PartChips({ part, timeLeft, onChange, had, onHad, minIn, onMin, estimated, label = 'Part of game', small, fromLegs, football = false, score = football }: { football?: boolean; score?: boolean; fromLegs?: { mixed: string }; had?: string; onHad?(had: string): void; minIn?: string; onMin?(min: string): void; /** The minutes the app worked out from when the bet was saved. */ estimated?: number; part: GamePart | undefined; timeLeft: string | undefined; onChange(part: GamePart, timeLeft: string): void; label?: string; small?: boolean }) {
  const p = readPart(part);
  const parts = partsFor(football, p);
  const box = cameIn(score, football);
  const size = small ? 'px-1.5 py-0 text-[11px]' : 'px-2 py-0.5 text-xs';
  if (fromLegs)
    return (
      <div className="flex flex-wrap items-center gap-1" role="group" aria-label={label} data-testid="part-chips" title="Set by the chips on the legs above">
        {fromLegs.mixed ? (
          <span className="text-xs text-zinc-200" data-testid="part-mixed">Mixed: {fromLegs.mixed}</span>
        ) : (
          parts.map((x) => (
            <button key={x} type="button" disabled aria-pressed={p === x} className={`rounded border ${size} ${p === x ? 'border-emerald-500 bg-emerald-500/15 text-white' : 'border-zinc-800 text-zinc-600'}`}>
              {PART_LABEL[x]}
            </button>
          ))
        )}
        {p === 'more' && timeLeft && <span className="ml-1 text-xs text-zinc-300">{timeLeft}</span>}
        <span className="ml-1 text-xs text-zinc-500">from the legs</span>
      </div>
    );
  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label={label} data-testid="part-chips">
      {parts.map((x) => (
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
          placeholder={football ? '20 min left in 2H' : '5 min left in 3Q'}
          aria-label={`${label}: time left`}
          maxLength={60}
        />
      )}
      {/* BT-207: never on a full game bet, and never a must */}
      {p !== 'full' && onHad && (
        <label className={`ml-1 flex items-center gap-1 text-zinc-400 ${small ? 'text-[11px]' : 'text-xs'}`} title={box.title}>
          {box.name}
          <input className={`field w-14 ${small ? 'py-0 text-[11px]' : 'py-0.5 text-xs'}`} inputMode={box.inputMode} value={had ?? ''} onChange={(e) => onHad(e.target.value)} placeholder={box.placeholder} aria-label={`${label}: ${box.name.toLowerCase()}`} maxLength={7} />
        </label>
      )}
      {/* BT-281 */}
      {p === 'more' && onMin && !score && (
        <label className={`ml-1 flex items-center gap-1 text-zinc-400 ${small ? 'text-[11px]' : 'text-xs'}`} title={MIN_TITLE}>
          Min coming in
          <input className={`field w-12 ${small ? 'py-0 text-[11px]' : 'py-0.5 text-xs'}`} inputMode="decimal" value={minIn ?? ''} onChange={(e) => onMin(e.target.value)} placeholder={estimated == null ? '24' : `${estimated}`} aria-label={`${label}: min coming in`} maxLength={4} />
          {estimated != null && !minIn?.trim() && <span className="text-zinc-500">estimated</span>}
        </label>
      )}
    </div>
  );
}

/** BT-337: the box of what there was when the bet was placed: a player's number, or the score (football's, and BT-362 any team's). */
export const cameIn = (score: boolean, football = false) =>
  score && !football
    ? ({ name: 'Score coming in', placeholder: '48-52', inputMode: 'text', title: 'The score when you placed it, the away team first, as the game is written: 48-52' } as const)
    : score
    ? ({ name: 'Score coming in', placeholder: '0-0', inputMode: 'text', title: 'The score when you placed it, the home team first: 1-0' } as const)
    : ({ name: 'Had coming in', placeholder: '26', inputMode: 'decimal', title: 'What the player already had when you placed it, in the stat of the bet (points, assists…). It gives the game total the bet needs.' } as const);

/** BT-207: which number a "what happened" box wants on part of a game, and the other one once it can be told. */
export function ActualHint({ leg }: { leg: Pick<Leg, 'selection' | 'actual' | 'part' | 'had'> & Partial<Pick<Leg, 'result' | 'sport'>> }) {
  const hint = actualHint(leg.part, leg.sport);
  if (!hint) return null;
  const other = otherCount(leg);
  return (
    <span className="text-[11px] text-zinc-500" data-testid="actual-hint">
      {hint}
      {other && <span className="text-zinc-300"> = {other}</span>}
    </span>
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
