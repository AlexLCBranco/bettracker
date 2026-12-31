import { isBadMark } from '@/lib/badInfo';

// BT-342, BT-343: "WRONG INFO" and "STAT CHANGED" are red.
// BT-339: "DOUBLE NO BRAINER", "STACKED", BT-340: "AGAIN": outlined, so they are not read as one more NO BRAINER. Plain (no app state): the betkit's cards draw them too.

export function MarkChips({ marks, className = 'ml-1.5' }: { marks?: string[]; className?: string }) {
  return marks?.map((m) => (
    <span key={m} className={`inline-block whitespace-nowrap rounded border px-1 align-[1px] text-[10px] font-bold uppercase leading-[14px] tracking-wide ${isBadMark(m) ? 'border-red-400/70 bg-red-500/10 text-red-300' : 'border-orange-400/60 text-orange-300'} ${className}`} data-testid="mark-chip">
      {m}
    </span>
  ));
}
