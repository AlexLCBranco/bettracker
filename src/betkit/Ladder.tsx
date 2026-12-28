// BT-147: one ladder for the gauntlet whiteboard: its name and labels, its goal bar, a header line per rung with
// its bets indented under it (BT-205), then what is next. Rows of one height with their columns in line, as the day's rows
// (./Rows.tsx); nothing is cut, a long text wraps and only its row grows. Read only. What it says is
// src/lib/ladderCard.ts.

import type { ReactNode } from 'react';
import { GoalBarLine } from '@/components/GoalBar';
import { MONEY_TEXT } from '@/components/moneyStyle';
import { LeadChip } from '@/components/LeadChip';
import { OvertimeChip } from '@/components/OvertimeChip';
import { TONE_RAIL } from '@/components/tone';
import type { LadderCardData, LadderRow } from '@/lib/ladderCard';
import type { LabelTones } from '@/lib/labelTone';
import { afterPick, Marks, NoBrainer, Pill, signTone } from './Cards';
import { ROW_HEIGHT, When } from './Rows';

/** Rung, bet, LIVE or PRE, odds, stake, result, in CSS px. */
const COLUMNS = '44px 220px 36px 52px 96px 116px';

/** Every link leaves the whiteboard where it is. */
export const A = ({ href, id, children }: { href: string; id: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer" className="underline decoration-zinc-600 underline-offset-2" data-testid={id}>
    {children}
  </a>
);

const isGrey = (r: LadderRow) => r.kind === 'skipped' || r.kind === 'planned';

/** BT-205: a gap before each rung's header, and before the skipped or planned lines that follow a rung's block. */
const gapBefore = (r: LadderRow, prev?: LadderRow) => !!prev && (r.kind === 'rung' || (isGrey(r) && !isGrey(prev)));

function Row({ row: r }: { row: LadderRow }) {
  const rung = r.kind === 'rung';
  const grey = isGrey(r);
  return (
    <div
      className={`grid items-center gap-x-2 border-t px-2.5 py-[3px] text-xs leading-[18px] tabular-nums [overflow-wrap:anywhere] ${rung ? 'border-t-zinc-600' : 'border-t-zinc-800'} ${TONE_RAIL[grey ? 'pending' : r.pill.tone]} ${grey ? 'opacity-55' : ''} ${rung ? 'bg-zinc-800' : ''}`}
      style={{ gridTemplateColumns: COLUMNS, minHeight: ROW_HEIGHT }}
      data-testid="ladder-row"
      data-kind={r.kind}
    >
      <span className="whitespace-nowrap text-[11px] font-semibold text-zinc-300" data-col="number">{r.number && `Rung ${r.number}`}</span>
      <span className={rung ? 'text-[13px] font-semibold' : r.kind === 'leg' ? 'ml-2 border-l border-zinc-600 pl-3 text-zinc-300' : 'text-zinc-300'} data-col="bet">
        {r.url ? <A href={r.url} id={`ladder-${r.kind}`}>{r.text}</A> : r.text}
        {r.actual && <span className="font-normal text-zinc-400">{` ${afterPick(r.actual, '· ')}`}</span>}
        {r.noBrainer && <NoBrainer />}
        {r.note && <span className="block text-[11px] leading-4 text-zinc-400">{r.note}</span>}
      </span>
      <span data-col="when">
        <When situation={r.situation} />
      </span>
      <span className={`text-right ${rung ? 'font-bold' : 'text-zinc-400'}`} data-col="odds">{r.odds}</span>
      <span className={`text-right ${rung ? `font-semibold ${MONEY_TEXT[r.money ?? 'real'] || 'text-zinc-300'}` : 'text-zinc-400'}`} data-col="stake">{r.stake}</span>
      <span data-col="result">
        <Pill pill={r.pill} small />
        {r.lead && <LeadChip text={r.lead} className="ml-1" />}
        {r.overtime && <OvertimeChip mark={r.overtime} className="ml-1" />}
        {r.cashout && <span className={`block text-[11px] leading-4 ${signTone(r.cashout.net)}`} title={r.cashout.text}>{r.cashout.netText}</span>}
      </span>
    </div>
  );
}

export function Ladder({ ladder: l, tones, hideSplits }: { ladder: LadderCardData; tones: LabelTones; hideSplits: boolean }) {
  const rows = hideSplits ? l.rows.filter((r) => r.kind !== 'leg') : l.rows;
  return (
    <div className="overflow-hidden rounded-lg border border-zinc-700 bg-zinc-900 font-sans text-zinc-100" style={{ width: 'max-content' }} data-testid="ladder-card" data-state={l.state}>
      {/* as wide as the rows, whatever its words are */}
      <div className="px-3 py-2" style={{ width: 0, minWidth: '100%' }}>
        <div className="flex items-start justify-between gap-2">
          <span className="text-sm font-semibold leading-5 [overflow-wrap:anywhere]">
            <A href={l.url} id="ladder-name">{l.title}</A>
            <span className="ml-1.5 inline-flex flex-wrap gap-1 align-middle">
              <Marks card={l} tones={tones} />
            </span>
          </span>
          <Pill pill={l.pill} />
        </div>
        {l.from && (
          <div className="text-xs text-zinc-400 [overflow-wrap:anywhere]" data-testid="ladder-origin">
            Started from: <A href={l.from.url} id="ladder-from">{`${l.from.name} · ${l.from.how}`}</A>
          </div>
        )}
        {l.bars.map((b) => (
          <GoalBarLine key={b.bar.kind} bar={b.bar} text={b.text} />
        ))}
      </div>
      {rows.flatMap((r, i) => [
        gapBefore(r, rows[i - 1]) && <div key={`gap-${i}`} aria-hidden className="border-t border-t-zinc-800" style={{ height: ROW_HEIGHT / 2 }} data-testid="ladder-gap" />,
        <Row key={i} row={r} />,
      ])}
      {!l.rows.length && (
        <div className="flex items-center border-t border-t-zinc-700 px-3 text-xs text-zinc-400" style={{ width: 340, minHeight: ROW_HEIGHT }} data-testid="ladder-empty">
          No bets on this ladder yet
        </div>
      )}
      <div className="border-t border-t-zinc-700 px-3 py-2 text-xs tabular-nums text-indigo-200 [overflow-wrap:anywhere]" style={{ width: 0, minWidth: '100%' }} data-testid="ladder-next">
        {l.line}
      </div>
    </div>
  );
}
