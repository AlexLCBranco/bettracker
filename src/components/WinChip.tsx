// BT-367: "DOUBLE WIN": two or more sides of a dutch won (the words: `multiWinLabel`, src/lib/hits.ts). Plain (no app state): the betkit's cards draw it too.

export const WinChip = ({ text, className = 'ml-1.5' }: { text?: string | null; className?: string }) =>
  text ? <span className={`inline-block whitespace-nowrap rounded bg-emerald-500/20 px-1 align-[1px] text-[10px] font-bold uppercase leading-4 tracking-wide text-emerald-300 ${className}`} title="Sides of this dutch that won" data-testid="multi-win-chip">{text}</span> : null;
