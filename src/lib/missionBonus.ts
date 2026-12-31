// BT-309: the bonus a mission paid, followed into the PP batch it was played on. `bonusFrom` on the batch is the mission's
// id and it only links: nothing moves in the bankroll. A link holds while the batch uses a real bonus and the mission is
// there, claimed and paid in bonus money; one mission has one batch (the first made, should two ever name it).
// BT-311: or into bets: `bonusBets` on the mission. A bonus limited to one game (`only`) is offered to a bonus bet on it when that
// is saved, and reminded of on the game's day. BT-354: hypothetical bonus the same way, for H$ batches and H$ bets only.
// The app only says so: a bet on another game is saved as any other.

import { normalize } from './autocomplete';
import type { MoneyEntry } from './bankroll';
import { onGame, paysBonus, type Mission, type OnlyOn } from './missions';
import { formatMoney, ownProfit, paidByBonus, profitMoney } from './money';
import { isMixed, newestFirst, ticketView, type PPBatch } from './pp';
import { situationOf } from './situation';
import type { Bet, Money } from './types';

const round2 = (n: number) => Math.round(n * 100) / 100;

type Tied = Pick<Mission, 'id' | 'claimEntryId' | 'rewardMoney' | 'hypoBonus' | 'bonusBets'>;
const paidBonus = (m: Tied) => !!m.claimEntryId && paysBonus(m);
/** The same kind of bonus: B$, or hypothetical. */
const sameKind = (m: Pick<Mission, 'hypoBonus'>, x: { money: Money }) => !!m.hypoBonus === (x.money === 'hypothetical');

/** Is any of it paid by a bonus he really had? In H$ a bonus is a rehearsal. */
export const usesBonus = (b: Pick<PPBatch, 'money' | 'bonus' | 'tickets'>) => b.money === 'bonus' || (b.money === 'real' && isMixed(b));
/** Can this mission's bonus be what the batch was made with? A hypothetical one is for an H$ batch with a bonus, any other for real money. */
const canPay = (m: Pick<Mission, 'hypoBonus'>, b: Pick<PPBatch, 'money' | 'bonus' | 'tickets'>) => (m.hypoBonus ? b.money === 'hypothetical' && isMixed(b) : usesBonus(b));

/** BT-311: the bets a claimed mission's bonus was played with, void ones left out: that money came back. */
export function betsOfMission(m: Tied, bets: Bet[]): Bet[] {
  if (!paidBonus(m) || !m.bonusBets.length) return [];
  const ids = new Set(m.bonusBets);
  // a half of a split shot is the bet it was
  return bets.filter((b) => paidByBonus(b) && sameKind(m, b) && b.result !== 'void' && (ids.has(b.id) || ids.has(b.splitFrom?.bet ?? '')));
}

/** The batch a claimed mission's bonus went into. */
export function batchOfMission(m: Tied, batches: PPBatch[]): PPBatch | null {
  if (!paidBonus(m)) return null;
  return batches.filter((b) => b.bonusFrom === m.id && canPay(m, b)).reduce<PPBatch | null>((a, b) => (a && a.createdAt <= b.createdAt ? a : b), null);
}

/** The mission whose bonus a batch was made with. */
export function missionOfBatch(batch: PPBatch, missions: Mission[], batches: PPBatch[]): Mission | null {
  const m = missions.find((x) => x.id === batch.bonusFrom);
  return m && batchOfMission(m, batches)?.id === batch.id ? m : null;
}

/** What "Bonus from mission…" offers: the claimed bonuses at this book, of the batch's kind (`money`), not on another batch or on a bet, newest first. The batch's own is always there. */
export function missionsToTie(book: string, batch: string | null, missions: Mission[], batches: PPBatch[], bets: Bet[] = [], money: Money = 'real'): Mission[] {
  return missions
    .filter((m) => {
      if (!paidBonus(m) || !sameKind(m, { money })) return false;
      const on = batchOfMission(m, batches)?.id;
      return on ? on === batch : normalize(m.book) === normalize(book) && !betsOfMission(m, bets).length;
    })
    .sort((a, b) => b.startDate.localeCompare(a.startDate) || b.createdAt.localeCompare(a.createdAt));
}

/** What "Used on a PP batch…" offers: the batches at the mission's book that use a bonus and have no mission yet, newest first. */
export const batchesToTie = (m: Pick<Mission, 'book' | 'hypoBonus'>, missions: Mission[], batches: PPBatch[]): PPBatch[] =>
  newestFirst(batches.filter((b) => canPay(m, b) && normalize(b.book) === normalize(m.book) && !missionOfBatch(b, missions, batches)));

