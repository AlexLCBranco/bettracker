// BT-309: the bonus a mission paid, followed into the PP batch it was played on. `bonusFrom` on the batch is the mission's
// id and it only links: nothing moves in the bankroll. A link holds while the batch uses a real bonus and the mission is
// there, claimed and paid in bonus money; one mission has one batch (the first made, should two ever name it).

import { normalize } from './autocomplete';
import type { Mission } from './missions';
import { isMixed, newestFirst, ticketView, type PPBatch } from './pp';

const round2 = (n: number) => Math.round(n * 100) / 100;

type Tied = Pick<Mission, 'id' | 'claimEntryId' | 'rewardMoney'>;
const paidBonus = (m: Tied) => !!m.claimEntryId && m.rewardMoney === 'bonus';

/** Is any of it paid by a bonus he really had? In H$ a bonus is a rehearsal. */
export const usesBonus = (b: Pick<PPBatch, 'money' | 'bonus' | 'tickets'>) => b.money === 'bonus' || (b.money === 'real' && isMixed(b));

/** The batch a claimed mission's bonus went into. */
export function batchOfMission(m: Tied, batches: PPBatch[]): PPBatch | null {
  if (!paidBonus(m)) return null;
  return batches.filter((b) => b.bonusFrom === m.id && usesBonus(b)).reduce<PPBatch | null>((a, b) => (a && a.createdAt <= b.createdAt ? a : b), null);
}

/** The mission whose bonus a batch was made with. */
export function missionOfBatch(batch: PPBatch, missions: Mission[], batches: PPBatch[]): Mission | null {
  const m = missions.find((x) => x.id === batch.bonusFrom);
  return m && batchOfMission(m, batches)?.id === batch.id ? m : null;
}

/** What "Bonus from mission…" offers: the claimed bonuses at this book not on another batch, newest first. The batch's own is always there. */
export function missionsToTie(book: string, batch: string | null, missions: Mission[], batches: PPBatch[]): Mission[] {
  return missions
    .filter((m) => {
      if (!paidBonus(m)) return false;
      const on = batchOfMission(m, batches)?.id;
      return on ? on === batch : normalize(m.book) === normalize(book);
    })
    .sort((a, b) => b.startDate.localeCompare(a.startDate) || b.createdAt.localeCompare(a.createdAt));
}

/** What "Used on a PP batch…" offers: the batches at the mission's book that use a bonus and have no mission yet, newest first. */
export const batchesToTie = (m: Pick<Mission, 'book'>, missions: Mission[], batches: PPBatch[]): PPBatch[] =>
  newestFirst(batches.filter((b) => usesBonus(b) && normalize(b.book) === normalize(m.book) && !missionOfBatch(b, missions, batches)));

export interface BonusPlay {
  /** The bonus claimed. */
  amount: number;
  batch: PPBatch | null;
  /** none: on no batch; waiting: no PP placed on the bonus (or every one void); running: some of them open; paid: all settled. */
  state: 'none' | 'waiting' | 'running' | 'paid';
  /** The real money the bonus PPs won; 0 until all of them are settled. */
  paid: number;
}

/** What became of a mission's bonus; null when it is not claimed, or was not paid in bonus money. Placed PPs only, as the batch's own line. */
export function bonusPlay(m: Tied & Pick<Mission, 'rewardAmount'>, batches: PPBatch[]): BonusPlay | null {
  if (!paidBonus(m)) return null;
  const batch = batchOfMission(m, batches);
  const play = (state: BonusPlay['state'], paid = 0): BonusPlay => ({ amount: m.rewardAmount, batch, state, paid });
  if (!batch) return play('none');
  const mine = batch.tickets.filter((t) => t.placed).map((t) => ticketView(t, batch)).filter((v) => v.bonus && v.result !== 'void');
  if (!mine.length) return play('waiting');
  if (mine.some((v) => v.result === 'pending')) return play('running');
  return play('paid', round2(mine.reduce((s, v) => s + v.profit, 0)));
}
