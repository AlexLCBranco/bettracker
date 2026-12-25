// BT-82: the betkit. bettracker's bet cards, built on their own (scripts/build-betkit.ts) into /bets/betkit/, so the
// gauntlet whiteboard draws a day's bets with bettracker's own code and design: a new card design here reaches the
// whiteboard with bettracker's deploy. Same contract as calendarkit's slatekit: /bets/betkit/manifest.json names the
// files and the API version ({ api, version, js, css }), and React comes from the page that loads the kit
// (globalThis.__betkitHost = { react, reactDom, jsxRuntime, api }, set before the import), so the cards are part of
// the page's own React tree.
//
// The kit draws from the answers of GET /bets/api/cards?date=YYYY-MM-DD (BT-81, src/lib/dayCards.ts) and, for a ladder,
// GET /bets/api/ladders?id=<id> (BT-147, src/lib/ladderCard.ts), for a day's planned picks GET /bets/api/planned?date=
// (BT-171, src/lib/plannedDay.ts), and nothing else.
// Its stylesheet only reaches what is inside an element with the class "betkit" (BetCards and BetCard put it on).

import { Card, CardSheet } from './Cards';
import { Ladder } from './Ladder';
import { Planned } from './Planned';
import { BetRows } from './Rows';
import { BASE_PATH } from '@/lib/base';
import type { BetCard as CardData } from '@/lib/cards';
import type { CardNotes, NoteOwner } from '@/lib/cardNotes';
import type { DayCards } from '@/lib/dayCards';
import type { FinishedLadder, LadderAnswer, LadderItemCard, LaddersAnswer } from '@/lib/ladderCard';
import type { LabelTones } from '@/lib/labelTone';
import type { NoteSave, NoteSaved, NoteStale } from '@/lib/noteSave';
import type { PlannedDay, PlannedLine } from '@/lib/plannedDay';

export { BETKIT_API, DAY_CARDS_API, LADDER_API, PLANNED_API } from './api';
export { cardColumns, sheetWidth, CARD_GAP, CARD_WIDTH, MAX_COLUMNS } from '@/lib/cardLayout';
export type { DayCards, CardData, CardNotes, NoteOwner, NoteSave, NoteSaved, NoteStale, LabelTones, FinishedLadder, LadderAnswer, LadderItemCard, LaddersAnswer, PlannedDay, PlannedLine };

/** The class the stylesheet is kept under. */
export const BETKIT_ROOT = 'betkit';

/** Where a day's cards are read, on the site the kit was loaded from: "/bets/api/cards?date=2026-12-07". */
export const dayCardsUrl = (date: string, unitsView = false, money: 'real' | 'bonus' | 'hypothetical' | 'both' = 'real') =>
  `${BASE_PATH}/api/cards?date=${encodeURIComponent(date)}${unitsView ? '&units=1' : ''}${money === 'real' ? '' : `&money=${money}`}`;

/**
 * A day's bets: as rows in one list (BT-144, what the whiteboard shows), or, with look "cards", as cards side by side,
 * the way "Copy cards" draws them. The whiteboard passes the day only, so it needs no change (BETKIT_API stays).
 */
export function BetCards({ day, look = 'rows' }: { day: Pick<DayCards, 'cards' | 'labelTones'>; look?: 'rows' | 'cards' }) {
  const Look = look === 'cards' ? CardSheet : BetRows;
  return (
    <div className={BETKIT_ROOT} data-betkit="">
      <Look cards={day.cards} tones={day.labelTones} />
    </div>
  );
}

/** One card on its own (the whiteboard can lay them out itself). */
export function BetCard({ card, tones = {} }: { card: CardData; tones?: LabelTones }) {
  return (
    <div className={BETKIT_ROOT} data-betkit="">
      <Card card={card} tones={tones} />
    </div>
  );
}

/** BT-147: where the ladders are listed (a LaddersAnswer): the open ones, those waiting for a first bet too, and (BT-202) the newest finished ones. `search`: words of a name or pick, for the older ones too. */
export const laddersUrl = (search = '') => `${BASE_PATH}/api/ladders${search.trim() ? `?q=${encodeURIComponent(search.trim())}` : ''}`;
/** BT-147: where one ladder is read by its id (a LadderAnswer), playing or over; 404 once it is deleted. */
export const ladderUrl = (id: string) => `${laddersUrl()}?id=${encodeURIComponent(id)}`;

/** BT-147: one ladder: its name and labels, its goal bar, its rungs with what is skipped and planned, and what is next. Read only. BT-200: `hideSplits`: the rungs only, not the splits and legs under them. */
export function LadderCard({ ladder, hideSplits = false }: { ladder: LadderAnswer; hideSplits?: boolean }) {
  return (
    <div className={BETKIT_ROOT} data-betkit="">
      <Ladder ladder={ladder.ladder} tones={ladder.labelTones} hideSplits={hideSplits} />
    </div>
  );
}

/** BT-171: where a day's planned picks are read (a PlannedDay). */
export const plannedUrl = (date: string) => `${BASE_PATH}/api/planned?date=${encodeURIComponent(date)}`;

/** BT-171: a day's planned picks, one line each: still to place (with "Place"), placed, skipped and why, or not placed. */
export function PlannedCard({ day }: { day: Pick<PlannedDay, 'picks'> }) {
  return (
    <div className={BETKIT_ROOT} data-betkit="">
      <Planned picks={day.picks} />
    </div>
  );
}