export interface BonusPlay {
  /** The bonus claimed. */
  amount: number;
  batch: PPBatch | null;
  /** BT-311: on no batch, the bets it was played with. */
  bets: Bet[];
  /** none: on no batch and no bet; waiting: no PP placed on the bonus (or every one void); running: some of them open; paid: all settled. */
  state: 'none' | 'waiting' | 'running' | 'paid';
  /** What the bonus is written in, and what it wins: B$ and R$, or both in H$. */
  money: Money;
  wins: Money;
  /** The money the bonus PPs, or those bets, won; 0 until all of them are settled. */
  paid: number;
}

/** What became of a mission's bonus; null when it is not claimed, or was not paid in bonus money. Placed PPs only, as the batch's own line. */
export function bonusPlay(m: Tied & Pick<Mission, 'rewardAmount'>, batches: PPBatch[], bets: Bet[] = []): BonusPlay | null {
  if (!paidBonus(m)) return null;
  const batch = batchOfMission(m, batches);
  const on = batch ? [] : betsOfMission(m, bets);
  const play = (state: BonusPlay['state'], paid = 0): BonusPlay => ({ amount: m.rewardAmount, money: m.rewardMoney, wins: profitMoney(m.rewardMoney), batch, bets: on, state, paid });
  if (!batch) {
    if (!on.length) return play('none');
    return on.some((b) => b.result === 'pending') ? play('running') : play('paid', round2(on.reduce((s, b) => s + ownProfit(b), 0)));
  }
  const mine = batch.tickets.filter((t) => t.placed).map((t) => ticketView(t, batch)).filter((v) => v.bonus && v.result !== 'void');
  if (!mine.length) return play('waiting');
  if (mine.some((v) => v.result === 'pending')) return play('running');
  return play('paid', round2(mine.reduce((s, v) => s + v.profit, 0)));
}

/** BT-311: a claimed bonus for one game only that is still to be played. */
export interface LimitedBonus {
  mission: Mission;
  only: OnlyOn;
  /** What is in the bankroll for it. */
  amount: number;
}

/** They are known by their entry in the bankroll: one taken out of it by hand is no bonus to play. The nearest game first. */
export function limitedBonuses(missions: Mission[], entries: MoneyEntry[], batches: PPBatch[], bets: Bet[]): LimitedBonus[] {
  return entries
    .flatMap((e): LimitedBonus[] => {
      const mission = e.mission && missions.find((m) => m.id === e.mission && m.claimEntryId === e.id);
      if (!mission || !mission.only) return [];
      const state = bonusPlay(mission, batches, bets)?.state;
      return state === 'none' || state === 'waiting' ? [{ mission, only: mission.only, amount: e.amount }] : [];
    })
    .sort((a, b) => a.only.date.localeCompare(b.only.date) || a.mission.createdAt.localeCompare(b.mission.createdAt));
}

/** The ones to remind of: only on the game's own day. */
export const bonusesToday = (bonuses: LimitedBonus[], today: string) => bonuses.filter((x) => x.only.date === today);

/** "B$ 10,00 bonus to play on Brazil x Chile today, live". */
export const remindText = ({ mission, only, amount }: Pick<LimitedBonus, 'only' | 'amount'> & { mission: Pick<Mission, 'rewardMoney'> }): string => `${formatMoney(amount, mission.rewardMoney)} bonus to play on ${only.game} today${only.situation ? `, ${only.situation}` : ''}`;

/** Is it a bet that bonus can be played on? `situation`: of the bet as a whole. */
export const fitsBonus = (m: Pick<Mission, 'book' | 'hypoBonus'>, only: OnlyOn, b: Bet, situation = b.situation): boolean =>
  paidByBonus(b) && sameKind(m, b) && b.result !== 'void' && normalize(b.book) === normalize(m.book) && onGame({ game: only.game, gameDate: only.date }, b) && (!only.situation || only.situation === situation);

/** Among `some` (a save's bets, or all of them), the bets a mission's limited bonus may have been played with: on no mission yet. */
export function betsToTie(m: Mission, some: Bet[], missions: Mission[], bets: Bet[]): Bet[] {
  if (!m.only || !some.length) return [];
  const taken = new Set(missions.flatMap((x) => betsOfMission(x, bets).map((b) => b.id)));
  const situation = situationOf(bets);
  return some.filter((b) => !taken.has(b.id) && fitsBonus(m, m.only!, b, situation(b)));
}
