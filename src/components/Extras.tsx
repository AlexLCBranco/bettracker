'use client';

// BT-257: under "What happened": the numbers behind it, his own "Potential assists" box, and the number he typed that the box
// score has otherwise. What they say is src/lib/extras.ts. In the bets table and in the panel at the right.

import { useState } from 'react';
import { checkText, extraLines, onAssists, type BoxCheck } from '@/lib/extras';
import { finalNumber } from '@/lib/line';
import type { Leg } from '@/lib/types';
import { useApp } from './AppProvider';

type At = { bet: string; i: number };

/** The numbers, a line each; nothing before the game. `leg`: with its own words (a solo's are its bet's). `row`: under a row, which says the minutes beside the pick (BT-281). */
export function Extras({ leg, at, row }: { leg: Leg; at: At; row?: boolean }) {
  const lines = extraLines({ ...leg, facts: { ...leg.facts, pot: undefined, ...(row ? { min: undefined } : {}) } });
  const asks = onAssists(leg) && !!(leg.actual.trim() || leg.facts?.box || leg.facts?.pot != null);
  if (!lines.length && !asks) return null;
  return (
    <div className="text-[11px] leading-4 tabular-nums text-zinc-500 [overflow-wrap:anywhere]" data-rung-more data-testid="extras">
      {lines.map((l, i) => (
        <div key={l}>
          {l}
          {asks && i === 0 && ' · '}
          {asks && i === 0 && <Potential key={leg.facts?.pot ?? ''} pot={leg.facts?.pot} at={at} />}
        </div>
      ))}
      {asks && !lines.length && <Potential key={leg.facts?.pot ?? ''} pot={leg.facts?.pot} at={at} />}
    </div>
  );
}

function Potential({ pot, at }: { pot: number | undefined; at: At }) {
  const { setPotential } = useApp();
  const was = pot == null ? '' : String(pot);
  const [text, setText] = useState(was);
  const save = () => {
    const n = text.trim() === '' ? null : /^\d{1,3}$/.test(text.trim()) ? Number(text) : undefined;
    if (n === undefined) return setText(was);
    if (n !== (pot ?? null)) setPotential(at.bet, at.i, n);
  };
  return (
    <label className="whitespace-nowrap">
      Potential assists{' '}
      <input
        className="w-8 rounded border border-zinc-700 bg-transparent px-1 text-center text-zinc-300 outline-none focus:border-zinc-400"
        inputMode="numeric"
        value={text}
        aria-label="Potential assists"
        title="Typed by hand; Enter saves"
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        onChange={(e) => setText(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== 'Escape') return;
          e.preventDefault();
          e.stopPropagation();
          if (e.key === 'Escape') setText(was);
          else save();
        }}
      />
    </label>
  );
}

const number = (text: string) => finalNumber(text) ?? text;

/** "Use 26" and "Keep 24". */
export function BoxButtons({ check, at }: { check: BoxCheck; at: At }) {
  const { answerBox } = useApp();
  const button = (label: string, title: string, use: boolean) => (
    <button
      type="button"
      className="whitespace-nowrap rounded border border-amber-400/40 px-1 text-[11px] font-semibold leading-4 text-amber-200 hover:bg-amber-400/15"
      title={title}
      onClick={(e) => {
        e.stopPropagation();
        answerBox(at.bet, at.i, use);
      }}
    >
      {label}
    </button>
  );
  return (
    <span className="inline-flex gap-1.5">
      {button(check.fixed ? 'Use it' : `Use ${number(check.says)}`, 'Write the box score’s number on every bet on this with yours, and settle them by it', true)}
      {button(check.fixed ? 'Keep' : `Keep ${number(check.typed)}`, 'Leave the number as you typed it, and do not ask again', false)}
    </span>
  );
}

/** Beside "What happened", in amber. */
export const BoxCheckMark = ({ check, at }: { check: BoxCheck; at: At }) => (
  <span className="ml-1.5 text-xs text-amber-300" data-testid="box-check">
    {checkText(check)} <BoxButtons check={check} at={at} />
  </span>
);
