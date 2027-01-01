// The drawing of the bet cards (BT-75), on its own (BT-82): it takes the cards and the label tones and nothing else
// of the app (no useApp, no app state), so "Copy cards" (components/CardsCopy.tsx) and the betkit (./kit.ts, the
// gauntlet whiteboard) draw with this one design. What the cards say is src/lib/cards.ts.

import type { ReactNode } from 'react';
import { MONEY_TEXT } from '@/components/moneyStyle';
import { LeadChip } from '@/components/LeadChip';
import { MarkChips } from '@/components/MarkChip';
import { OvertimeChip } from '@/components/OvertimeChip';
import { SpotChip } from '@/components/SpotChip';
import { WinChip } from '@/components/WinChip';
import { TONE_BADGE, TONE_EDGE } from '@/components/tone';
import { cardColumns, CARD_GAP, CARD_WIDTH, tallFirst } from '@/lib/cardLayout';
import type { BetCard, CardCashout, CardLine, CardPill } from '@/lib/cards';
import { toneOf, TONE_CHIP, type LabelTones } from '@/lib/labelTone';

export const Pill = ({ pill, small }: { pill: CardPill; small?: boolean }) => (
  <span className={`shrink-0 whitespace-nowrap rounded-full font-medium ${small ? 'px-1.5 text-[10px] leading-4' : 'px-2 py-0.5 text-xs'} ${TONE_BADGE[pill.tone]}`}>{pill.label}</span>
);

export const signTone = (n: number) => (n > 0 ? 'text-emerald-400' : n < 0 ? 'text-red-400' : 'text-zinc-400');

/** The mark on one line of a card (or one piece's row). */
export const NoBrainer = () => <span className="ml-1 whitespace-nowrap rounded bg-yellow-400/25 px-1 text-[10px] font-bold uppercase leading-4 tracking-wide text-yellow-200">No brainer</span>;

/** BT-88: "Rollover", "Dutch · Single player". */
export const CardTag = ({ text }: { text: string }) => (
  <span className="inline-block whitespace-nowrap rounded border border-sky-400/40 bg-sky-400/10 px-1 align-[1px] text-[10px] font-bold uppercase leading-4 tracking-wide text-sky-300" data-testid="card-tag">{text}</span>
);

/** The bet's marks: a dutch's double win (BT-367), two of the same (BT-212), no brainer, TV and special games (BT-120), its label. */
export const Marks = ({ card, tones }: { card: Pick<BetCard, 'win' | 'noBrainer' | 'marks' | 'tags' | 'label' | 'times' | 'twice' | 'spot'>; tones: LabelTones }) => (
  <>
    <WinChip text={card.win} className="" />
    <SpotChip spot={card.spot} className="" />
    {(card.times || card.twice) && <span className="whitespace-nowrap rounded bg-yellow-400/25 px-1 text-[10px] font-bold uppercase leading-4 tracking-wide text-yellow-200" title={card.twice ? 'Logged twice: this is one of the two' : '2 identical bets: the amounts are both together'} data-testid="card-times">×2</span>}
    {card.noBrainer && <span className="whitespace-nowrap rounded bg-yellow-400/25 px-1 text-[10px] font-bold uppercase leading-4 tracking-wide text-yellow-200">No brainer</span>}
    <MarkChips marks={card.marks} className="" />
    {card.tags?.map((t) => <span key={t} className="whitespace-nowrap rounded bg-sky-400/20 px-1 text-[10px] font-bold uppercase leading-4 tracking-wide text-sky-200" data-testid="card-occasion">{t}</span>)}
    {card.label && <span className={`rounded px-1 text-[10px] font-bold uppercase leading-4 tracking-wide ${TONE_CHIP[toneOf(tones, card.label)]}`}>{card.label}</span>}
  </>
);

/** BT-117: "Cashed out H$ 850,00 · -H$ 150,00 · woulda lost", wrapping rather than cut. */
function CashoutLine({ c }: { c: CardCashout }) {
  return (
    <div className="text-[11px] leading-4 tabular-nums text-zinc-400 [overflow-wrap:anywhere]" data-testid="card-cashout">
      <span title={c.title}>{c.text}</span>
      {' · '}
      <span className={`font-semibold ${signTone(c.net)}`} data-testid="card-cashout-net">
        {c.netText}
      </span>
      {c.woulda && (
        <span className="text-zinc-300" title={c.wouldaTitle} data-testid="card-woulda">
          {` · woulda ${c.woulda}`}
        </span>
      )}
    </div>
  );
}

/** BT-257: the numbers behind what happened, a line each. */
export const Extras = ({ of }: { of: { extras?: string[] } }) => of.extras?.map((l) => <span key={l} className="block w-full text-[11px] font-normal leading-4 text-zinc-500" data-testid="card-extras">{l}</span>);

/** What happened, after the pick: BT-288's "got 1 pts · 11 → 12" has an arrow of its own. */
export const afterPick = (actual: string, before = '') => (/^(?:got|was) \d/.test(actual) ? `${before}${actual}` : `→ ${actual}`);

/** BT-186: a card's lines as drawn: a ladder's dutch rung above its splits. */
export const drawnLines = (card: BetCard) => card.lines.flatMap((l) => (l.rung ? [l.rung, l] : [l]));

