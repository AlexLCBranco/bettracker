// BT-29: rollover shots. A won bet can be "banked" (kept open) so a later bet placed with its whole payout joins it:
// ordinary bets sharing a `rolloverId`, each next stake being the previous payout. The chain is ONE bet in counts
// (like a dutch) and one money item: wagered = the first stake (the rolled stakes are the same money), net profit =
// final payout − first stake. It is open while its last bet is banked, and an open shot counts as pending.

import { ownProfit, paidByBonus, profitMoney, realStake, winReturn } from './money';
import { isWinSource } from './betSource';
import { addedAt, allAdds, joinedAdds, sumAdds } from './ladderAdds';
import { ownResult, singlesOf, voidedOdds } from './rungParts';
import type { Bet, Ladder, Money } from './types';

/** The odds every shot aims at. */
export const SHOT_TARGET = 1.8;

/**
 * Odds tiers, lowest first; a tier runs from its `min` up to the next tier's. "Pepsi" is a placeholder name the owner
 * expects to rename; "Major" is reserved for something else (do not use it).
 */
export const TIERS = [
  { name: 'Mini', min: 1.1 },
  { name: 'Semi', min: 1.33 },
  { name: 'Pepsi', min: 1.51 },
  { name: 'Shot', min: 1.8 },
] as const;
export type TierName = (typeof TIERS)[number]['name'];

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The tier odds fall in (judged at 2 decimals, as shown); null under 1.10. */
export function tierOf(odds: number): TierName | null {
  const o = round2(odds);
  let t: TierName | null = null;
  for (const x of TIERS) if (o >= x.min) t = x.name;
  return t;
}

/** The tier the target belongs to ("Shot"). */
export const TARGET_TIER = tierOf(SHOT_TARGET)!;

/** The odds a next bet needs for the shot to reach the target, rounded UP to 2 decimals; null once it is there. */
export function neededOdds(shotOdds: number, target = SHOT_TARGET): number | null {
  if (!(shotOdds > 0) || round2(shotOdds) >= target) return null;
  return Math.ceil(Math.round((target / shotOdds) * 1e6) / 1e4) / 100;
}

/** What a settled bet paid back in total (stake + profit); a pending one: what it pays if it wins. */
const returned = (b: Bet) => (b.result === 'pending' ? b.stake * b.odds : b.stake + ownProfit(b));

/**
 * What a ladder's rung puts on the next one, and in which money (a pending rung: if it wins). A bonus rung never pays its
 * stake back: its winnings ride on as REAL money. Voided (or half lost), what went back to the bonus rides, still as bonus.
 */
export function ridesOn(b: Bet): { amount: number; money: Money } {
  if (b.money !== 'bonus') return { amount: round2(returned(b)), money: b.money };
  if (b.result === 'void' || b.result === 'half-lost') return { amount: round2(b.result === 'void' ? b.stake : b.stake / 2), money: 'bonus' };
  return { amount: b.result === 'pending' ? winReturn(b) : ownProfit(b), money: 'real' };
}

/** A ladder that started on bonus money: `odds` multiplies a rung by what rides on. Its odds are a bonus bet's that would make the same: 1 + winnings ÷ stake. */
function bonusLadderOdds(bets: Bet[], oddsOf: (b: Bet) => number): number {
  let paid = false;
  const times = bets.reduce((p, b) => {
    if (b.money !== 'bonus' || b.result === 'void' || b.result === 'half-lost') return p * (b.result === 'half-lost' && b.money === 'bonus' ? 0.5 : oddsOf(b));
    paid = true;
    return p * (b.result === 'won' || b.result === 'lost' || b.result === 'pending' ? b.odds - 1 : ridesOn(b).amount / b.stake);
  }, 1);
  return paid ? 1 + times : times;
}

/** BT-180: a ladder with money added on the way, as one bet on all the money put in: the odds that pay what its last rung pays (a lost one: would have). */
function addedOdds(bets: Bet[], putIn: number): number {
  const last = bets.at(-1)!;
  const end = ridesOn(last.result === 'lost' ? { ...last, result: 'pending' } : last);
  return end.amount / putIn + (bets[0]!.money === 'bonus' && end.money !== 'bonus' ? 1 : 0);
}

/** What a bet multiplies a chain by: its odds, void 1, a cash-out or half result what it really returned per unit staked. */
function factor(b: Bet): number {
  switch (b.result) {
    case 'won':
      // BT-344: less what it gave to a cash-out
      return b.gave ? returned(b) / b.stake : b.odds;
    case 'pending':
    case 'lost':
      return b.odds;
    case 'void':
      return 1;
    default:
      return returned(b) / b.stake;
  }
}

/**
 * BT-39: the stake a chain really started from. A shot banked from a dutch split started from the whole dutch: every
 * split's stake (the losing ones too), found in `all`. Any other chain: its first bet's stake.
 */
export function baseStakeOf(first: Bet, all: Bet[]): number {
  if (!first.dutchId) return first.stake;
  let total = 0;
  let seen = false;
  for (const b of all) {
    if (b.dutchId !== first.dutchId) continue;
    total += b.stake;
    if (b.id === first.id) seen = true;
  }
  if (!seen) total += first.stake;
  return round2(total);
}

/** BT-39: what a chain's first bet multiplies it by: its own factor, or for a dutch split what it returned ÷ the dutch's whole stake. */
export function firstFactor(first: Bet, all: Bet[]): number {
  if (!first.dutchId) return factor(first);
  const base = baseStakeOf(first, all);
  return base > 0 ? returned(first) / base : factor(first);
}

