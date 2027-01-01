// BT-359: the picks of the log's bets, to be put on a PP board as cards: a day's, settled or not (most bets are logged after the
// game), or every pending one. A card never takes the result with it. Copies only: no bet is changed, tied or settled
// from there. One pick is one line, however many bets hold it (a no brainer logged twice, a single and a combination).
// Whether two are the same pick is `readPick`'s (src/lib/samePick.ts), as everywhere. Where a card lands is the board's rule.

import { sidesOf } from './bigSwings';
import { pickText } from './had';
import { normalize } from './normalize';
import { guessPart, partTag, readPart } from './part';
import { MAYBE, SMALL, type Card, type NewCard } from './ppBoard';
import type { PPBoard } from './pp';
import { readPick, sameNight, samePick, type PickLeg, type ReadPick } from './samePick';
import type { SameNames } from './sameNames';
import type { Bet, Result } from './types';

export interface PendingPick {
  key: string;
  /** As typed on its bet, with the part of the game it is on when its words do not say it. */
  selection: string;
  /** The newest bet's; 0 when no bet has odds for this pick alone. */
  odds: number;
  sport: string;
  market: string;
  game: string;
  /** Its bet's game day. */
  date: string;
  /** "×2" (a no brainer logged twice), "in 3 bets"; '' in one. */
  held: string;
  /** How it went on its bet; "pending" while that is not known. */
  result: Result;
  onBoard: boolean;
}

interface Found {
  b: Bet;
  /** The leg's place in its bet. */
  i: number;
  date: string;
  leg: Pick<PickLeg, 'sport' | 'market' | 'game'>;
  text: string;
  odds: number;
  result: Result;
  read: ReadPick | null;
}

const written = (text: string) => normalize(text).replace(/\s+/g, ' ').trim();
/** What cannot be read is the same when it is written the same, on the same game or both on none. */
const sameWords = (a: { text: string; read: ReadPick | null }, b: typeof a) => written(a.text) === written(b.text) && (!a.read || !b.read || (!a.read.games.length && !b.read.games.length) || sameNight(a.read, b.read));
const isSame = (a: { text: string; read: ReadPick | null }, b: typeof a) => (!!a.read && !!b.read && samePick(a.read, b.read)) || sameWords(a, b);
/** The bets it is in, a dutch as the one bet it is. */
const betId = (b: Bet) => b.dutchId ?? b.id;

function heldText(all: Found[]): string {
  const n = new Set(all.map((x) => betId(x.b))).size;
  if (n < 2) return '';
  const pairs = new Set(all.map((x) => x.b.pair?.id));
  const bets = new Set(all.map((x) => x.b.id)).size;
  return n === 2 && !pairs.has(undefined) && pairs.size * 2 === bets ? '×2' : `in ${n} bets`;
}

/** `bets`: the log. `cards`: the board's, without the trash. `day`: that day's bets, settled ones too; null: every pending one. Newest game day first. */
export function pendingPicks(bets: Bet[], cards: Pick<Card, 'sport' | 'game' | 'market' | 'selection' | 'odds' | 'parts'>[], teams: Map<string, string>, same: SameNames = {}, day: string | null = null): PendingPick[] {
  const sides = sidesOf(bets);
  const found = bets
    .filter((b) => (day == null ? b.result === 'pending' : (b.gameDate || b.placedDate) === day))
    .flatMap((b): Found[] => {
      const solo = b.type === 'solo' || !b.legs.length;
      const legs: PickLeg[] = b.legs.length ? b.legs : [{ sport: '', game: '', market: '', selection: b.betText, odds: b.odds, result: 'pending', actual: '' }];
      const date = b.gameDate || b.placedDate;
      return legs.flatMap((l, i) => {
        // a combination's leg that is over already is no pick to think over
        if (day == null && !solo && l.result !== 'pending') return [];
        const said = (solo ? pickText(l.selection, b.betText) : l.selection).trim().replace(/\s+/g, ' ');
        if (!said) return [];
        const on = solo ? b : l;
        const tag = readPart(on.part) === 'full' || guessPart(`${said} ${l.market}`) ? null : partTag(on.part, on.timeLeft);
        return [{ b, i, date, leg: l, text: [said, tag].filter(Boolean).join(' '), odds: (solo ? b.odds : l.odds) ?? 0, result: solo ? b.result : l.result, read: readPick(b, l, teams, sides, same) }];
      });
    })
    .sort((x, y) => (x.date !== y.date ? (x.date < y.date ? 1 : -1) : y.b.createdAt.localeCompare(x.b.createdAt) || x.i - y.i));

  const groups: Found[][] = [];
  for (const x of found) {
    const mine = groups.find((g) => g[0]!.date === x.date && g.some((y) => isSame(x, y) || (!!x.b.pair && x.b.pair.id === y.b.pair?.id && x.i === y.i)));
    if (mine) mine.push(x);
    else groups.push([x]);
  }

  // a card has no day, and no sport until its game is known: it is read as the bet's
  const there = cards.flatMap((c): Pick<Card, 'sport' | 'game' | 'market' | 'selection' | 'odds'>[] => (c.parts.length ? c.parts : [c]));
  const seen = new Map<string, { text: string; read: ReadPick | null }[]>();
  const board = (sport: string, date: string) => {
    const k = `${sport}|${date}`;
    const had = seen.get(k);
    if (had) return had;
    const all = there.map((c) => {
      const leg: PickLeg = { sport: c.sport || sport, game: c.game, market: c.market, selection: c.selection, odds: c.odds, result: 'pending', actual: '' };
      return { text: c.selection, read: readPick({ type: 'combination', betText: '', part: 'full', timeLeft: '', had: null, gameDate: date, placedDate: date, pair: null, legs: [leg] }, leg, teams, sides, same) };
    });
    seen.set(k, all);
    return all;
  };

  return groups.map((g) => {
    const first = g[0]!;
    const has = (k: 'sport' | 'market' | 'game') => g.find((x) => x.leg[k].trim())?.leg[k].trim() ?? '';
    return {
      key: `${first.b.id}#${first.i}`,
      selection: first.text,
      odds: g.find((x) => x.odds > 1)?.odds ?? 0,
      sport: has('sport'),
      market: has('market'),
      game: has('game'),
      date: first.date,
      held: heldText(g),
      result: g.find((x) => x.result !== 'pending')?.result ?? 'pending',
      onBoard: g.some((x) => board(x.leg.sport, x.date).some((c) => isSame(x, c))),
    };
  });
}

/** The cards of these picks: in Mulling, a small one in Small picks. The column a pick ends in is his to choose. */
export const pendingCards = (picks: PendingPick[], board: Pick<PPBoard, 'line'>): NewCard[] =>
  picks.map(({ selection, odds, sport, market, game }) => ({ selection, odds, sport, market, game, col: odds > 1 && odds < board.line ? SMALL : MAYBE }));
