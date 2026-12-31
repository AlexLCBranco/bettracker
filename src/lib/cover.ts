// BT-344: a cash-out below its stake covered from a banked win. The missing part is moved from the banked win to the cash-out,
// so the cash-out comes out even and the banked win is that much smaller: the two always add up to what the bets made.
//
// What is saved is on the cash-out only: `cover`, which banked bets it took from and how much. `withCovers` marks both sides
// from every bet (`covered` on the cash-out, `gave` on the banked win); `ownProfit` (money.ts) and a shot's totals (rollover.ts)
// read the marks, so every figure follows. The marks are never saved: a win deleted, or no longer a win, gives nothing, and the
// cash-out is the small loss it was. One saved field is also what makes one undo take both sides back.
import { betLabel } from './dutch';
import { formatMoney, formatOdds, ownProfit, paidByBonus } from './money';
import { bankableResult, bankedItems, baseStakeOf, chainLegs, chainOrder, chainsOf, chainSummary, isLadder, legReturned, type BankedItem } from './rollover';
import { formatUnits, type UnitSizes } from './units';
import type { Bet, Cover } from './types';

const round2 = (n: number) => Math.round(n * 100) / 100;
const ID = /^[A-Za-z0-9_-]{1,100}$/;

/** The covers from a client, a file or the database (a list or its JSON); what does not read is left out. */
export function readCover(raw: unknown): Cover[] {
  let list = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  const out = new Map<string, number>();
  for (const x of list as { bet?: unknown; amount?: unknown }[]) {
    const [bet, amount] = [x?.bet, x?.amount];
    if (typeof bet === 'string' && ID.test(bet) && typeof amount === 'number' && Number.isFinite(amount) && amount > 0) out.set(bet, round2((out.get(bet) ?? 0) + amount));
  }
  return [...out].slice(0, 20).map(([bet, amount]) => ({ bet, amount }));
}
/** As stored; null = none. */
export const coverJSON = (c: Cover[] | null | undefined): string | null => (c?.length ? JSON.stringify(c.map(({ bet, amount }) => ({ bet, amount }))) : null);

/** A bet a cover can be on: cashed out by itself (no dutch, rollover or ladder) with his own money. */
const plainCashout = (b: Bet) => b.result === 'cash-out' && b.cashout != null && !b.dutchId && !b.rolloverId && !b.ladder && !paidByBonus(b);

/** What a cash-out still misses of its stake; 0 for any other bet. */
export const missingOf = (b: Bet): number => (plainCashout(b) ? Math.max(0, round2(-ownProfit(b))) : 0);

/** What a win has over the stake its shot started from: the most it can give and still be a win. */
function overStake(b: Bet, chain: Bet[], all: Bet[]): number {
  const leg = chainLegs(chain).find((l) => l.some((x) => x.id === b.id)) ?? [b];
  return round2(legReturned(leg) - baseStakeOf(chainOrder(chain)[0] ?? b, all));
}

/** Every bet, both sides of each cover marked. Needs all the bets, unmarked; the same list when nothing is covered. */
export function withCovers(bets: Bet[]): Bet[] {
  const cashed = chainOrder(bets.filter((b) => b.cover?.length && plainCashout(b)));
  if (!cashed.length) return bets;
  const byId = new Map(bets.map((b) => [b.id, b]));
  const chains = chainsOf(bets);
  const covered = new Map<string, number>();
  const gave = new Map<string, { amount: number; to: string[] }>();
  for (const b of cashed) {
    let left = missingOf(b);
    for (const c of b.cover!) {
      const from = byId.get(c.bet);
      if (!from || from.id === b.id || from.money !== b.money || paidByBonus(from) || !bankableResult(from)) continue;
      // hypothetical money follows its unit: two bets saved with different ones are not on one scale until they are shown
      const k = b.money === 'hypothetical' && from.unitSize && b.unitSize ? from.unitSize / b.unitSize : 1;
      const had = gave.get(from.id) ?? { amount: 0, to: [] };
      const free = round2(overStake(from, (from.rolloverId && chains.get(from.rolloverId)) || [from], bets) - had.amount);
      const take = Math.min(left, c.amount, free / k);
      if (!(round2(take) > 0)) continue;
      left = round2(left - take);
      covered.set(b.id, round2((covered.get(b.id) ?? 0) + take));
      gave.set(from.id, { amount: round2(had.amount + take * k), to: [...had.to, b.id] });
    }
  }
  if (!gave.size) return bets;
  return bets.map((b) => {
    const [c, g] = [covered.get(b.id), gave.get(b.id)];
    return c ? { ...b, covered: c } : g ? { ...b, gave: g } : b;
  });
}

