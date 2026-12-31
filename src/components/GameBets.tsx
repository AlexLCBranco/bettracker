'use client';

// BT-272: what the "1 bet" chip of a game in the "Tonight" list shows on hover: its bets, a block each. The pop-up around
// it is the list's own (MarkPopups.tsx).

import { useMemo } from 'react';
import { CardTag, Pill } from '@/betkit/Cards';
import { When } from '@/betkit/Rows';
import { formatGameDay } from '@/lib/dates';
import { gameBets, meetingBets, type GameBet } from '@/lib/gameBets';
import { onTheirNights } from '@/lib/gameNight';
import { meetingsOf, type Meeting } from '@/lib/meetings';
import { resultTone } from '@/lib/tone';
import type { Bet } from '@/lib/types';
import { ResultSquare } from './Amounts';
import { useApp } from './AppProvider';
import { useUnitsView } from './Money';
import { MONEY_TEXT } from './moneyStyle';
import { TwiceChip } from './SplitShot';
import { betsOfKey, useOpenRow } from './useOpenLadder';

/** `bets`: the ones the money switch shows. `onOpen`: a block was clicked; its row is selected in the table. */
export function GameBets({ bets, date, game, onOpen }: { bets: Bet[]; date: string; game: string; onOpen(key: string): void }) {
  const { bets: all, names, dutchNotes, nba } = useApp();
  const [unitsView] = useUnitsView();
  const list = useMemo(() => gameBets(onTheirNights(bets, nba.schedule, nba.teams), date, game, { all, names, dutchNotes, unitsView }), [bets, date, game, all, names, dutchNotes, nba, unitsView]);
  return <BetList list={list} onOpen={onOpen} />;
}

/** BT-326: the two teams' other meetings of the season: the earlier ones, newest first, each with his bets on it; then the ones to come. `game`: the NBA's id. */
export function MeetingBets({ game, onOpen }: { game: string; onOpen(key: string): void }) {
  const { bets: all, names, dutchNotes, nba } = useApp();
  const [unitsView] = useUnitsView();
  const m = useMemo(() => meetingsOf(nba.schedule, game), [nba, game]);
  const earlier = useMemo(() => {
    const bets = onTheirNights(all, nba.schedule, nba.teams);
    return (m?.earlier ?? []).map((x) => ({ ...x, list: meetingBets(bets, x.day, x.key, { all, names, dutchNotes, unitsView }) }));
  }, [m, all, names, dutchNotes, nba, unitsView]);
  if (!m) return null;
  const line = (x: Meeting) => (
    <p className="flex gap-2 px-1.5 tabular-nums text-zinc-300">
      <span>{formatGameDay(x.day)}</span>
      <span>
        {x.away} @ {x.home}
      </span>
      {x.score && <span className="font-semibold text-zinc-100">{x.score.replace('-', '–')}</span>}
    </p>
  );
  return (
    <div className="space-y-1.5 py-1">
      <p className="px-1.5 text-zinc-400">
        {m.of === 1 ? 'Their only meeting this season' : `Meeting ${m.n} of ${m.of} this season`}
      </p>
      {earlier.map((x) => (
        <section key={x.id} data-testid="meeting" data-date={x.day}>
          {line(x)}
          {x.list.length > 0 && <BetList list={x.list} onOpen={onOpen} />}
        </section>
      ))}
      {m.later.map((x) => (
        <section key={x.id} className="opacity-70" data-testid="meeting-later" data-date={x.day}>
          {line(x)}
        </section>
      ))}
    </div>
  );
}

function BetList({ list, onOpen }: { list: GameBet[]; onOpen(key: string): void }) {
  const { bets: all } = useApp();
  const openRow = useOpenRow();
  return (
    <ul className="w-72 divide-y divide-zinc-700" data-testid="game-bets">
      {list.map((b) => (
        <li key={b.key}>
          <button
            type="button"
            className="block w-full rounded px-1.5 py-1.5 text-left outline-none hover:bg-zinc-800 focus-visible:bg-zinc-800 focus-visible:ring-1 focus-visible:ring-emerald-500"
            onClick={() => {
              openRow(b.key, betsOfKey(b.key, all));
              onOpen(b.key);
            }}
            data-testid="game-bet"
            data-row={b.key}
          >
            {(b.tag || b.twice) && (
              <span className="mb-0.5 flex flex-wrap items-center gap-1">
                {b.tag && <CardTag text={b.tag} />}
                {b.twice && <TwiceChip />}
              </span>
            )}
            {b.legs.map((l, i) => (
              <span key={i} className={`flex items-baseline gap-1.5 text-[13px] leading-[18px] ${l.here ? 'font-semibold text-zinc-100' : 'font-normal text-zinc-500'}`} data-testid="game-bet-leg" data-here={l.here || undefined}>
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {l.text}
                  {l.placed && <span className="font-normal text-zinc-400" title="When in the game you placed it" data-testid="game-bet-placed">{` · ${l.placed}`}</span>}
                </span>
                {b.legs.length > 1 && l.result !== 'pending' && <ResultSquare tone={resultTone(l.result)} />}
              </span>
            ))}
            <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
              <span className="flex gap-1">
                <When situation={b.situation} />
              </span>
              <span className="text-zinc-300">@ {b.odds}</span>
              <span className={`font-semibold ${MONEY_TEXT[b.money] || 'text-zinc-300'}`}>{b.stake}</span>
              {b.pill.tone !== 'pending' && <Pill pill={b.pill} small />}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