/** When a bet went on its chain: when it was logged, or (BT-380) put there later. */
const onChainAt = (b: Bet) => b.joinedAt ?? b.createdAt;
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const byPlace = (a: Bet, b: Bet) => cmp(onChainAt(a), onChainAt(b)) || cmp(a.createdAt, b.createdAt) || cmp(a.id, b.id);

/** A chain's bets in the order they were placed. */
export const chainOrder = (bets: Bet[]) => [...bets].sort(byPlace);

// BT-54: a leg of a chain is one bet, or a dutch placed as one leg: two or more of the chain's bets sharing a dutch id.
// (A shot banked from a dutch split, BT-39, has that split alone in the chain: it is a one-bet leg.)

/** A chain's legs in the order they were placed, each leg's bets in order. */
export function chainLegs(bets: Bet[]): Bet[][] {
  const ordered = chainOrder(bets);
  const shared = new Map<string, number>();
  for (const b of ordered) if (b.dutchId) shared.set(b.dutchId, (shared.get(b.dutchId) ?? 0) + 1);
  const legs: Bet[][] = [];
  const byDutch = new Map<string, Bet[]>();
  for (const b of ordered) {
    if (b.dutchId && shared.get(b.dutchId)! >= 2) {
      const leg = byDutch.get(b.dutchId);
      if (leg) leg.push(b);
      else {
        const l = [b];
        byDutch.set(b.dutchId, l);
        legs.push(l);
      }
    } else legs.push([b]);
  }
  return legs;
}

/**
 * BT-186: a ladder's rung as ONE bet, which is how every ladder rule reads it: a bet is itself; a dutch placed as a rung is
 * a bet of its whole stake that pays what its splits pay together (one side, or both with the extra). Lost only when it
 * paid nothing. BT-197: single legs on the rung are on every split, so their odds are in here already. Never saved, and never a row: its splits are the real bets (`chainLegs`).
 */
export function asRung(leg: Bet[]): Bet {
  const first = leg[0]!;
  if (leg.length === 1) return first;
  const clean = (n: number) => Math.round(n * 1e8) / 1e8;
  const bonus = first.money === 'bonus';
  const stake = clean(leg.reduce((s, b) => s + b.stake, 0));
  // what a split pays, in the money it pays: a bonus one its winnings only
  const pays = (b: Bet) => (b.result === 'pending' ? b.stake * (b.odds - (bonus ? 1 : 0)) : bonus ? ownProfit(b) : returned(b));
  const oddsOf = (paid: number) => (stake > 0 ? paid / stake : 0) + (bonus ? 1 : 0);
  const live = leg.filter((b) => b.result !== 'void' && b.odds > 0);
  const combined = voidedOdds(leg) ?? (live.length ? 1 / live.reduce((s, b) => s + 1 / b.odds, 0) : 1);
  const from = leg.reduce((s, b) => s + (b.fromWin ?? 0), 0);
  const waits = leg.reduce((s, b) => s + (b.waits ?? 0), 0);
  const { fromWin: _f, waits: _w, gave: _g, ...rest } = first;
  void [_f, _w, _g];
  const rung: Bet = {
    ...rest,
    dutchId: null,
    type: 'solo',
    banked: false,
    stake,
    odds: combined,
    fullOdds: null,
    cashout: null,
    wouldHave: null,
    betText: leg.map((b) => b.betText || b.legs.map((l) => l.selection).join(' + ')).join(' or '),
    legs: leg.flatMap((b) => b.legs),
    gameDate: leg.map((b) => b.gameDate).sort().at(-1)!,
    noBrainer: leg.every((b) => b.noBrainer),
    ladder: leg.find((b) => b.ladder?.taken)?.ladder ?? leg.find((b) => b.ladder)?.ladder ?? null,
    ...(from ? { fromWin: round2(from) } : {}),
    ...(waits ? { waits: round2(waits) } : {}),
  };
  const waiting = leg.filter((b) => b.result === 'pending');
  const paid = leg.reduce((s, b) => (b.result === 'pending' ? s : s + pays(b)), 0);
  // BT-197: splits whose own part is in, waiting for the singles only: each of them pays, whatever the others do
  const sure = singlesOf(leg).length ? waiting.filter((b) => ownResult(b, leg) !== 'pending') : [];
  const open = waiting.filter((b) => !sure.includes(b));
  // one side can still win: the best of them, with what is already paid
  if (waiting.length) return { ...rung, result: 'pending', odds: open.length === leg.length ? combined : oddsOf(paid + sure.reduce((s, b) => s + pays(b), 0) + Math.max(0, ...open.map(pays))) };
  if (leg.every((b) => b.result === 'void')) return { ...rung, result: 'void' };
  if (Math.round(paid * 100) <= 0) return { ...rung, result: 'lost' };
  if (bonus || (leg.some((b) => b.result === 'won') && Math.round((paid - stake) * 100) > 0)) return { ...rung, result: 'won', odds: oddsOf(paid) };
  return { ...rung, result: 'cash-out', cashout: round2(paid) };
}

/** BT-186: a ladder's rungs in the order they were placed, each as one bet. */
export const rungsOf = (chain: Bet[]): Bet[] => chainLegs(chain).map(asRung);

/** BT-186: a chain's rung that is a dutch, by one of its bets: its splits; null for any other bet. */
export const dutchRungOf = (chain: Bet[], id: string): Bet[] | null => chainLegs(chain).find((l) => l.length > 1 && l.some((b) => b.id === id)) ?? null;

/** What a leg put in: its bets' stakes. */
export const legStake = (leg: Bet[]) => round2(leg.reduce((s, b) => s + b.stake, 0));

