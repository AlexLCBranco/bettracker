// BT-82: the betkit. bettracker's bet cards, built on their own (scripts/build-betkit.ts) into /bets/betkit/, so the
// gauntlet whiteboard draws a day's bets with bettracker's own code and design: a new card design here reaches the
// whiteboard with bettracker's deploy. Same contract as calendarkit's slatekit: /bets/betkit/manifest.json names the
// files and the API version ({ api, version, js, css }), and React comes from the page that loads the kit
// (globalThis.__betkitHost = { react, reactDom, jsxRuntime, api }, set before the import), so the cards are part of
// the page's own React tree.
//
// The kit draws from the answer of GET /bets/api/cards?date=YYYY-MM-DD (BT-81, src/lib/dayCards.ts) and nothing else.
// Its stylesheet only reaches what is inside an element with the class "betkit" (BetCards and BetCard put it on).

import { Card, CardSheet } from './Cards';
import { BetRows } from './Rows';
import { BASE_PATH } from '@/lib/base';
import type { BetCard as CardData } from '@/lib/cards';
import type { DayCards } from '@/lib/dayCards';
import type { LabelTones } from '@/lib/labelTone';

export { BETKIT_API, DAY_CARDS_API } from './api';
export { cardColumns, sheetWidth, CARD_GAP, CARD_WIDTH, MAX_COLUMNS } from '@/lib/cardLayout';
export type { DayCards, CardData, LabelTones };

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
