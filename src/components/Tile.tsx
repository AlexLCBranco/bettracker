import type { ReactNode } from 'react';

/** BT-214: what a click on a number opens: `data-figure` names it, for the popup to stand under it (BetsPopup). */
export interface Opens {
  figure: string;
  open: boolean;
  onClick(): void;
}

/** One figure in a box: its label, the number, and a line under it (Analytics; BT-139: the Ladders page's record). */
export function Tile({ label, value, sub, testId, opens }: { label: string; value: ReactNode; sub: ReactNode; testId: string; opens?: Opens }) {
  const inside = (
    <>
      <span className="block text-xs text-zinc-400">{label}</span>
      <span className="mt-1 block text-2xl font-bold tabular-nums" data-testid={`${testId}-value`}>
        {value}
      </span>
      <span className="mt-0.5 block text-xs text-zinc-500">{sub}</span>
    </>
  );
  const box = 'rounded-lg border p-4';
  if (!opens)
    return (
      <div className={`${box} border-zinc-800`} data-testid={testId}>
        {inside}
      </div>
    );
  return (
    <button
      type="button"
      className={`${box} block w-full text-left align-top hover:border-zinc-500 hover:bg-zinc-900/60 ${opens.open ? 'border-zinc-500 bg-zinc-900/60' : 'border-zinc-800'}`}
      title="Show the bets behind it"
      aria-haspopup="dialog"
      aria-expanded={opens.open}
      data-figure={opens.figure}
      onClick={opens.onClick}
      data-testid={testId}
    >
      {inside}
    </button>
  );
}