/** What a settled leg paid back in total; a pending one: its settled bets plus the best its pending ones can return. */
export function legReturned(leg: Bet[]): number {
  if (leg.length === 1) return returned(leg[0]!);
  const settled = leg.filter((b) => b.result !== 'pending').reduce((s, b) => s + returned(b), 0);
  const pending = leg.filter((b) => b.result === 'pending').map(returned);
  return settled + (pending.length ? Math.max(...pending) : 0);
}

/** What a leg multiplies a chain by: a bet's factor; a dutch leg what it returned ÷ its stake (pending: its combined odds). */
function legFactor(leg: Bet[]): number {
  if (leg.length === 1) return factor(leg[0]!);
  if (leg.every((b) => b.result === 'pending')) return 1 / leg.reduce((s, b) => s + 1 / b.odds, 0);
  const stake = legStake(leg);
  return stake > 0 ? legReturned(leg) / stake : 0;
}

const legPending = (leg: Bet[]) => leg.some((b) => b.result === 'pending');

/** A leg that ended the chain at nothing: a lost bet, or a dutch whose every split lost. */
const legLost = (leg: Bet[]) => (leg.length === 1 ? leg[0]!.result === 'lost' : !legPending(leg) && Math.round(legReturned(leg) * 100) === 0);

/** A leg whose payout can roll on: a bankable bet, or a settled dutch that returned more than its stake. */
const legBankable = (leg: Bet[]) => (leg.length === 1 ? bankableResult(leg[0]!) : !legPending(leg) && Math.round((legReturned(leg) - legStake(leg)) * 100) > 0);

/**
 * A chain's last leg whose payout can roll on. Alone (a shot's first leg) it must be bankable on its own; after other
 * legs it only has to return something (a cash-out below its own stake too): whether the shot as a whole is up is
 * checked on the chain (canBank needs it won).
 */
const lastLegRollable = (leg: Bet[], legs: number) =>
  legs === 1 ? legBankable(leg) : !legPending(leg) && !legLost(leg) && Math.round(legReturned(leg) * 100) > 0;

const legBanked = (leg: Bet[]) => leg.some((b) => b.banked);

export type ChainOutcome = 'pending' | 'open' | 'won' | 'lost' | 'even';

export interface ChainSummary {
  /** The money put in: the first bet's stake, and on a ladder what was added on later rungs (BT-180). */
  stake: number;
  /** BT-39: the stake the chain really started from: the whole dutch's for a shot banked from a dutch split, else `stake`. */
  baseStake: number;
  /**
   * Product of the bets' odds (a void counts 1.00, a cash-out what it returned). Exact arithmetic on separate bets. A
   * shot banked from a dutch split counts that split as what it returned ÷ the whole dutch's stake (BT-39).
   */
  odds: number;
  outcome: ChainOutcome;
  /**
   * Net profit once closed (final payout − first stake, or −first stake when a bet lost); 0 while pending or open. The
   * part of the first stake that was `given` is not money put in: a ladder all on a dutch's extra win loses 0.
   */
  profit: number;
  /** BT-138: how much of the money put in came from a dutch's extra win (src/lib/ladderMoney.ts); 0 for any other chain. */
  given: number;
  /** Open: the payout banked so far, with the money added since (BT-180): what the next bet's stake must be. */
  banked: number;
  /** The money `banked` is in: the chain's own, but a won bonus rung pays real money (`ridesOn`). */
  bankedMoney: Money;
  /** Open: the odds the next bet needs to reach the target; null when it is already there. */
  needs: number | null;
  /** BT-180: a running ladder: the money added that waits for its next rung (in `banked` already); else 0. */
  waits: number;
  /** Every bet in the order placed. */
  bets: Bet[];
  /** BT-186: a ladder's rungs, a dutch as one bet (`asRung`); any other chain: its bets. */
  rungs: Bet[];
  /** BT-228: a ladder a cash-out on its last rung ended: neither won nor lost as a ladder (`outcome` still says how its money came out). */
  cashed: boolean;
}

/** BT-228: a rung that ended as a cash-out: the bet's own; a dutch's when a split was cashed out and none won. */
const rungCashed = (leg: Bet[]) => leg.some((b) => b.result === 'cash-out') && !leg.some((b) => b.result === 'won' || b.result === 'half-won');

