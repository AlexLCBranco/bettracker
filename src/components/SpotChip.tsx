// BT-333: a pick's spot, a small grey chip after it. Plain (no app state): the betkit's cards draw it too.

export function SpotChip({ spot, className = 'ml-1.5' }: { spot?: string; className?: string }) {
  if (!spot) return null;
  return (
    <span className={`rounded bg-zinc-700/60 px-1 align-[1px] text-[10px] font-medium leading-4 text-zinc-300 [overflow-wrap:anywhere] ${className}`} title="Spot: the kind of situation it was" data-testid="spot-chip">
      {spot}
    </span>
  );
}
