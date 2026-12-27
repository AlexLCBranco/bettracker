// BT-256: "20+ lead" / "2-goal lead" after a result: a pregame moneyline that won early (src/lib/earlyLead.ts). Plain (no app
// state): the betkit's cards draw it too.

export function LeadChip({ text, title, className = '' }: { text: string; title?: string; className?: string }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded border border-emerald-500/50 bg-emerald-500/15 px-1 text-[10px] font-bold leading-4 text-emerald-300 ${className}`} title={title ?? 'Won early: the team led by enough (pregame moneyline)'} data-testid="lead-chip">
      {text}
    </span>
  );
}