/** A banked win that can cover (part of) a cash-out. */
export interface CoverOffer {
  item: BankedItem;
  /** The bet that gives: the shot's last one. */
  bet: Bet;
  label: string;
  /** What it gives: the whole missing part, or what leaves it at its floor. */
  takes: number;
  /** What is banked after. */
  after: number;
}

const keptItems = new WeakMap<Bet[], BankedItem[]>();
const itemsOf = (all: Bet[]) => {
  const had = keptItems.get(all);
  if (had) return had;
  const made = bankedItems(all);
  keptItems.set(all, made);
  return made;
};

/**
 * The banked wins this cash-out can take its missing part from, the newest first. None goes under 1u, nor under the stake its
 * shot started from (it would be no win any more): one with nothing over that is not offered, one with less than is missing gives what it has.
 */
export function coverOffers(b: Bet, all: Bet[], sizes: UnitSizes): CoverOffer[] {
  const missing = missingOf(b);
  if (!(missing > 0)) return [];
  const chains = chainsOf(all);
  return itemsOf(all)
    .filter((it) => it.money === b.money)
    .flatMap((item): CoverOffer[] => {
      const chain = chainOrder(chains.get(item.rolloverId) ?? []);
      const bet = chainLegs(chain).at(-1)?.find((x) => bankableResult(x) && !paidByBonus(x));
      if (!bet) return [];
      const unit = item.unitSize ?? sizes[item.money] ?? 0;
      const spare = round2(Math.min(item.amount - unit, overStake(bet, chain, all)));
      const takes = Math.min(missing, spare);
      return takes > 0 ? [{ item, bet, label: bet.betText || betLabel(bet), takes, after: round2(item.amount - takes) }] : [];
    })
    .reverse();
}

/** The cash-out's `cover` with this offer taken too. */
export const withOffer = (b: Bet, o: Pick<CoverOffer, 'bet' | 'takes'>): Cover[] => readCover([...(b.cover ?? []), { bet: o.bet.id, amount: o.takes }]);

/** Can its cover be taken off: only while every win it took from still waits for its next bet, whose stake would be another one. */
export function canUncover(b: Bet, all: Bet[]): boolean {
  if (!b.covered) return false;
  const open = new Set(itemsOf(all).map((it) => it.rolloverId));
  const chains = chainsOf(all);
  return b.cover!.every((c) => {
    const from = all.find((x) => x.id === c.bet);
    return !from?.gave?.to.includes(b.id) || !from.rolloverId || open.has(from.rolloverId) || chains.get(from.rolloverId)!.length === 1;
  });
}

/** An amount of a bet: "0,1u", or money when it has no unit size. */
export const coverAmount = (n: number, b: Pick<Bet, 'unitSize' | 'money'>) => (b.unitSize ? formatUnits(n / b.unitSize) : formatMoney(n, b.money));

/** Under a covered cash-out: "covered 0,1u from Jokic 5+ ast"; '' for any other bet. `name`: how a bet is written. */
export function coveredText(b: Bet, all: Bet[], name: (b: Bet) => string): string {
  if (!b.covered) return '';
  const from = b.cover!.flatMap((c) => all.find((x) => x.id === c.bet && x.gave?.to.includes(b.id)) ?? []);
  return `Covered ${coverAmount(b.covered, b)} from ${from.map(name).join(' and ')}`;
}

/** Under the win that gave: "1.50 → 1.40 · covered Maxey 2 4q pts cash-out", the shot's odds up to this bet; '' for any other bet. */
export function gaveText(b: Bet, all: Bet[], name: (b: Bet) => string): string {
  if (!b.gave) return '';
  const chain = b.rolloverId ? chainOrder(all.filter((x) => x.rolloverId === b.rolloverId)) : [b];
  const legs = isLadder(chain) ? [[b]] : chainLegs(chain);
  const upTo = legs.slice(0, legs.findIndex((l) => l.some((x) => x.id === b.id)) + 1).flat();
  const odds = (bets: Bet[]) => formatOdds(chainSummary(bets, all).odds, 2);
  const to = b.gave.to.flatMap((id) => all.find((x) => x.id === id) ?? []).map((x) => `${name(x)} cash-out`);
  return `${odds(upTo.map((x) => (x.id === b.id ? { ...x, gave: undefined } : x)))} → ${odds(upTo)} · covered ${to.join(' and ')}`;
}
