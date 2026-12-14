// BT-104: the small "OT" chip after a bet's result: green when overtime won it, red when it lost it, grey when the bet
// was already decided. Plain (no app state): the betkit's cards draw it too.

import { OVERTIME_HINT, type OvertimeMark } from '@/lib/overtime';

const TONE: Record<OvertimeMark, string> = {
  won: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300',
  lost: 'border-red-500/50 bg-red-500/15 text-red-300',
  decided: 'border-zinc-600 bg-zinc-800 text-zinc-400',
};

export function OvertimeChip({ mark, className = '' }: { mark: OvertimeMark; className?: string }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded border px-1 text-[10px] font-bold leading-4 ${TONE[mark]} ${className}`} title={OVERTIME_HINT[mark]} data-testid="ot-chip" data-ot={mark}>
      OT
    </span>
  );
}
