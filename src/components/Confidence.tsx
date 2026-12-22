'use client';

import { CONFIDENCE_HELP, CONFIDENCES, confidenceText, nextConfidence } from '@/lib/confidence';
import type { Bet } from '@/lib/types';

/** BT-157: the five buttons in the bet form; a click on the lit one clears it. */
export function ConfidencePicker({ value, onChange }: { value: number | null; onChange(v: number | null): void }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-zinc-300" role="group" aria-label="Confidence" data-testid="confidence-picker">
      <span>Confidence</span>
      <span className="flex gap-1">
        {CONFIDENCES.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Confidence ${c}`}
            aria-pressed={value === c}
            onClick={() => onChange(nextConfidence(value, c))}
            className={`h-6 w-6 rounded border text-xs font-semibold ${value === c ? 'border-zinc-200 bg-zinc-200 text-zinc-900' : 'border-zinc-700 text-zinc-400 hover:bg-zinc-800'}`}
          >
            {c}
          </button>
        ))}
      </span>
      <span className="text-xs text-zinc-500">{CONFIDENCE_HELP}</span>
    </div>
  );
}

/** "3/5" on the bet's row; nothing when it has none. */
export function ConfidenceMark({ bet }: { bet: Pick<Bet, 'confidence'> }) {
  const text = confidenceText(bet);
  if (!text) return null;
  return (
    <span className="ml-1.5 whitespace-nowrap text-[11px] text-zinc-500" title={`Confidence ${text}`} data-testid="confidence">
      {text}
    </span>
  );
}