/** `all`: the bets to find a dutch split's sibling splits in (BT-39); defaults to the chain itself. */
export function chainSummary(raw: Bet[], all: Bet[] = raw): ChainSummary {
  const bets = chainOrder(raw);
  // BT-186: a ladder is read rung by rung, a dutch as one of them
  const rungs = isLadder(bets) ? rungsOf(bets) : bets;
  const first = rungs[0]!;
  const last = rungs.at(-1)!;
  const stake = first.stake;
  const baseStake = baseStakeOf(first, all);
  const f = (b: Bet, i: number) => (i === 0 ? firstFactor(b, all) : factor(b));
  // BT-35: a ladder goes on until a rung loses or the money is taken; a void rung keeps it alive with what it returned as
  // the next stake. BT-228: so does a cash-out with a rung after it; on the last rung it ends the ladder, unless that is
  // the bet the ladder was started from, cashed out before it was a rung
  if (isLadder(bets)) {
    // BT-180: money added on the way is money put in, as the first stake is
    const added = sumAdds(joinedAdds(rungs).map((x) => x.add));
    const whole = added ? round2(stake + added) : stake;
    const odds = added ? addedOdds(rungs, whole) : first.money === 'bonus' ? bonusLadderOdds(rungs, factor) : rungs.reduce((p, b, i) => p * f(b, i), 1);
    const given = round2(rungs.reduce((t, b) => t + (b.fromWin ?? 0), 0));
    // a bonus stake was never real money put in: lost, it costs nothing
    const putIn = realStake({ stake: whole, money: first.money });
    const end = ridesOn(last);
    const waits = last.waits ?? 0;
    const base = { stake: whole, baseStake: added ? round2(baseStake + added) : baseStake, odds, profit: 0, given, banked: 0, bankedMoney: end.money, needs: null, waits: 0, bets, rungs, cashed: false };
    // it lost, even when only the dutch's extra was on it and its money reads 0
    if (rungs.some((b) => b.result === 'lost')) return { ...base, outcome: 'lost', profit: round2(given - putIn) };
    if (rungs.some((b) => b.result === 'pending')) return { ...base, outcome: 'pending', waits };
    const cashed = rungCashed(chainLegs(bets).at(-1)!);
    const startedOn = rungs.length === 1 && !!first.ladder?.from?.includes(first.id);
    if (!bets.some((b) => b.ladder?.taken) && (!cashed || startedOn)) return { ...base, outcome: 'open', banked: waits ? round2(end.amount + waits) : end.amount, waits };
    // bonus that only came back (every rung void) made nothing
    const net = end.money === 'bonus' ? 0 : round2(end.amount - putIn + given);
    const c = Math.round(net * 100);
    return { ...base, outcome: c > 0 ? 'won' : c < 0 ? 'lost' : 'even', profit: net, cashed };
  }
  // a cash-out ends the chain (the bets after it, there should be none, do not multiply it further), unless it was
  // banked: a positive cash-out banked rolls its amount on like a win. BT-54: a dutch leg counts as one leg.
  const legs = chainLegs(bets);
  const upto = legs.findIndex((l) => l.length === 1 && l[0]!.result === 'cash-out' && !l[0]!.banked);
  const counted = upto >= 0 ? legs.slice(0, upto + 1) : legs;
  const odds = counted.reduce((p, l, i) => p * (i === 0 && l.length === 1 ? firstFactor(l[0]!, all) : legFactor(l)), 1);
  const base = { stake, baseStake, odds, profit: 0, given: 0, banked: 0, bankedMoney: first.money, needs: null as number | null, waits: 0, bets, rungs, cashed: false };
  if (legs.some(legLost)) return { ...base, outcome: 'lost', profit: round2(-stake) };
  if (bets.some((b) => b.result === 'pending')) return { ...base, outcome: 'pending' };
  const end = counted.at(-1)!;
  const lastLeg = legs.at(-1)!;
  if (legBanked(lastLeg) && lastLegRollable(lastLeg, legs.length) && upto < 0) {
    return { ...base, outcome: 'open', banked: round2(legReturned(lastLeg)), needs: neededOdds(odds) };
  }
  const net = round2(legReturned(end) - stake);
  const cents = Math.round(net * 100);
  return { ...base, outcome: cents > 0 ? 'won' : cents < 0 ? 'lost' : 'even', profit: net };
}

/** BT-365: a rollover of two legs or more with a cash-out in it: its odds are what it paid, not its legs' multiplied. A ladder's are never. */
export function cashedLegs(raw: Bet[]): Bet[][] {
  const legs = chainLegs(raw);
  return isLadder(raw) || legs.length < 2 ? [] : legs.filter((l) => l.some((b) => b.result === 'cash-out') && !legPending(l) && !legLost(l));
}

/** BT-365: what a settled rollover with a cash-out in it really paid: what came back ÷ what went in. Null for any other, and for one that lost. */
function paidOdds(raw: Bet[], s: ChainSummary): number | null {
  if (chainPending(s.outcome) || !(s.baseStake > 0) || !cashedLegs(raw).length || chainLegs(raw).some(legLost)) return null;
  return round2(s.stake + s.profit) / s.baseStake;
}

/**
 * BT-118: a chain's total odds as shown (card, Bets row): its legs' odds multiplied, a dutch leg counting as its
 * combined odds, whatever the result (a lost or open chain shows what it was going for; a void counts 1.00). BT-365: in
 * a rollover a leg that was cashed out counts what it paid, and once settled the whole is what it paid (`paidOdds`). A shot banked from a dutch split counts that split on the whole dutch's stake (BT-39). Display only: money
 * (profit, Analytics) uses `chainSummary`'s odds, which follow what each leg really returned.
 */
export function chainTotalOdds(raw: Bet[], all: Bet[] = raw): number {
  const nominal = (b: Bet) => (b.result === 'void' ? 1 : b.gave ? factor(b) : b.odds);
  const ordered = chainOrder(raw);
  if (isLadder(ordered) && ordered[0]!.money === 'bonus') return bonusLadderOdds(rungsOf(ordered), nominal);
  const cashed = new Set(cashedLegs(raw).map((l) => l[0]!.id));
  const paid = cashed.size ? paidOdds(raw, chainSummary(raw, all)) : null;
  if (paid != null) return paid;
  return chainLegs(raw).reduce((p, l, i) => {
    if (cashed.has(l[0]!.id)) return p * (i === 0 && l.length === 1 ? firstFactor(l[0]!, all) : legFactor(l));
    if (l.length > 1) {
      const back = voidedOdds(l);
      if (back != null) return p * back;
      const live = l.filter((b) => b.result !== 'void' && b.odds > 0);
      return live.length ? p / live.reduce((s, b) => s + 1 / b.odds, 0) : p;
    }
    const b = l[0]!;
    if (i === 0 && b.dutchId) {
      const base = baseStakeOf(b, all);
      return base > 0 ? (p * b.stake * nominal(b)) / base : p * nominal(b);
    }
    return p * nominal(b);
  }, 1);
}