/** One line under a card: its name on the whole width, then its odds, stake and actual with its result, so every line is as high. */
function Line({ line }: { line: CardLine }) {
  return (
    <li className={`border-t border-zinc-800 py-1 ${line.split ? 'pl-3' : ''}`} data-testid="card-line">
      <div className="text-xs font-medium text-zinc-200 [overflow-wrap:anywhere]">
        {line.text}
        <SpotChip spot={line.spot} />
        {line.noBrainer && <NoBrainer />}
        <MarkChips marks={line.marks} className="ml-1" />
      </div>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] leading-4 tabular-nums text-zinc-500 [overflow-wrap:anywhere]">
          {[line.odds && `@ ${line.odds}`, line.stake].filter(Boolean).join(' · ')}
          {line.actual && <span className="text-zinc-400">{line.odds || line.stake ? ' · ' : ''}{line.actual}</span>}
          <Extras of={line} />
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {line.lead && <LeadChip text={line.lead} />}
          {line.overtime && <OvertimeChip mark={line.overtime} />}
          <Pill pill={line.pill} small />
        </span>
      </div>
      {line.cashout && <CashoutLine c={line.cashout} />}
    </li>
  );
}

/**
 * `net`: BT-119, what a settled card made or lost, at the right of its stake line (BT-366: its note where `banked` goes); `banked`: "3,4u banked", under it, at
 * the right of the tags (the day panel passes both); `when`: BT-271, "Sun 27 Dec · 17:30", after its game (day panel too);
 * `title`, `game`: BT-348, the name and the games drawn the day panel's way.
 * BT-196: two heights. The name always has room for two lines, the row of tags always has its place (what happened and a
 * cash-out sit in it), and a card with lines has room for two. A card with more to say grows; the cards of its row grow with
 * it (a grid stretches them).
 */
export function Card({ card, tones, net, banked, when, title, game = card.game }: { card: BetCard; tones: LabelTones; net?: { value: number; text: string; note?: { text: string; title: string } }; banked?: string; when?: string; title?: ReactNode; game?: ReactNode }) {
  return (
    <div className={`rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2.5 font-sans text-zinc-100 ${TONE_EDGE[card.pill.tone]}`} style={{ width: CARD_WIDTH }} data-testid="bet-card" data-kind={card.kind}>
      <div className="min-h-[58px]">
        <div className="flex items-start justify-between gap-2">
          <span className="text-sm font-semibold leading-5 [overflow-wrap:anywhere]">
            {title ?? card.title}
            {card.count && <span className="ml-1 whitespace-nowrap text-[11px] font-normal leading-none text-zinc-500">{card.count}</span>}
          </span>
          <span className="flex shrink-0 items-center gap-1">
            {card.lead && <LeadChip text={card.lead} />}
            {card.overtime && <OvertimeChip mark={card.overtime} />}
            <Pill pill={card.pill} />
          </span>
        </div>
        {(game || when) && (
          <div className="mt-0.5 text-[11px] leading-4 text-zinc-400 [overflow-wrap:anywhere]">
            {game}
            {when && <span className="whitespace-nowrap tabular-nums text-zinc-500" data-testid="card-when">{game && ' · '}{when}</span>}
          </div>
        )}
      </div>
      <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 tabular-nums">
        <span className="whitespace-nowrap text-base font-bold" title={card.oddsTitle} data-testid="card-odds">
          @ {card.odds}
        </span>
        <span className={`whitespace-nowrap text-sm font-semibold ${MONEY_TEXT[card.money] || 'text-zinc-300'}`}>{card.stake}</span>
        {net && <span className={`ml-auto whitespace-nowrap text-sm font-semibold ${signTone(net.value)}`} data-testid="card-net">{net.text}</span>}
      </div>
      <div className="mt-1.5 flex min-h-[18px] flex-wrap items-center gap-1" data-testid="card-tags">
        {/* not before the name, where it took half of one of its two lines */}
        {card.tag && <CardTag text={card.tag} />}
        <Marks card={card} tones={tones} />
        {card.cashout && <CashoutLine c={card.cashout} />}
        {card.actual && <span className="text-xs leading-4 text-zinc-300 [overflow-wrap:anywhere]">{afterPick(card.actual)}</span>}
        <Extras of={card} />
        {net?.note && <span className="ml-auto whitespace-nowrap text-[11px] leading-4 text-zinc-500" title={net.note.title} data-testid="card-net-note">{net.note.text}</span>}
        {banked && <span className="ml-auto whitespace-nowrap text-xs font-semibold leading-4 text-sky-300" data-testid="card-banked">{banked}</span>}
      </div>
      {card.lines.length > 0 && <ul className="mt-2 min-h-[82px]">{drawnLines(card).map((l, i) => <Line key={i} line={l} />)}</ul>}
    </div>
  );
}

/** The cards side by side in rows, tall ones first (BT-196): equal-width columns, a row's cards as high as each other, transparent between and around them. */
export function CardSheet({ cards, tones }: { cards: BetCard[]; tones: LabelTones }) {
  return (
    <div className="grid" style={{ gridTemplateColumns: `repeat(${cardColumns(cards.length)}, ${CARD_WIDTH}px)`, gap: CARD_GAP, width: 'max-content', background: 'transparent' }} data-testid="card-sheet">
      {tallFirst(cards, (c) => c).map((c) => (
        <Card key={c.key} card={c} tones={tones} />
      ))}
    </div>
  );
}
