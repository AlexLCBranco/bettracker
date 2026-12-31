// BT-339: "DOUBLE NO BRAINER", "STACKED", BT-340: "AGAIN": outlined, so they are not read as one more NO BRAINER. Plain (no app state): the betkit's cards draw them too.

export function MarkChips({ marks, className = 'ml-1.5' }: { marks?: string[]; className?: string }) {
  return marks?.map((m) => (
    <span key={m} className={`inline-block whitespace-nowrap rounded border border-orange-400/60 px-1 align-[1px] text-[10px] font-bold uppercase leading-[14px] tracking-wide text-orange-300 ${className}`} data-testid="mark-chip">
      {m}
    </span>
  ));
}
