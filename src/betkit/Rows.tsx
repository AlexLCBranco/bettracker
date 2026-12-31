// BT-144: a day's bets as rows in one list, the look the gauntlet whiteboard shows: every row the same height and the
// same columns (LIVE or PRE, the bet, the game, odds, stake, result), a dutch, a rollover, a ladder or a combination with
// one indented row per piece under it. Nothing is cut: a long text wraps inside its column and only that row grows.
// What the rows say is src/lib/cards.ts, as for the cards (./Cards.tsx).

import type { ReactNode } from 'react';
import { MONEY_TEXT } from '@/components/moneyStyle';
import { LeadChip } from '@/components/LeadChip';
import { MarkChips } from '@/components/MarkChip';
import { OvertimeChip } from '@/components/OvertimeChip';
import { SpotChip } from '@/components/SpotChip';
import { SITUATION_TAG, SITUATION_TEXT, SITUATION_TONE } from '@/components/situationStyle';
import { TONE_RAIL } from '@/components/tone';
import type { BetCard, CardCashout, CardLine } from '@/lib/cards';
import type { LabelTones } from '@/lib/labelTone';
import type { Situation } from '@/lib/types';
import { afterPick, CardTag, drawnLines, Extras, Marks, NoBrainer, Pill, signTone } from './Cards';

/** The columns' widths and a row's least height (two lines of text), in CSS px. */
const COLUMNS = '36px 330px 200px 60px 108px 164px';
export const ROW_HEIGHT = 44;

/** LIVE or PRE; a group with both kinds has both, one over the other. (An answer kept from before BT-144 has none.) */
export function When({ situation }: { situation?: Situation | 'mixed' }) {
  const list: Situation[] = situation === 'mixed' ? ['pregame', 'live'] : situation ? [situation] : [];
  return list.map((s) => (
    <span key={s} className={`${SITUATION_TAG} leading-[14px] ${SITUATION_TONE[s]}`} data-testid={s === 'live' ? 'live-tag' : 'pre-tag'}>
      {SITUATION_TEXT[s]}
    </span>
  ));
}

/** The cash-out in the result's place, on two lines: what it paid, then what it made (and "woulda won"). */
const Cashout = ({ c }: { c: CardCashout }) => (
  <span className="text-[11px] text-zinc-400" data-testid="card-cashout">
    <span title={c.title}>{c.text}</span>
    <br />
    <span className={`font-semibold ${signTone(c.net)}`}>{c.netText}</span>
    {c.woulda && <span className="text-zinc-300" title={c.wouldaTitle}>{` · woulda ${c.woulda}`}</span>}
  </span>
);

/** What was bet, what happened, the tags and marks: a row's own cell, the Calendar's day panel's too (BT-314, PanelRows.tsx; `children`: what it adds, `title`: BT-348, the name drawn its way). */
export function BetCell({ of, card, tones, title, children }: { of: BetCard | CardLine; card: BetCard; tones: LabelTones; title?: ReactNode; children?: ReactNode }) {
  const whole = of === card;
  return (
    <span className={whole ? 'text-[13px] font-semibold' : `${(of as CardLine).split ? 'ml-6' : 'ml-2'} border-l border-zinc-600 pl-3 text-zinc-300`} data-col="bet">
      {whole ? (title ?? card.title) : (of as CardLine).text}
      {whole && card.count && <span className="ml-1 whitespace-nowrap text-[11px] font-normal text-zinc-500">{card.count}</span>}
      {of.actual && <span className="font-normal text-zinc-400">{` ${afterPick(of.actual, '· ')}`}</span>}
      <Extras of={of} />
      {whole ? (
        <span className="ml-1.5 inline-flex flex-wrap gap-1 align-middle">
          {card.tag && <CardTag text={card.tag} />}
          <Marks card={card} tones={tones} />
        </span>
      ) : (
        <>
          <SpotChip spot={of.spot} />
          {of.noBrainer && <NoBrainer />}
          <MarkChips marks={of.marks} className="ml-1" />
        </>
      )}
      {children}
    </span>
  );
}

function Row({ of, card, tones }: { of: BetCard | CardLine; card: BetCard; tones: LabelTones }) {
  const whole = of === card;
  return (
    <div
      className={`grid items-center gap-x-3 border-t px-2.5 py-[3px] text-xs leading-[18px] tabular-nums [overflow-wrap:anywhere] ${whole ? 'border-t-zinc-700' : 'border-t-zinc-800'} ${TONE_RAIL[card.pill.tone]}`}
      style={{ gridTemplateColumns: COLUMNS, minHeight: ROW_HEIGHT }}
      data-testid="bet-row"
      data-kind={whole ? card.kind : 'piece'}
    >
      <span className="flex flex-col" data-col="when">
        <When situation={of.situation} />
      </span>
      <BetCell of={of} card={card} tones={tones} />
      <span className="text-[11px] text-zinc-400" data-col="game">{of.game}</span>
      <span className={`text-right ${whole ? 'text-[13px] font-bold' : 'text-zinc-400'}`} title={whole ? card.oddsTitle : undefined} data-col="odds">{of.odds}</span>
      <span className={`text-right ${whole ? `font-semibold ${MONEY_TEXT[card.money] || 'text-zinc-300'}` : 'text-zinc-400'}`} data-col="stake">{of.stake}</span>
      <span data-col="result">
        {of.cashout ? <Cashout c={of.cashout} /> : <Pill pill={of.pill} small />}
        {of.lead && <LeadChip text={of.lead} className="ml-1" />}
        {of.overtime && <OvertimeChip mark={of.overtime} className="ml-1" />}
      </span>
    </div>
  );
}

/** The day's bets in one list. */
export function BetRows({ cards, tones }: { cards: BetCard[]; tones: LabelTones }) {
  return (
    <div className="overflow-hidden rounded-lg border border-zinc-700 bg-zinc-900 font-sans text-zinc-100" style={{ width: 'max-content' }} data-testid="bet-rows">
      {cards.flatMap((c) => [c, ...drawnLines(c)].map((of, i) => <Row key={`${c.key}:${i}`} of={of} card={c} tones={tones} />))}
    </div>
  );
}
