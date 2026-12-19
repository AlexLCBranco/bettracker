// BT-130: replacing a leg of a PP batch (void, blocked, or at odds that moved), PP by PP: each PP it is on swaps it for
// another leg, leaves it out or keeps it. Everything here is worked out from the batch and the choices; nothing is
// saved until `replaceLeg`'s result is, in one go.

import { isFootball, teamOf, type NbaSchedule } from './boxScore';
import { addDays, formatShortDate, todayISO } from './dates';
import { sameGame, shotPairRepeats } from './ppBuilder';
import { onBonus, suggestStake, ticketLegs, ticketStake, ticketView, voidFactor, type PPBatch, type PPLeg, type PPTicket, type TicketView } from './pp';
import { gameTeams, splitGames } from './tidy';

type Pool = Pick<PPBatch, 'legs' | 'tickets'>;

// ---- "Started": only what the app can know, never a guess

export interface Nba {
  schedule: NbaSchedule;
  teams: Map<string, string>;
}

export interface Start {
  state: 'started' | 'not' | 'unknown';
  /** "Knicks @ Wizards started", "LeBron 25+ won"; '' unless started. */
  why: string;
}

const NOT: Start = { state: 'not', why: '' };
const UNKNOWN: Start = { state: 'unknown', why: '' };

const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** How long after a batch's placed date a leg with no day of its own can be played. */
const WINDOW_DAYS = 7;

/**
 * Has this NBA game tipped off? `day`: the day typed on a combo's part; else the game is one the two teams play within a
 * week of the batch's placed date. Two meetings that disagree, no meeting, or no known time: not known.
 */
function gameStart(game: string, sport: string, when: { day: string } | { from: string }, nba: Nba, now: number): Start {
  const sides = isFootball(sport) ? [] : gameTeams(game);
  const [a, b] = [teamOf(nba.teams, sides[0] ?? ''), teamOf(nba.teams, sides[1] ?? '')];
  if (!a || !b || a === b) return UNKNOWN;
  const found = nba.schedule.games.filter(([, date, away, home, start]) => {
    if (!((away === a && home === b) || (away === b && home === a))) return false;
    const local = start ? localDay(new Date(start)) : date;
    if ('day' in when) return date === when.day || local === when.day;
    return local >= when.from && local <= addDays(when.from, WINDOW_DAYS);
  });
  if (!found.length || found.some((g) => !g[4])) return UNKNOWN;
  const passed = found.filter((g) => Date.parse(g[4]!) <= now).length;
  if (passed === found.length) return { state: 'started', why: `${game.trim()} started` };
  return passed ? UNKNOWN : NOT;
}

const first = (all: Start[]): Start => all.find((s) => s.state === 'started') ?? (!all.length || all.some((s) => s.state === 'unknown') ? UNKNOWN : NOT);

/** Whether a leg is under way: settled, an NBA game past its tip-off, or a combo part dated before today. A void leg (or part) never is. */
export function legStart(leg: PPLeg, placedDate: string, nba: Nba, now = Date.now()): Start {
  if (leg.result === 'void') return NOT;
  if (leg.result !== 'pending') return { state: 'started', why: `${leg.selection || 'a leg'} ${leg.result}` };
  if (!leg.parts.length) return first(splitGames(leg.game).map((g) => gameStart(g, leg.sport, { from: placedDate }, nba, now)));
  const today = todayISO(new Date(now));
  return first(
    leg.parts
      .filter((x) => !x.void)
      .map((x) => {
        if (x.date && x.date < today) return { state: 'started', why: `${x.selection || 'a part'} was on ${formatShortDate(x.date)}` };
        return gameStart(x.game, x.sport, x.date ? { day: x.date } : { from: placedDate }, nba, now);
      }),
  );
}

/** Whether anything on a PP has started. */
export const ticketStart = (t: PPTicket, batch: Pick<PPBatch, 'legs' | 'placedDate'>, nba: Nba, now = Date.now()): Start => first(ticketLegs(t, batch.legs).map((l) => legStart(l, batch.placedDate, nba, now)));

// ---- What each PP can do, and what is picked to begin with

export type Choice = 'swap' | 'leave' | 'keep';
/** Dead: no choice at all. Decided: every other leg is settled, so no swap. */
export type Lock = 'dead' | 'decided' | null;

export function lockOf(t: PPTicket, legs: PPLeg[], legId: string): Lock {
  const mine = ticketLegs(t, legs);
  if (mine.some((l) => l.result === 'lost')) return 'dead';
  const others = mine.filter((l) => l.id !== legId);
  return others.length && others.every((l) => l.result !== 'pending') ? 'decided' : null;
}

