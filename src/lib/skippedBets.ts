// BT-146: skipped bets: bets he did not place, and why. Kept in a table of their own (`skipped_bets`), never among the
// bets, so no total, count, bankroll figure, card or ladder amount can read them. `result` is what would have happened.

import { filterBets, type Filters } from './filters';
import { byMoney } from './scope';
import type { MoneyScope } from './money';
import { normalize } from './normalize';
import type { DayGroup } from './table';
import type { Bet, BetInput } from './types';
import { validateBet } from './validate';
import type { OpenSection, Tab } from './view';

export const SKIP_RESULTS = ['pending', 'won', 'lost', 'void'] as const;
export type SkipResult = (typeof SKIP_RESULTS)[number];

/** Offered as a why before he has typed any. */
export const SKIP_STARTERS = ['Odds melted', 'Ladder too big for this bet'];

export interface SkippedBet {
  id: string;
  why: string;
  /** What would have happened; pending = not known yet. */
  result: SkipResult;
  /** The ladder (its rollover id) it was skipped on, and the rung it would have come after; null = none. */
  ladder: string | null;
  after: string | null;
  /** The bet as it would have been placed, always pending; its odds and stake can be left out. */
  bet: Omit<BetInput, 'stake' | 'odds'> & { stake: number | null; odds: number | null };
  createdAt: string;
}

const ID = /^[A-Za-z0-9_-]{1,100}$/;
const idOf = (v: unknown) => (typeof v === 'string' && ID.test(v) ? v : null);
export const cleanSkipWhy = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 200) : '');

/** Checks one from the form, a client, a file or the database. */
export function checkSkipped(raw: unknown): { ok: true; value: SkippedBet } | { ok: false; error: string } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const id = idOf(r.id);
  if (!id) return { ok: false, error: 'A skipped bet needs an id' };
  const why = cleanSkipWhy(r.why);
  if (!why) return { ok: false, error: 'Say why you skipped it' };
  if (!r.bet || typeof r.bet !== 'object') return { ok: false, error: 'A skipped bet needs its bet' };
  const b = r.bet as Record<string, unknown>;
  // a bet's own checks, with a stand-in for what was left out; nothing that ties it to other bets or to money
  const v = validateBet({ ...b, stake: b.stake ?? 1, odds: b.odds ?? 2, result: 'pending', cashout: null, dutchId: null, rolloverId: null, banked: false, ladder: null, wouldHave: null, bankOnWin: false, source: null, angle: null, splitFrom: null, fullOdds: null, confidence: null });
  if (!v.ok) return v;
  const bet: SkippedBet['bet'] = { ...v.value, stake: b.stake == null ? null : v.value.stake, odds: b.odds == null ? null : v.value.odds };
  if (bet.odds == null && bet.type === 'solo') bet.legs = bet.legs.map((l) => ({ ...l, odds: null }));
  if (!bet.betText && !bet.legs.some((l) => l.selection || l.game)) return { ok: false, error: 'Say which bet you skipped' };
  const ladder = idOf(r.ladder);
  return {
    ok: true,
    value: {
      id,
      why,
      result: SKIP_RESULTS.includes(r.result as SkipResult) ? (r.result as SkipResult) : 'pending',
      ladder,
      after: ladder ? idOf(r.after) : null,
      bet,
      createdAt: typeof r.createdAt === 'string' && !Number.isNaN(Date.parse(r.createdAt)) ? r.createdAt : new Date().toISOString(),
    },
  };
}

export function readSkipped(raw: unknown): SkippedBet | null {
  const v = checkSkipped(raw);
  return v.ok ? v.value : null;
}

/** It in a bet's shape, to be drawn and searched like one. Never put among the bets. */
export const asBet = (s: SkippedBet): Bet => ({ ...s.bet, id: s.id, stake: s.bet.stake ?? 0, odds: s.bet.odds ?? 0, legs: s.bet.legs.map((l, i) => ({ ...l, id: `${s.id}-${i}` })), createdAt: s.createdAt, updatedAt: s.createdAt });

/** The whys to offer: the ones typed before, newest first, then the starters. */
export function skipReasons(all: SkippedBet[], query = ''): string[] {
  const out = new Map<string, string>();
  for (const why of [...[...all].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((s) => s.why), ...SKIP_STARTERS]) if (!out.has(normalize(why))) out.set(normalize(why), why);
  const q = normalize(query);
  return [...out].filter(([k]) => !q || (k.includes(q) && k !== q)).map(([, why]) => why).slice(0, 8);
}

/** W / L / V: what would have happened; the one already set clears it. */
export const nextSkipResult = (now: SkipResult, pressed: SkipResult): SkipResult => (now === pressed ? 'pending' : pressed);
export const SKIP_RESULT_LABEL: Record<SkipResult, string> = { pending: 'Skipped', won: 'Woulda won', lost: 'Woulda lost', void: 'Woulda been void' };