/** What a lost chain would have paid had every leg won: the stake it started from × its total odds (a bonus stake is not paid back). */
export const chainWouldPay = (raw: Bet[], all: Bet[] = raw) => {
  const first = chainOrder(raw)[0]!;
  // BT-180: with money added on the way, what its last rung would have; BT-186: or with a dutch as a rung
  if (isLadder(raw)) {
    const rungs = rungsOf(raw);
    if (rungs.length < raw.length || joinedAdds(rungs).length) return ridesOn({ ...rungs.at(-1)!, result: 'pending' }).amount;
  }
  return round2(baseStakeOf(first, all) * (chainTotalOdds(raw, all) - (first.money === 'bonus' ? 1 : 0)));
};

/** A lost chain whose odds say what it was going for: not one a cash-out ended below its stake (BT-365), whose odds are what it paid. */
export const couldPay = (raw: Bet[], s: ChainSummary) => s.outcome === 'lost' && paidOdds(raw, s) == null;

/** BT-228: a ladder with a lost rung. */
export const isDead = (s: Pick<ChainSummary, 'rungs'>) => s.rungs.some((b) => b.result === 'lost');

/** BT-239: the money in a ladder that is not over: on the rung being played, or held for the next one, with what was added and waits (BT-180); null once it is over. */
export function ridesNow(s: ChainSummary): { amount: number; money: Money } | null {
  if (s.outcome === 'open') return { amount: s.banked, money: s.bankedMoney };
  const rung = s.outcome === 'pending' ? s.rungs.find((b) => b.result === 'pending') : undefined;
  return rung ? { amount: round2(rung.stake + s.waits), money: rung.money } : null;
}

/** Pending for counts: a bet still to settle, or an open shot. */
export const chainPending = (o: ChainOutcome) => o === 'pending' || o === 'open';

/**
 * The bets as money sees them: each rollover chain replaced by ONE bet with the first bet's stake, the chain's odds and
 * a result whose profit is the chain's (won / lost / pending, a cash-out when it closed at another amount). Other bets
 * are returned as they are. Applying it twice changes nothing.
 */
export function collapseRollovers(bets: Bet[]): Bet[] {
  const chains = new Map<string, Bet[]>();
  for (const b of bets) if (b.rolloverId) chains.set(b.rolloverId, [...(chains.get(b.rolloverId) ?? []), b]);
  if (!chains.size) return bets;
  const done = new Set<string>();
  const out: Bet[] = [];
  for (const b of bets) {
    if (!b.rolloverId) {
      out.push(b);
      continue;
    }
    if (done.has(b.rolloverId)) continue;
    done.add(b.rolloverId);
    out.push(chainAsBet(chains.get(b.rolloverId)!, bets));
  }
  return out;
}

/**
 * One chain as one bet (see collapseRollovers). Money stays bet by bet: its stake is the first bet's (a dutch's other
 * splits count on their own), so a shot from a dutch split, shown at the dutch's real odds (BT-39), closes as the
 * amount it returned.
 */
export function chainAsBet(raw: Bet[], all: Bet[] = raw): Bet {
  const s = chainSummary(raw, all);
  if (raw.length === 1 && !chainPending(s.outcome) && !s.given) return { ...raw[0]!, banked: false };
  const first = s.rungs[0]!;
  const last = s.rungs.at(-1)!;
  const shown = { ...first, id: `rollover:${first.rolloverId}`, odds: s.odds, legs: s.bets.flatMap((b) => b.legs), placedDate: last.placedDate, gameDate: last.gameDate, banked: false, cashout: null };
  // BT-344: in its figures already
  delete shown.gave;
  // the mark is on the last rung: without it here, whoever counts this one bet reads a taken ladder as still open
  // BT-228: one a cash-out ended has no mark of its own
  if (isLadder(s.bets)) shown.ladder = { ...ladderOf(s.bets), ...(s.cashed ? { taken: true } : {}) };
  // BT-138: only his own part was put in; the rest came from a dutch's extra win. BT-180: money added on the way was put in
  if (s.given) delete shown.fromWin;
  shown.stake = s.stake - s.given;
  if (chainPending(s.outcome)) return { ...shown, result: 'pending' };
  if (s.outcome === 'lost' && (isLadder(s.bets) ? s.rungs.some((b) => b.result === 'lost') : chainLegs(s.bets).some(legLost))) return { ...shown, result: 'lost' };
  // a bonus that only came back was never spent
  if (isLadder(s.bets) && first.money === 'bonus' && s.bankedMoney === 'bonus') return { ...shown, result: 'void' };
  // won at exactly its odds: a plain win; anything else (void, cash-out, half results inside) as the amount returned
  const payout = round2(s.stake + s.profit - s.given);
  if (s.outcome === 'won' && !s.given && s.baseStake === s.stake && round2(s.stake * s.odds) === payout) return { ...shown, result: 'won' };
  return { ...shown, odds: paidOdds(raw, s) ?? s.odds, result: 'cash-out', cashout: payout };
}

/** A fresh chain id. */
export const newRolloverId = () => `ro-${crypto.randomUUID()}`;

/** Every bet of each chain, from `all`, keyed by chain id. */
export function chainsOf(all: Bet[]): Map<string, Bet[]> {
  const m = new Map<string, Bet[]>();
  for (const b of all) if (b.rolloverId) m.set(b.rolloverId, [...(m.get(b.rolloverId) ?? []), b]);
  return m;
}

/** A result whose payout can roll on: a win, or a cash-out that returned more than the stake. */
export const bankableResult = (b: Pick<Bet, 'result' | 'stake' | 'cashout'>) =>
  b.result === 'won' || (b.result === 'cash-out' && Math.round(((b.cashout ?? 0) - b.stake) * 100) > 0);

