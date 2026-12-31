// BT-272: the bets on one game of the "Tonight" list, in small, for the pop-up of its "1 bet" chip. Pure;
// src/components/GameBets.tsx draws them. Texts and amounts are the cards' own (cards.ts).

import type { CardPill, CardOptions } from './cards';
import { betRungLine, dutchRungLine, rowCard } from './cards';
import { chainDutchIds, groupRows, rowKey, withWholeGroups } from './dutch';
import { dutchWord, isDutchIsh } from './dutchName';
import { gameFinder, legsWith } from './gameLegs';
import { gameMatchKey } from './gamesInvolved';
import { placedText } from './minutes';
import { chainLegs, chainSummary, isLadder } from './rollover';
import { splitGames } from './tidy';
import { twinRow } from './twice';
import type { Bet, Money, Result, Situation } from './types';
import { watchKey } from './watched';

export interface GameBetLeg {
  text: string;
  /** BT-349: when in the game a "More" pick was placed (`placedText`); absent = not known, or another part. */
  placed?: string;
  /** On the game asked for; also when nothing says which of the bet's legs is. */
  here: boolean;
  result: Result;
}

export interface GameBet {
  /** The row of the Bets table it opens: a rung's own bet, not its ladder. */
  key: string;
  /** "Ladder rung 3", "Dutch · Single player", "Rollover"; '' for a plain bet. */
  tag: string;
  /** BT-212: one of two logged at once. */
  twice: boolean;
  /** This game's first. */
  legs: GameBetLeg[];
  situation: Situation | 'mixed';
  odds: string;
  stake: string;
  money: Money;
  pill: CardPill;
}

/** `bets`: every bet the money switch shows; `date` and `game` (`RailGame.key`): the line of the list, counted by the same bets. A ladder or rollover is said by its bets on this game, not as a whole. */
export const gameBets = (bets: Bet[], date: string, game: string, o: CardOptions = {}): GameBet[] => betsOn(bets, date, (text) => gameMatchKey(text) === game, o);

/** BT-326: the bets on a game by its key of watched.ts, which finds it however its teams were typed ("BOS vs NYK"). */
export const meetingBets = (bets: Bet[], date: string, key: string, o: CardOptions = {}): GameBet[] =>
  betsOn(bets, date, (text, sport) => splitGames(text).some((g) => watchKey(g, sport, date) === key), o);

/** `is`: whether a leg's game is the one asked for. */
function betsOn(bets: Bet[], date: string, is: (game: string, sport: string) => boolean, o: CardOptions): GameBet[] {
  const mine = bets.filter((b) => (b.gameDate || b.placedDate) === date && b.legs.some((l) => is(l.game, l.sport)));
  const on = new Set(mine.map((b) => b.id));
  const whole = withWholeGroups(bets, mine);
  const inChain = chainDutchIds(whole);
  const nba = gameFinder();
  const legsOf = (group: Bet[]): GameBetLeg[] => {
    const legs = legsWith(group, nba, o.names).map(({ leg: l, of }): GameBetLeg => {
      const placed = of ? placedText(of) : '';
      return { text: l.text, here: is(l.game, ''), result: l.result, ...(placed ? { placed } : {}) };
    });
    if (!legs.some((l) => l.here)) return legs.map((l) => ({ ...l, here: true }));
    return [...legs.filter((l) => l.here), ...legs.filter((l) => !l.here)];
  };
  return groupRows(whole).flatMap((r): GameBet[] => {
    const group = r.kind === 'bet' ? [r.bet] : r.bets;
    if (!group.some((b) => on.has(b.id))) return [];
    const twice = !!twinRow(group, o.all ?? bets, o.dutchNotes);
    if (r.kind !== 'rollover') {
      const { tag = '', situation, odds, stake, money, pill } = rowCard(r, o);
      return [{ key: rowKey(r), tag, twice, legs: legsOf(group), situation, odds, stake, money, pill }];
    }
    const s = chainSummary(group, o.all ?? bets);
    const ladder = isLadder(group);
    return chainLegs(group).flatMap((leg, i): GameBet[] => {
      const first = leg.find((b) => on.has(b.id));
      // the split a shot started from is in its dutch's block
      if (!first || (first.dutchId && !inChain.has(first.dutchId))) return [];
      const line = leg.length > 1 ? dutchRungLine(leg, s, o) : betRungLine(leg[0]!, s, o);
      const situation = leg.every((b) => b.situation === leg[0]!.situation) ? leg[0]!.situation : 'mixed';
      const tag = [ladder ? `Ladder rung ${i + 1}` : 'Rollover', leg.length > 1 && dutchWord(isDutchIsh(leg))].filter(Boolean).join(' · ');
      return [{ key: `bet:${first.id}`, tag, twice, legs: legsOf(leg), situation, odds: line.odds, stake: line.stake, money: first.money, pill: line.pill }];
    });
  });
}