/** The ones the page's money, dates and filters show. The Result filters are about placed bets: with one on, none. */
export function skipsShown(all: SkippedBet[], scope: MoneyScope, f: Filters): SkippedBet[] {
  if (f.result || f.other) return [];
  const { text, ...rest } = f;
  const bets = all.map(asBet);
  const kept = new Set(filterBets(byMoney(bets, scope), { ...rest, text: '' }).map((b) => b.id));
  const said = new Set(filterBets(bets, { ...f, from: '', to: '', book: '', sport: '', type: '', situation: '', money: '' }).map((b) => b.id));
  const q = normalize(text);
  return all.filter((s) => kept.has(s.id) && (said.has(s.id) || normalize(s.why).includes(q)));
}

/** The skips of a ladder, by the bet they come after (index in `chain`, in ladder order; the last one when that rung is gone and none is older; a dutch rung's last split, BT-186). */
export function skipsByRung(all: SkippedBet[], ladder: string, chain: (Pick<Bet, 'id' | 'createdAt'> & Partial<Pick<Bet, 'dutchId'>>)[]): Map<number, SkippedBet[]> {
  const out = new Map<number, SkippedBet[]>();
  for (const s of all.filter((x) => x.ladder === ladder).sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    let i = chain.findIndex((b) => b.id === s.after);
    if (i < 0) i = Math.max(0, chain.filter((b) => b.createdAt <= s.createdAt).length - 1);
    while (chain[i]?.dutchId && chain[i + 1]?.dutchId === chain[i]!.dutchId) i++;
    out.set(i, [...(out.get(i) ?? []), s]);
  }
  return out;
}

/** The ones shown on their day: a ladder's are in the ladder, unless it is gone. */
export function looseSkips(all: SkippedBet[], bets: Pick<Bet, 'rolloverId'>[]): SkippedBet[] {
  const chains = new Set(bets.map((b) => b.rolloverId));
  return all.filter((s) => !s.ladder || !chains.has(s.ladder));
}

export type SkipDay = DayGroup & { skipped?: SkippedBet[] };

/**
 * The table's days with the skipped bets in them, each on its game day, after the day's bets; a day with none gets
 * its own place. The days' counts, nets and records stay the bets' own. Open: the ones with no result yet; Settled:
 * the others; Today: skipped or played today; Banked, Planned: none.
 */
export function withSkips(days: DayGroup[], skips: SkippedBet[], tab: Tab, today: string, isOn: (b: SkippedBet['bet']) => boolean = (b) => (b.gameDate || b.placedDate) === today): SkipDay[] {
  if (tab === 'banked' || tab === 'planned' || !skips.length) return days;
  const placeOf = (s: SkippedBet): { date: string; section?: OpenSection; flat?: boolean } | null => {
    const date = s.bet.gameDate || s.bet.placedDate;
    if (tab === 'open') return s.result === 'pending' ? { date, section: date <= today ? 'ready' : 'later' } : null;
    if (tab === 'settled') return s.result === 'pending' ? null : { date };
    if (tab === 'today') return !isOn(s.bet) ? null : { date: today, flat: true, ...(s.bet.placedDate === today ? {} : { section: 'finishing' as const }) };
    return { date };
  };
  const rank = (x: { section?: OpenSection }) => (x.section === 'later' || x.section === 'finishing' ? 1 : 0);
  const out: SkipDay[] = days.map((d) => ({ ...d }));
  for (const s of [...skips].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    const p = placeOf(s);
    if (!p) continue;
    const there = out.find((d) => d.date === p.date && d.section === p.section);
    if (there) {
      there.skipped = [...(there.skipped ?? []), s];
      continue;
    }
    const at = out.findIndex((d) => rank(d) > rank(p) || (rank(d) === rank(p) && (tab === 'open' ? d.date > p.date : d.date < p.date)));
    out.splice(at < 0 ? out.length : at, 0, { ...p, rows: [], count: 0, nets: [], record: { wins: 0, losses: 0, pending: 0 }, ends: [], skipped: [s] });
  }
  return out;
}

export interface SkipTally {
  count: number;
  won: number;
  lost: number;
}

/** Analytics' box: how many were skipped and would have won or lost, in all and by why (most skipped first). */
export function skipReport(all: SkippedBet[]): SkipTally & { reasons: (SkipTally & { why: string })[] } {
  const tally = (list: SkippedBet[]): SkipTally => ({ count: list.length, won: list.filter((s) => s.result === 'won').length, lost: list.filter((s) => s.result === 'lost').length });
  const by = new Map<string, SkippedBet[]>();
  for (const s of all) by.set(normalize(s.why), [...(by.get(normalize(s.why)) ?? []), s]);
  return { ...tally(all), reasons: [...by.values()].map((l) => ({ why: l[0]!.why, ...tally(l) })).sort((a, b) => b.count - a.count || a.why.localeCompare(b.why)) };
}