/** Can any PP with this leg take another one? (The "Replace" button of the void notice.) */
export const canReplace = (batch: Pool, legId: string) => batch.tickets.some((t) => t.legIds.includes(legId) && !lockOf(t, batch.legs, legId));

/** The choice a PP starts with; null when it has none (dead). */
export function firstChoice(t: PPTicket, batch: Pick<PPBatch, 'legs' | 'placedDate'>, legId: string, nba: Nba, now = Date.now()): Choice | null {
  const lock = lockOf(t, batch.legs, legId);
  if (lock === 'dead') return null;
  const isVoid = batch.legs.find((l) => l.id === legId)?.result === 'void';
  // already left out of this PP by an earlier replace: it stays so
  if (!isVoid && t.out?.includes(legId)) return 'leave';
  if (!lock && !t.placed && ticketStart(t, batch, nba, now).state !== 'started') return 'swap';
  return isVoid ? 'leave' : 'keep';
}

// ---- The plan and what it makes of the batch

export interface LinePlan {
  choice: Choice;
  /** This PP's own new leg; absent: the main one. */
  leg?: string;
  /** Typed on the line (NaN: typed, but not a number above 0). */
  stake?: number;
  /** The book's price for the PP with its new leg (NaN: typed, but not odds). */
  bookOdds?: number;
}

export interface Plan {
  legId: string;
  /** The main new leg's id: a pool leg, a typed one, or the leg itself (the same leg at a new price). */
  main: string | null;
  /** Legs typed here; only the ones a PP takes are added to the pool. */
  typed: PPLeg[];
  /** Pool legs' prices for the swapped PPs only, by leg id (NaN: typed, but not odds). */
  prices: Record<string, number>;
  lines: Record<string, LinePlan>;
  /** Take the old leg out of the pool when no PP has it any more (never a void one). */
  removeOld?: boolean;
}

export interface Line {
  ticket: PPTicket;
  lock: Lock;
  choice: Choice | null;
  /** Why this line cannot be saved as it is; '' when it can. */
  error: string;
  /** The error is a rule against that leg on this PP (same game, already on it). */
  barred: boolean;
  warnings: string[];
  before: TicketView;
  after: TicketView;
  stake: number;
  /** What an empty stake box means on this line. */
  suggested: number;
  /** The book's odds typed for the old legs, dropped by the swap. */
  cleared: number | null;
}

export interface Replaced {
  legs: PPLeg[];
  tickets: PPTicket[];
  lines: Line[];
  /** The old leg is on no PP any more and is not void: ask whether to remove it. */
  orphan: boolean;
}

const omit = (o: Record<string, number> | undefined, key: string) => Object.fromEntries(Object.entries(o ?? {}).filter(([k]) => k !== key));
/** The ticket without its empty extras, so a PP never touched reads exactly as before. */
function tidy(t: PPTicket): PPTicket {
  const { legOdds, out, was, ...rest } = t;
  return { ...rest, ...(legOdds && Object.keys(legOdds).length ? { legOdds } : {}), ...(out?.length ? { out } : {}), ...(was?.length ? { was } : {}) };
}

/** A PP with `next` in the old leg's place. `price`: what this PP gets it at, when not the pool's price. */
function swapped(t: PPTicket, old: PPLeg, next: PPLeg, price: number | undefined, legs: PPLeg[]): PPTicket {
  const same = next.id === old.id;
  const legOdds = omit(t.legOdds, old.id);
  // kept as the price with every part counting, so a part going void later moves it as it moves the leg's
  if (price != null && Math.abs(price - next.odds) > 1e-9) legOdds[next.id] = next.fullOdds ? (price * next.fullOdds) / next.odds : price;
  const had = old.selection || 'a leg';
  const text = same ? `${had} @ ${(ticketLegs(t, legs).find((l) => l.id === old.id)?.odds ?? old.odds).toFixed(2)}` : had;
  const was = [...(t.was ?? []).map((w) => (w.leg === old.id ? { ...w, leg: next.id } : w)), { leg: next.id, text }].filter((w) => w.text !== next.selection);
  return tidy({ ...t, legIds: t.legIds.map((id) => (id === old.id ? next.id : id)), legOdds, out: (t.out ?? []).filter((x) => x !== old.id), was, oddsOverride: null });
}

