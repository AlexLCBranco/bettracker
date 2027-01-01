'use client';

// BT-314: the Calendar's day panel as rows: the whiteboard's rows (src/betkit/Rows.tsx: the same data, the same bet cell),
// with the result first and what each bet made last. What is inside a bet is folded under its line. Nothing is cut: a long
// text wraps and only its row grows. What the rows say is `panelLines` (src/lib/dayPanel.ts).

import { Fragment } from 'react';
import { BetCell, When } from '@/betkit/Rows';
import { drawnLines, Pill, signTone } from '@/betkit/Cards';
import type { BetCard, CardLine } from '@/lib/cards';
import { cardHref, type PanelLine } from '@/lib/dayPanel';
import { rowBets } from '@/lib/dutch';
import type { LabelTones } from '@/lib/labelTone';
import { isLadder } from '@/lib/rollover';
import { DayGames, DayTitle } from './DayWords';
import { GameHeadLine } from './GameHeadLine';
import { LadderLinks } from './LadderLinks';
import { LeadChip } from './LeadChip';
import { MONEY_TEXT } from './moneyStyle';
import { OvertimeChip } from './OvertimeChip';
import { TONE_RAIL } from './tone';
import { useCardWhen } from './useGameStart';
import { useView } from './useView';

/** Arrow, result, LIVE or PRE, the bet, the game, odds, stake, what it made, the link to the Bets page. */
const COLUMNS = '16px 124px 32px minmax(0, 1fr) 150px 46px 88px 104px 18px';
const ROW = 'panel-cols grid items-center gap-x-2 border-t px-2.5 py-[3px] text-xs leading-[18px] tabular-nums [overflow-wrap:anywhere]';

/** The result's cell; a cash-out's own words go with the bet, its net in the last column. */
const Result = ({ of }: { of: BetCard | CardLine }) => (
  <span className="flex flex-wrap items-center gap-1" data-col="result">
    <Pill pill={of.pill} small />
    {of.lead && <LeadChip text={of.lead} />}
    {of.overtime && <OvertimeChip mark={of.overtime} />}
  </span>
);
const Cashout = ({ of }: { of: BetCard | CardLine }) =>
  of.cashout ? (
    <span className="block text-[11px] font-normal leading-4 text-zinc-400" data-testid="card-cashout">
      <span title={of.cashout.title}>{of.cashout.text}</span>
      {of.cashout.woulda && <span className="text-zinc-300" title={of.cashout.wouldaTitle}>{` · woulda ${of.cashout.woulda}`}</span>}
    </span>
  ) : null;

function Piece({ of, card, tones }: { of: CardLine; card: BetCard; tones: LabelTones }) {
  return (
    <div className={`${ROW} border-t-zinc-800 ${TONE_RAIL[card.pill.tone]}`} style={{ gridTemplateColumns: COLUMNS }} data-testid="panel-piece">
      <span />
      <Result of={of} />
      <span data-col="when">
        <When situation={of.situation} />
      </span>
      <BetCell of={of} card={card} tones={tones}>
        <Cashout of={of} />
      </BetCell>
      <span className="text-[11px] text-zinc-400" data-col="game">{of.game}</span>
      <span className="text-right text-zinc-400" data-col="odds">{of.odds}</span>
      <span className="text-right text-zinc-400" data-col="stake">{of.stake}</span>
      <span className={`text-right ${of.cashout ? signTone(of.cashout.net) : ''}`} data-col="net">{of.cashout?.netText}</span>
      <span />
    </div>
  );
}

interface LineProps {
  line: PanelLine;
  date: string;
  tones: LabelTones;
  expanded: boolean;
  toggle(): void;
  open(href: string): void;
}

function Line({ line: { row, card, amounts, words }, date, tones, expanded, toggle, open }: LineProps) {
  const when = useCardWhen(rowBets(row.row), date);
  const folds = card.lines.length > 0;
  return (
    <div data-testid="panel-row" data-key={card.key} data-kind={card.kind}>
      <div className={`${ROW} min-h-9 border-t-zinc-700 ${TONE_RAIL[card.pill.tone]} ${folds ? 'cursor-pointer hover:bg-zinc-800/60' : ''}`} style={{ gridTemplateColumns: COLUMNS }} onClick={folds ? toggle : undefined} data-testid="panel-line">
        {folds ? (
          // the line's own click does it (a press of Enter on the arrow is a click too)
          <button type="button" className={`text-zinc-400 transition-transform ${expanded ? 'rotate-90' : ''}`} aria-expanded={expanded} aria-label={`${expanded ? 'Hide' : 'Show'} what is in ${card.title}`} data-testid="panel-fold">
            ›
          </button>
        ) : (
          <span />
        )}
        <Result of={card} />
        <span className="flex flex-col" data-col="when">
          <When situation={card.situation} />
        </span>
        <BetCell of={card} card={card} tones={tones} title={words?.title && <DayTitle parts={words.title} />}>
          {row.row.kind === 'rollover' && isLadder(row.row.bets) && <LadderLinks id={row.row.rolloverId} tight className="ml-1.5 align-middle" />}
          <Cashout of={card} />
        </BetCell>
        <span className="text-[11px] leading-4 text-zinc-400" data-col="game">
          {words ? <DayGames parts={words.game} /> : card.game}
          <span className="block text-zinc-500" data-testid="panel-row-when">{when}</span>
        </span>
        <span className="text-right text-[13px] font-bold" title={card.oddsTitle} data-col="odds">{card.odds}</span>
        <span className={`text-right font-semibold ${MONEY_TEXT[card.money] || 'text-zinc-300'}`} data-col="stake">{card.stake}</span>
        <span className="text-right font-semibold" data-col="net">
          {amounts.net && <span className={`block ${signTone(amounts.net.value)}`} data-testid="card-net">{amounts.net.text}</span>}
          {amounts.net?.note && <span className="block text-[11px] font-normal leading-4 text-zinc-500" title={amounts.net.note.title} data-testid="card-net-note">{amounts.net.note.text}</span>}
          {amounts.banked && <span className="block text-sky-300" data-testid="card-banked">{amounts.banked}</span>}
        </span>
        <button
          type="button"
          className="rounded text-zinc-500 hover:bg-zinc-700 hover:text-white"
          onClick={(e) => {
            e.stopPropagation();
            open(cardHref(date, card.key));
          }}
          title="Open this bet on the Bets page"
          aria-label={`Open ${card.title} on the Bets page`}
          data-testid="panel-row-open"
        >
          →
        </button>
      </div>
      {expanded && drawnLines(card).map((of, i) => <Piece key={i} of={of} card={card} tones={tones} />)}
    </div>
  );
}

export function PanelRows({ lines, date, tones, open }: { lines: PanelLine[]; date: string; tones: LabelTones; open(href: string): void }) {
  // the lines opened by hand: every bet starts folded
  const [opened, setOpened] = useView<string[]>('panel-lines', []);
  return (
    <div className="overflow-hidden rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-100" data-testid="panel-rows">
      {lines.map((l) => {
        const key = l.card.key;
        return (
          <Fragment key={key}>
            {l.head && (
              <div className="border-t border-zinc-700 bg-zinc-950 px-2.5" data-testid="game-heading">
                <GameHeadLine head={l.head} />
              </div>
            )}
            <Line line={l} date={date} tones={tones} expanded={opened.includes(key)} toggle={() => setOpened((o) => (o.includes(key) ? o.filter((k) => k !== key) : [...o, key]))} open={open} />
          </Fragment>
        );
      })}
    </div>
  );
}