/** What a bet pays back in total (stake + profit). */
export const payoutOf = (b: Bet) => round2(returned(b));

/**
 * Can this bet be banked: a won or positive cash-out bet (a dutch split too), or the last bet of a closed chain that is up
 * overall, still under shot odds (BT-176), and whose last leg returned something (a cash-out below that bet's own stake
 * still rolls on). `all`: where a dutch split's siblings are found (BT-39), so its odds are the dutch's.
 */
export function canBank(b: Bet, chain: Bet[] = [], all: Bet[] = chain): boolean {
  // BT-33: a bonus bet's payout is its winnings only, in real money: it cannot roll on as the same money
  // BT-35: a ladder's rungs are never banked (a won rung rides on by itself)
  // a won dutch split starts a shot with its payout; the dutch and its shot are then one bet (see countBets)
  // BT-54: a split of a dutch leg banks the whole dutch: what it returned rolls on, whichever split won
  // BT-138: nor does a split whose win is on a ladder already
  if (b.banked || paidByBonus(b) || b.ladder || b.toLadder) return false;
  if (!b.rolloverId) return bankableResult(b);
  const legs = chainLegs(chain);
  const lastLeg = legs.at(-1);
  if (!lastLeg?.some((x) => x.id === b.id) || legBanked(lastLeg) || !lastLegRollable(lastLeg, legs.length)) return false;
  const s = chainSummary(chain, all);
  // BT-176: a chain at 1.80+ is a shot already: nothing left to roll for
  return s.outcome === 'won' && neededOdds(s.odds) != null;
}

/**
 * BT-53: what a shot's next bet needs to reach 1.80, as the tier those odds fall in and the minimum: "needs a Mini ·
 * 1.13+"; under the Mini range just "needs 1.06+" (that range has no name); "already 1.80+ (Shot)" once there.
 */
export function needsText(s: Pick<ChainSummary, 'needs'>): string {
  if (s.needs == null) return `already ${SHOT_TARGET.toFixed(2)}+ (${TARGET_TIER})`;
  const t = tierOf(s.needs);
  return t ? `needs a ${t} · ${s.needs.toFixed(2)}+` : `needs ${s.needs.toFixed(2)}+`;
}

/**
 * BT-53: a finished shot under 1.80 that can be banked again: what its next bet would need ("needs a Mini · 1.06+").
 * Null for a ladder, a chain that cannot be banked, or one already at 1.80+.
 */
export function bankAgainNeeds(chain: Bet[], all: Bet[] = chain): number | null {
  const ordered = chainOrder(chain);
  const last = ordered.at(-1);
  if (!last || isLadder(ordered) || !canBank(last, ordered, all)) return null;
  return neededOdds(chainSummary(ordered, all).odds);
}

// BT-35: ladders. A ladder is a rollover chain whose rungs carry `ladder` (its goal and whether it was taken): planned
// from its first bet, no odds target, the whole payout of each rung on the next, until a rung loses or he takes the
// money. Same money model as a shot (first stake in, final payout out, one bet in counts).

/** Is this chain a ladder (not a shot)? */
export const isLadder = (bets: Pick<Bet, 'ladder'>[]) => bets.some((b) => b.ladder != null);

/** A ladder's goal, as its rungs carry it. */
export const ladderOf = (bets: Bet[]): Ladder => {
  const ordered = chainOrder(bets);
  const l = ordered.find((b) => b.ladder)?.ladder;
  const added = allAdds(ordered);
  return { goalRungs: l?.goalRungs ?? null, goalAmount: l?.goalAmount ?? null, taken: bets.some((b) => b.ladder?.taken), ...(l?.planned?.length ? { planned: l.planned } : {}), ...(l?.from?.length ? { from: l.from } : {}), ...(l?.anyAmount ? { anyAmount: true } : {}), ...(added.length ? { added } : {}) };
};

/** A won bet, or one cashed out in profit (not in a dutch or a chain, nor with its winnings on a ladder already: BT-250), can become rung 1 of a new ladder. */
// BT-354: a bet on hypothetical bonus is never a rung: a ladder has no mark for whose money rides
export const canStartLadder = (b: Bet) => bankableResult(b) && !b.hypoBonus && !b.dutchId && !b.rolloverId && !b.toLadder;

/** The same, or a bet still pending: it is rung 1, being played. */
export const canBeRungOne = (b: Bet) => canStartLadder(b) || (b.result === 'pending' && !b.hypoBonus && !b.dutchId && !b.rolloverId);

export interface LadderProgress {
  /** The rung being played (pending), the next one to place (open), or the last one (closed). */
  rung: number;
  /** Rungs that did not lose (won, void, cash-out). */
  climbed: number;
  /** What is secured now: the stake riding on the pending rung, the payout banked (with money added since), or the final payout (0 once lost). */
  amount: number;
  /** The money `amount` is in. */
  money: Money;
  goal: Ladder;
  reached: boolean;
}

export function ladderProgress(raw: Bet[]): LadderProgress {
  const s = chainSummary(raw);
  const goal = ladderOf(raw);
  const pending = s.rungs.find((b) => b.result === 'pending');
  const climbed = s.rungs.filter((b) => b.result !== 'pending' && b.result !== 'lost').length;
  const rung = s.outcome === 'open' ? s.rungs.length + 1 : s.rungs.length;
  // what is secured so far: the stake riding on the pending rung, the payout banked, or the final payout
  const end = ridesOn(s.rungs.at(-1)!);
  const amount = s.outcome === 'lost' ? 0 : pending ? round2(pending.stake) : s.outcome === 'open' ? s.banked : end.amount;
  const money = pending && s.outcome !== 'lost' ? pending.money : end.money;
  // a goal amount is money won: a bonus stake still riding is not
  const reached = (goal.goalRungs != null && climbed >= goal.goalRungs) || (goal.goalAmount != null && money !== 'bonus' && amount >= goal.goalAmount);
  return { rung, climbed, amount, money, goal, reached };
}