const sameLegs = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** The batch as the plan leaves it, with every PP the leg is on (by number) checked. A line with an error stays as it was. */
export function replaceLeg(batch: PPBatch, plan: Plan): Replaced {
  const old = batch.legs.find((l) => l.id === plan.legId);
  if (!old) return { legs: batch.legs, tickets: batch.tickets, lines: [], orphan: false };
  const pool = [...batch.legs, ...plan.typed];
  const byId = new Map(pool.map((l) => [l.id, l]));
  const mine = batch.tickets.filter((t) => t.legIds.includes(old.id)).sort((a, b) => a.number - b.number);
  const isSwap = (t: PPTicket) => plan.lines[t.id]?.choice === 'swap' && !lockOf(t, batch.legs, old.id);

  // what the other PPs pay: the ones not swapped; when all are, what they paid with the old leg still counting
  const rest = batch.tickets.filter((t) => !isSwap(t));
  const others = rest.length ? { ...batch, legs: pool, tickets: rest } : { ...batch, legs: pool.map((l) => (l.id === old.id && l.result === 'void' ? { ...l, result: 'pending' as const } : l)), tickets: batch.tickets };

  const done = new Map<string, PPTicket>();
  const errors = new Map<string, string>();
  const barred = new Set<string>();
  const newLeg = new Map<string, string>();
  const suggestions = new Map<string, number>();
  for (const t of mine) {
    const lock = lockOf(t, batch.legs, old.id);
    const line = plan.lines[t.id];
    if (lock === 'dead' || !line) continue;
    const fail = (why: string) => errors.set(t.id, why);
    if (line.choice === 'keep') {
      if (t.out?.includes(old.id)) done.set(t.id, tidy({ ...t, out: t.out.filter((x) => x !== old.id) }));
      continue;
    }
    if (line.choice === 'leave') {
      // a void leg already counts as void everywhere; undone later, it counts again on the PPs that still have it
      if (old.result !== 'void' && !t.out?.includes(old.id)) done.set(t.id, { ...t, out: [...(t.out ?? []), old.id] });
      continue;
    }
    if (lock) {
      fail('Already decided: every other leg is settled');
      continue;
    }
    const next = byId.get(line.leg ?? plan.main ?? '');
    if (!next) {
      fail('Pick the new leg');
      continue;
    }
    const price = plan.prices[next.id];
    if (price != null && !(price > 1)) {
      fail(`${next.selection || 'The new leg'}: odds must be above 1`);
      continue;
    }
    if (next.id === old.id) {
      const now = ticketLegs({ ...t, out: [] }, batch.legs).find((l) => l.id === old.id)!.odds;
      if (Math.abs((price ?? next.odds) - now) < 1e-9) {
        fail('Type the new price: this PP already has the leg at this one');
        continue;
      }
    } else if (t.legIds.includes(next.id)) {
      barred.add(t.id);
      fail(`${next.selection || 'The new leg'} is already on this PP: pick another leg or leave it out`);
      continue;
    } else {
      const clash = t.legIds.map((id) => byId.get(id)).find((l) => l && l.id !== old.id && sameGame(l, next));
      if (clash) {
        barred.add(t.id);
        fail(`Same game as ${clash.selection || 'another leg'}: pick another leg for this PP or leave it out`);
        continue;
      }
    }
    if (line.bookOdds != null && !(line.bookOdds > 1)) {
      fail("The book's odds must be above 1");
      continue;
    }
    let after = swapped(t, old, next, price, batch.legs);
    // the book's price is for the PP as it is now; stored as for all its legs, the void ones included
    if (line.bookOdds != null) after = { ...after, oddsOverride: line.bookOdds * voidFactor(ticketLegs(after, pool)) };
    const odds = ticketView(after, { ...batch, legs: pool }).odds;
    const suggested = t.placed ? ticketStake(t, batch) : suggestStake(odds, others, onBonus(t, batch));
    suggestions.set(t.id, suggested);
    if (line.stake != null && !(line.stake > 0)) {
      fail('Stake must be above 0');
      continue;
    }
    if (line.stake != null) after = { ...after, stake: line.stake };
    else if (!t.placed) after = { ...after, stake: suggested };
    done.set(t.id, after);
    newLeg.set(t.id, next.id);
  }

  const tickets = batch.tickets.map((t) => done.get(t.id) ?? t);
  const used = new Set(tickets.flatMap((t) => t.legIds));
  const orphan = !used.has(old.id) && old.result !== 'void';
  const legs = [...batch.legs.filter((l) => !(orphan && plan.removeOld && l.id === old.id)), ...plan.typed.filter((l) => used.has(l.id))];

  const result = { ...batch, legs: pool, tickets };
  const repeats = shotPairRepeats(result);
  const min = typeof batch.scheme?.bandMin === 'number' ? batch.scheme.bandMin : 0;
  const lines = mine.map((t): Line => {
    const lock = lockOf(t, batch.legs, old.id);
    const now = done.get(t.id) ?? t;
    const before = ticketView(t, batch);
    const after = ticketView(now, result);
    const added = newLeg.get(t.id);
    const warnings: string[] = [];
    if (added) {
      for (const r of repeats) {
        if (!r.numbers.includes(t.number) || (r.a.id !== added && r.b.id !== added)) continue;
        const other = r.a.id === added ? r.b : r.a;
        warnings.push(`Already with ${other.selection || 'a shot'} on ${r.numbers.filter((n) => n !== t.number).map((n) => `PP ${n}`).join(', ')}`);
      }
      const twins = tickets.filter((x) => x.id !== t.id && sameLegs(x.legIds, now.legIds));
      if (twins.length) warnings.push(`The same legs as ${twins.map((x) => `PP ${x.number}`).join(', ')}`);
      if (after.odds < min - 1e-9) warnings.push(`Under the batch's minimum odds (${min.toFixed(2)})`);
    }
    return {
      ticket: t,
      lock,
      choice: lock === 'dead' ? null : (plan.lines[t.id]?.choice ?? null),
      error: errors.get(t.id) ?? '',
      barred: barred.has(t.id),
      warnings,
      before,
      after,
      stake: ticketStake(now, batch),
      suggested: suggestions.get(t.id) ?? ticketStake(t, batch),
      cleared: added ? t.oddsOverride : null,
    };
  });
  return { legs, tickets, lines, orphan };
}

