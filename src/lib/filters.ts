import { normalize } from './autocomplete';
import { betLead } from './earlyLead';
import { countedAs, withWholeGroups, type CountedKind } from './dutch';
import type { Bet, BetType, Money, Result, Situation } from './types';

/** "dutch" = bets logged as a dutch; "solo" = solo bets that are not part of one. */
export type TypeFilter = BetType | 'dutch' | '';

export interface Filters {
  /** Placed-date range, "YYYY-MM-DD" or "". */
  from: string;
  to: string;
  book: string;
  sport: string;
  type: TypeFilter;
  situation: Situation | '';
  result: Result | '';
  /** Free text over bet text, game, market, selection and the Pre / Live / Post notes (BT-52). */
  text: string;
  /** Real or hypothetical money only (BT-14); "" = both. */
  money: Money | '';
  /** Only the bets the headline record counts as this (a win, a loss, void, cash-out, half results, break-even); "" = all. */
  other: CountedKind | '';
}

export const NO_FILTERS: Filters = { from: '', to: '', book: '', sport: '', type: '', situation: '', result: '', text: '', money: '', other: '' };

const typeOf = (b: Bet): TypeFilter => (b.dutchId ? 'dutch' : b.type);

/** From / To go by the game date (the bet date when it has none), like the Bets log. */
const gameDay = (b: Bet) => b.gameDate || b.placedDate;

/** Whether a bet matches the filters by itself (`other` is about whole rows: `filterBets`). */
export function betMatches(f: Filters): (b: Bet) => boolean {
  const book = normalize(f.book);
  const sport = normalize(f.sport);
  const text = normalize(f.text);
  return (b) =>
    (!f.from || gameDay(b) >= f.from) &&
    (!f.to || gameDay(b) <= f.to) &&
    (!book || normalize(b.book) === book) &&
    (!sport || b.legs.some((l) => normalize(l.sport) === sport)) &&
    (!f.type || typeOf(b) === f.type) &&
    (!f.situation || b.situation === f.situation) &&
    (!f.result || b.result === f.result) &&
    (!f.money || b.money === f.money) &&
    (!text || [b.betText, b.preAnalysis, b.liveAnalysis, b.postAnalysis, ...b.legs.flatMap((l) => [l.game, l.market, l.selection]), betLead(b)?.chip ?? '', b.cancelled?.length ? 'Cancelled ladder' : ''].some((s) => normalize(s).includes(text)));
}

/** The bets matching every filter. A dutch matches as a whole when any of its bets matches. */
export function filterBets(bets: Bet[], f: Filters): Bet[] {
  const whole = withWholeGroups(bets, bets.filter(betMatches(f)));
  return f.other ? countedAs(whole, f.other) : whole;
}
