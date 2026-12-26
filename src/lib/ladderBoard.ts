// BT-245: what the gauntlet's ladder board needs beside the ladder's card (ladderCard.ts puts it in the answer for one
// ladder, never in the list): each rung with its bets, their legs by game and their notes, the picks still planned, and
// the bets skipped on it. Nothing here is a figure of its own, and a planned or skipped one counts nowhere.

import { betNotes, dutchNotesOf, type CardNotes } from './cardNotes';
import { betRungLine, dutchRungLine, nameOf, splitLine, betLine, type CardPill } from './cards';
import type { DutchNotes } from './dutchNotes';
import { betLegs, pickGames, type GameFinder, type GameLeg, type OnGame, type PastGames } from './gameLegs';
import { addedAt } from './ladderAdds';
import { plannedOf } from './ladderPlan';
import { formatMoney, formatOdds } from './money';
import { asRung, chainLegs, chainSummary } from './rollover';
import { asBet, SKIP_RESULT_LABEL, skipsByRung, type SkippedBet, type SkipResult } from './skippedBets';
import { tidyText, type NameCasing } from './tidy';
import type { Bet, Money, PickResult, Result } from './types';

export interface BoardBet {
  id: string;
  text: string;
  /** Its game day, "YYYY-MM-DD". */
  day: string;
  odds: string;
  stake: string;
  /** A dutch's split: its own, whatever the dutch did. */
  result: Result;
  pill: CardPill;
  /** Its own Pre and Post notes, saved back with PUT /api/card-notes. */
  notes: CardNotes;
}

export interface BoardRung {
  /** 1, 2, … */
  number: number;
  text: string;
  /** The rung as a whole: a dutch's is what the dutch came to. */
  result: Result;
  /** As the ladder's card writes it: "Lives" once it won while the ladder goes on. */
  pill: CardPill;
  day: string;
  odds: string;
  stake: string;
  money: Money;
  /** BT-180: money put in on this rung, which its stake holds; absent = none. */
  added?: string;
  /** One, or a dutch's splits. */
  bets: BoardBet[];
  /** Its legs, each once with its own game and result (BT-244); `bet` says whose it is. */
  legs: GameLeg[];
  /** A dutch's notes as a whole; absent on a rung that is one bet, which has its own. */
  notes?: CardNotes;
}

/** A pick for a rung to come, not placed. */
export interface BoardPick extends OnGame {
  id: string;
  text: string;
  /** '' = not known yet, like `day`. */
  odds: string;
  day: string;
  /** On a ladder that is over: how it did, never placed. */
  result?: PickResult;
}

export interface BoardSkip {
  id: string;
  text: string;
  why: string;
  /** What would have happened; `pending` = not known. */
  result: SkipResult;
  /** "Woulda won"; "Skipped" while it is not known. */
  label: string;
  day: string;
  odds: string;
  stake: string;
  /** The number of the rung it was skipped after. */
  after: number;
  legs: GameLeg[];
}

export interface LadderBoard {
  rungs: BoardRung[];
  /** By game day, those without one last. */
  planned: BoardPick[];
  skipped: BoardSkip[];
}

/** A ladder with no bet in it yet. */
export const EMPTY_BOARD: LadderBoard = { rungs: [], planned: [], skipped: [] };

export interface BoardInput {
  bets: Bet[];
  skippedBets?: SkippedBet[];
  dutchNotes?: DutchNotes;
  names?: NameCasing;
  /** To find the game of a planned pick; left out: only a pick that names a team gets one. */
  past?: PastGames;
}

const dayOf = (b: Pick<Bet, 'gameDate' | 'placedDate'>) => b.gameDate || b.placedDate;

/** `chain`: the ladder's bets, in ladder order (chainSummary). */
export function ladderBoard(id: string, chain: Bet[], o: BoardInput, nba: GameFinder): LadderBoard {
  const { names } = o;
  const s = chainSummary(chain, o.bets);
  const groups = chainLegs(chain);
  const wholes = groups.map(asRung);
  const picks = plannedOf(chain);
  const games = pickGames(picks, o.past, nba, names);
  return {
    rungs: groups.map((g, i): BoardRung => {
      const first = g[0]!;
      const whole = wholes[i]!;
      const dutch = g.length > 1;
      const line = dutch ? dutchRungLine(g, s, o) : betRungLine(first, s, { names });
      const more = i ? addedAt(wholes, i) : 0;
      return {
        number: i + 1,
        text: line.text,
        result: whole.result,
        pill: line.pill,
        day: dayOf(first),
        odds: line.odds,
        stake: line.stake,
        money: whole.money,
        ...(more ? { added: formatMoney(more, whole.money) } : {}),
        bets: g.map((b) => {
          const own = dutch ? splitLine(b, g, { names }) : betLine(b, { names });
          return { id: b.id, text: own.text, day: dayOf(b), odds: own.odds, stake: own.stake, result: b.result, pill: own.pill, notes: betNotes(b) };
        }),
        legs: betLegs(g, nba, names),
        ...(dutch ? { notes: dutchNotesOf(first.dutchId!, o.dutchNotes) } : {}),
      };
    }),
    planned: picks.map((p, i) => ({ id: p.id, text: tidyText(p.selection, names), ...games[i]!, odds: formatOdds(p.odds), day: p.date, ...(p.result ? { result: p.result } : {}) })),
    skipped: [...skipsByRung(o.skippedBets ?? [], id, chain)]
      .sort(([a], [b]) => a - b)
      .flatMap(([at, list]) => list.map((x) => ({ x, after: groups.findIndex((g) => g.includes(chain[at]!)) + 1 })))
      .map(({ x, after }): BoardSkip => {
        const b = { ...asBet(x), result: x.result };
        const odds = formatOdds(x.bet.odds);
        return {
          id: x.id,
          text: nameOf(b, names),
          why: x.why,
          result: x.result,
          label: SKIP_RESULT_LABEL[x.result],
          day: dayOf(b),
          odds,
          stake: x.bet.stake == null ? '' : formatMoney(x.bet.stake, x.bet.money),
          after,
          // no odds typed is '', never the stand-in's 0
          legs: betLegs([b], nba, names).map((l) => (x.bet.type === 'solo' ? { ...l, odds } : l)),
        };
      }),
  };
}