/** The pool legs that can take the old one's place: pending, and not known to have started (the old leg itself: at a new price). */
export const poolChoices = (batch: PPBatch, legId: string, nba: Nba, now = Date.now()) => batch.legs.filter((l) => l.id !== legId && l.result === 'pending' && legStart(l, batch.placedDate, nba, now).state !== 'started');

/** How many PPs a leg is on now, and after the plan with that leg as the main new one (PPs it cannot go on not counted). */
export function weight(batch: PPBatch, plan: Plan, id: string): { now: number; after: number } {
  const byId = new Map([...batch.legs, ...plan.typed].map((l) => [l.id, l]));
  const leg = byId.get(id);
  const now = batch.tickets.filter((t) => t.legIds.includes(id)).length;
  if (!leg) return { now, after: now };
  const swaps = batch.tickets.filter((t) => t.legIds.includes(plan.legId) && plan.lines[t.id]?.choice === 'swap' && !lockOf(t, batch.legs, plan.legId));
  if (id === plan.legId) return { now, after: now - swaps.filter((t) => (plan.lines[t.id]!.leg ?? id) !== id).length };
  const gains = swaps.filter((t) => (plan.lines[t.id]!.leg ?? id) === id && !t.legIds.some((x) => x === id || (x !== plan.legId && byId.has(x) && sameGame(byId.get(x)!, leg))));
  return { now, after: now + gains.length };
}

// ---- One undo for all of it

export interface ReplaceUndo {
  /** The PPs the save changed, as they were. */
  tickets: PPTicket[];
  /** Legs it added to the pool. */
  added: string[];
  /** The old leg, when it was removed, and its place. */
  removed: { leg: PPLeg; at: number } | null;
}

export function undoOf(batch: Pool, r: Pick<Replaced, 'legs' | 'tickets'>): ReplaceUndo {
  const now = new Map(r.tickets.map((t) => [t.id, t]));
  const at = batch.legs.findIndex((l) => !r.legs.some((x) => x.id === l.id));
  return {
    tickets: batch.tickets.filter((t) => now.get(t.id) !== t),
    added: r.legs.filter((l) => !batch.legs.some((x) => x.id === l.id)).map((l) => l.id),
    removed: at < 0 ? null : { leg: batch.legs[at]!, at },
  };
}

/** Puts back every PP, stake, price and leg of one replace; anything else changed since stays. */
export function undoReplace(batch: Pool, u: ReplaceUndo): Pool {
  const back = new Map(u.tickets.map((t) => [t.id, t]));
  const tickets = batch.tickets.map((t) => back.get(t.id) ?? t);
  const used = new Set(tickets.flatMap((t) => t.legIds));
  const legs = batch.legs.filter((l) => !u.added.includes(l.id) || used.has(l.id));
  if (u.removed && !legs.some((l) => l.id === u.removed!.leg.id)) legs.splice(u.removed.at, 0, u.removed.leg);
  return { legs, tickets };
}
