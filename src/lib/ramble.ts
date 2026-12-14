// BT-105: rambles. SelfChat's Bets chat ties messages to a game or a bet; bettracker only says which games and bets a
// day has (GET /api/ramble, read with RAMBLE_KEY by SelfChat's server, src/lib/rambleKey.ts) and links each bet, dutch
// and game to its ramble in SelfChat (selfchat SC-39). bettracker never reads or stores the messages. Pure.

import { rowCard } from './cards';
import { groupOutcome } from './dutch';
import type { DutchNotes } from './dutchNotes';
import { gameMatchKey } from './gamesInvolved';
import { formatOdds } from './money';
import { displayGame } from './table';
import type { NameCasing } from './tidy';
import type { Bet } from './types';

/** SelfChat's address (selfchat SC-22c / SC-39): the one place it is written. */
export const SELFCHAT_URL = 'https://selfchat.alexlcb.workers.dev/';

/** Opens SelfChat's Bets chat on one bet's messages (a dutch's id for a dutch: it is one entry). */
export const rambleBetUrl = (id: string) => `${SELFCHAT_URL}?${new URLSearchParams({ ramble: `bet:${id}` })}`;

/** Opens SelfChat's Bets chat on one game's messages: the day, and the game's key as the list gives it. */
export const rambleGameUrl = (date: string, game: string) => `${SELFCHAT_URL}?${new URLSearchParams({ ramble: `game:${date}:${game}` })}`;

/** One bet of a game, as the list gives it: no stake, money, book or notes. */
export interface RambleBet {
  /** The bet's id; a dutch's id for a dutch. What SelfChat's `bet:<id>` carries. */
  id: string;
  kind: 'bet' | 'dutch';
  /** The bet's text as its card says it (betCards): a dutch's name (BT-84). */
  text: string;
  /** As the card shows it ("1.90"); a dutch's combined odds. */
  odds: string;
  /** False while pending (a dutch: while any of its bets is). Settled bets stay on the list. */
  settled: boolean;
}

export interface RambleGame {
  /** The game's key (gamesInvolved.ts): what SelfChat's `game:<date>:<key>` carries. */
  key: string;
  sport: string;
  /** As the app shows it (BT-78): "Celtics @ Warriors", football "Flamengo x Palmeiras". */
  name: string;
  bets: RambleBet[];
}

export interface RambleDay {
  /** The app's day (BT-43: a bet logged at 02:00 is already on the day before), "YYYY-MM-DD". */
  date: string;
  games: RambleGame[];
}

export interface RambleInput {
  /** The day's bets (more is fine: only the day's are listed). */
  bets: Bet[];
  dutchNotes?: DutchNotes;
  names?: NameCasing;
}

/** A bet's day as the Bets table groups it: its game date, else the day it was placed. */
const dayOf = (b: Bet) => b.gameDate || b.placedDate;

/** The day's games that have a bet, in the order first met, each with its bets in the table's order. */
export function rambleDay(date: string, o: RambleInput): RambleDay {
  const names = o.names ?? new Map();
  const dayBets = o.bets.filter((b) => dayOf(b) === date);
  // one entry per bet, one per dutch (a rollover's bets are entries of their own)
  const entries: { entry: RambleBet; bets: Bet[] }[] = [];
  const dutches = new Map<string, Bet[]>();
  for (const b of dayBets) {
    if (!b.dutchId) {
      entries.push({ entry: { id: b.id, kind: 'bet', text: rowCard({ kind: 'bet', bet: b }, { names }).title, odds: formatOdds(b.odds), settled: b.result !== 'pending' }, bets: [b] });
      continue;
    }
    const seen = dutches.get(b.dutchId);
    if (seen) {
      seen.push(b);
      continue;
    }
    const group = [b];
    dutches.set(b.dutchId, group);
    entries.push({ entry: { id: b.dutchId, kind: 'dutch', text: '', odds: '', settled: false }, bets: group });
  }
  for (const { entry, bets } of entries) {
    if (entry.kind !== 'dutch') continue;
    const card = rowCard({ kind: 'dutch', dutchId: entry.id, bets }, { names, dutchNotes: o.dutchNotes });
    entry.text = card.title;
    entry.odds = card.odds;
    entry.settled = groupOutcome(bets) !== 'pending';
  }
  // every game an entry's legs name (a combination under each of its games)
  const games = new Map<string, RambleGame & { raw: string }>();
  for (const { entry, bets } of entries) {
    const mine = new Set<string>();
    for (const l of bets.flatMap((b) => b.legs)) {
      const key = gameMatchKey(l.game);
      if (!key) continue;
      let g = games.get(key);
      if (!g) {
        g = { key, sport: '', name: '', raw: l.game, bets: [] };
        games.set(key, g);
      }
      if (!g.sport && l.sport.trim()) g.sport = l.sport.trim();
      if (!mine.has(key)) {
        mine.add(key);
        g.bets.push(entry);
      }
    }
  }
  return { date, games: [...games.values()].map(({ raw, ...g }) => ({ ...g, name: displayGame(raw, g.sport, names) })) };
}
