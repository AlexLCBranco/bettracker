'use client';

// BT-254: the Situation box of the bet form, the rung builder and the dutch form: "Pregame" is off while the bet is on a
// part of the game that is only there once the game is on.
import { ONLY_LIVE } from '@/lib/onlyLive';
import { SITUATIONS, type Situation } from '@/lib/types';

/** `value`: what will be saved; `onlyLive`: it cannot be Pregame. */
export function SituationSelect({ value, onlyLive, onChange, label }: { value: Situation; onlyLive: boolean; onChange(s: Situation): void; label: string }) {
  return (
    <select className="field" value={value} onChange={(e) => onChange(e.target.value as Situation)} aria-label={label} title={onlyLive ? ONLY_LIVE : undefined}>
      {SITUATIONS.map((s) => (
        <option key={s} value={s} disabled={onlyLive && s === 'pregame'} className="disabled:text-zinc-600" title={onlyLive && s === 'pregame' ? ONLY_LIVE : undefined}>
          {s === 'pregame' ? 'Pregame' : 'Live'}
        </option>
      ))}
    </select>
  );
}