/** "rung 3 of 5", "R$ 400,00 of R$ 1.600,00", or "rung 3". */
export function goalText(p: LadderProgress, money: (n: number, m: Money) => string): string {
  if (p.goal.goalRungs != null) return `rung ${p.rung} of ${p.goal.goalRungs}`;
  if (p.goal.goalAmount != null) return `${money(p.amount, p.money)} of ${money(p.goal.goalAmount, profitMoney(p.money))}`;
  return `rung ${p.rung}`;
}

/** What comes next on a ladder: "next: 800 @ 2.00" on the rung being played, "next rung: 400" once it has won; '' when it is over. */
export function ladderNext(raw: Bet[], money: (n: number, m: Money) => string): string {
  const s = chainSummary(raw);
  if (s.outcome === 'open') return `next rung: ${money(s.banked, s.bankedMoney)}`;
  const b = s.outcome === 'pending' ? s.rungs.find((x) => x.result === 'pending')! : null;
  if (!b) return '';
  const { amount, money: m } = ridesOn(b);
  return `next: ${money(amount, m)} @ ${b.odds.toFixed(2)}${s.waits ? ` + ${money(s.waits, m)}` : ''}`;
}

/**
 * BT-227: both ways the rung being played can go: "Win → H$ 11.982,14 · Lose → dead". What the ladder is at if it wins is
 * with the money added that waits (BT-180). A dutch rung with a side that has paid already does not die: what it keeps then.
 * '' when no rung is being played.
 */
export function ladderFork(s: ChainSummary, money: (n: number, m: Money) => string): string {
  if (s.outcome !== 'pending') return '';
  const leg = chainLegs(s.bets).find(legPending)!;
  const lost = asRung(leg.map((b) => (b.result === 'pending' ? { ...b, result: 'lost' as const } : b)));
  const at = (b: Bet) => {
    const { amount, money: m } = ridesOn(b);
    return money(round2(amount + s.waits), m);
  };
  return `Win → ${at(asRung(leg))} · Lose → ${lost.result === 'lost' ? 'dead' : at(lost)}`;
}

/** The rung strip: "100 → 200 → 400 → next: 800 @ 2.00" (amounts as `money` writes them). */
export function ladderStrip(raw: Bet[], money: (n: number, m: Money) => string): string {
  const s = chainSummary(raw);
  const parts = [money(s.rungs[0]!.stake, s.rungs[0]!.money)];
  for (const [i, b] of s.rungs.entries()) {
    if (b.result === 'pending') break;
    const { amount, money: m } = ridesOn(b);
    // BT-180: what was added before the next rung
    const more = i < s.rungs.length - 1 ? addedAt(s.rungs, i + 1) : s.waits;
    parts.push(b.result === 'lost' ? '✕' : `${money(amount, m)}${more ? ` + ${money(more, m)}` : ''}`);
  }
  const next = ladderNext(raw, money);
  if (next) parts.push(next);
  return parts.join(' → ');
}

export interface LadderReport {
  started: number;
  /** Average rungs climbed (rungs that did not lose); null with no ladders. */
  avgRungs: number | null;
  /** The closed ladder with the best profit. */
  best: { rolloverId: string; profit: number; rungs: number } | null;
  /** Ladders with a goal, and how many reached it. */
  withGoal: number;
  reachedGoal: number;
  /** Closed ladders' net profit. */
  netProfit: number;
}

/** Analytics: the Ladder group (BT-35). */
export function ladderReport(bets: Bet[]): LadderReport {
  const ladders = [...chainsOf(bets).entries()].filter(([, b]) => isLadder(b));
  let rungs = 0;
  let net = 0;
  let best: LadderReport['best'] = null;
  let withGoal = 0;
  let reached = 0;
  for (const [id, b] of ladders) {
    const s = chainSummary(b);
    const p = ladderProgress(b);
    rungs += p.climbed;
    if (p.goal.goalRungs != null || p.goal.goalAmount != null) {
      withGoal++;
      if (p.reached) reached++;
    }
    if (chainPending(s.outcome)) continue;
    net += s.profit;
    if (!best || s.profit > best.profit) best = { rolloverId: id, profit: s.profit, rungs: p.climbed };
  }
  return { started: ladders.length, avgRungs: ladders.length ? rungs / ladders.length : null, best, withGoal, reachedGoal: reached, netProfit: round2(net) };
}

/**
 * Taking a bet out of its ladder or rollover (added there by mistake): the bet stays, as a plain bet with its own stake,
 * odds, money and result; the chain closes up behind it. BT-186: a ladder's dutch goes out whole, one of its splits is no rung. The win a ladder started from (BT-137, BT-138) stays the ladder's. A ladder's "taken" mark moves to the rung now last.
 */
export function detachPlan(chain: Bet[], b: Bet): { id: string; patch: Partial<Bet> }[] {
  if (!b.rolloverId) return [];
  const gone = (isLadder(chain) && dutchRungOf(chain, b.id)) || [b];
  const out = gone.map((x): { id: string; patch: Partial<Bet> } => ({ id: x.id, patch: { rolloverId: null, banked: false, ladder: null, ...(x.joinedAt ? { joinedAt: null } : {}), ...(isWinSource(x.source) ? { source: null } : {}) } }));
  const rest = chainOrder(chain.filter((x) => !gone.some((g) => g.id === x.id) && x.rolloverId === b.rolloverId));
  const last = rest.at(-1);
  if (gone.some((x) => x.ladder?.taken) && last && !rest.some((x) => x.ladder?.taken)) out.push({ id: last.id, patch: { ladder: { ...(last.ladder ?? ladderOf(chain)), taken: true } } });
  return out;
}

/** An open shot or ladder: money won and banked, waiting for its next bet. */
export interface BankedItem {
  rolloverId: string;
  /** The payout banked: the next bet's stake. */
  amount: number;
  money: Bet['money'];
  /** The odds so far (product of its bets). */
  odds: number;
  /** BT-49: the first bet's stake (profit is counted against it) and unit size. */
  stake: number;
  unitSize: number | null;
  /** The odds the next bet needs to reach the target (null when there). */
  needs: number | null;
  /** How far its odds are toward the target, 0–1 (1 once there). */
  progress: number;
  /** Its bets so far. */
  legs: number;
  /** The date of its last bet (game date, else bet date): banked since. */
  since: string;
  /** One part of a split shot (src/lib/splitShot.ts): the split and the part's number. */
  split?: { id: string; n: number };
}

/** Every open shot, oldest first (the money banked longest comes first). Never a ladder: its money is "in ladders" (`inLadders`). */
export function bankedItems(bets: Bet[]): BankedItem[] {
  const out: BankedItem[] = [];
  for (const [id, chain] of chainsOf(bets)) {
    if (isLadder(chain)) continue;
    const s = chainSummary(chain, bets);
    if (s.outcome !== 'open') continue;
    const last = s.bets.at(-1)!;
    const from = s.bets.find((b) => b.splitFrom)?.splitFrom;
    out.push({
      rolloverId: id,
      amount: s.banked,
      money: s.bankedMoney,
      odds: s.odds,
      stake: s.stake,
      unitSize: s.bankedMoney === s.bets[0]!.money ? (s.bets[0]!.unitSize ?? null) : null,
      needs: s.needs,
      // on a log scale (odds multiply), judged at 2 decimals like neededOdds
      progress: s.needs == null ? 1 : Math.min(1, Math.log(Math.max(1, s.odds)) / Math.log(SHOT_TARGET)),
      legs: chainLegs(s.bets).length,
      since: last.gameDate || last.placedDate,
      ...(from ? { split: { id: from.id, n: from.n } } : {}),
    });
  }
  // the parts of a split shot one after the other
  const id = (it: BankedItem) => it.split?.id ?? it.rolloverId;
  return out.sort((a, b) => (a.since < b.since ? -1 : a.since > b.since ? 1 : id(a) !== id(b) ? (id(a) < id(b) ? -1 : 1) : (a.split?.n ?? 0) - (b.split?.n ?? 0)));
}

/** The banked amounts added up per money type, only the types that have any. */
export function bankedTotals(items: BankedItem[]): { money: Bet['money']; amount: number }[] {
  const m = new Map<Bet['money'], number>();
  for (const it of items) m.set(it.money, round2((m.get(it.money) ?? 0) + it.amount));
  return (['real', 'bonus', 'hypothetical'] as const).filter((k) => m.has(k)).map((k) => ({ money: k, amount: m.get(k)! }));
}

/**
 * BT-172: what the banked wins still waiting for their next bet have made so far, on their own: each one's payout minus its
 * stake. No net counts any of it yet (an open shot is pending there, 0), so net + this is "every banked win counted as won".
 * `units`: in units, when every bet has a unit size.
 */
export function bankedMade(bets: Bet[], units = false): { made: number; count: number } {
  const items = bankedItems(bets);
  return { made: items.reduce((t, it) => t + (it.amount - it.stake) / (units ? (it.unitSize ?? 1) : 1), 0), count: items.length };
}

// BT-49: "what if" on a banked shot: a possible next-leg odd and the shot it would make. Nothing is saved.

/** What a banked shot is now: its odds so far, the payout banked (the next stake) and the first stake. */
export interface ShotNow {
  odds: number;
  banked: number;
  stake: number;
}

export interface WhatIf {
  /** The next leg's odds, as decimal. */
  next: number;
  /** The shot's odds with that leg won: banked odds × next. */
  odds: number;
  tier: TierName | null;
  /** What the shot pays back: banked amount × next. */
  payout: number;
  /** Payout − the first stake. */
  profit: number;
}

export function whatIf(shot: ShotNow, next: number): WhatIf {
  const payout = round2(shot.banked * next);
  const odds = shot.odds * next;
  return { next, odds, tier: tierOf(odds), payout, profit: round2(payout - shot.stake) };
}

/**
 * The odds typed in the "what if" box, one per entry: entries are split by ";" or new lines, and by commas that are
 * not decimal commas (a comma followed by a space, or between dot-decimals: "1.15,1.2"). "1,15; 1,2" is two odds.
 */
export function splitOddsList(text: string): string[] {
  const out: string[] = [];
  for (const part of text.split(/[;\n\r]+/)) {
    for (const p of part.split(/,\s+/)) {
      const t = p.trim();
      if (!t) continue;
      if (t.includes('.') && t.includes(',')) out.push(...t.split(',').map((x) => x.trim()).filter(Boolean));
      else out.push(t);
    }
  }
  return out;
}

/** One line per entry typed: its "what if", or null when the entry cannot be read as odds. */
export function whatIfLines(text: string, shot: ShotNow, read: (t: string) => number | null): { text: string; result: WhatIf | null }[] {
  return splitOddsList(text).map((t) => {
    const next = read(t);
    return { text: t, result: next == null ? null : whatIf(shot, next) };
  });
}
