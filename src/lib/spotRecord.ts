// BT-334: his record by spot (src/lib/spot.ts), for Analytics' "Spots" tab. Pure; src/components/SpotsTab.tsx draws it.
//
// Counted per PICK, not per bet, since one leg is enough to lose a combination or a ladder: every leg with a spot is one pick, won or
// lost by its own result. The leg every split of a dutch has is one pick. Money is only of the bets the pick was the whole of.

import { isLost, knownLegResults, legKey } from './actuals';
import { NOT_SET } from './analytics';
import { addDays } from './dates';
import { rowsOf } from './marketRecord';
import { normalize } from './normalize';
import { inRange, type DateRange } from './period';
import { asRung, chainAsBet, chainLegs, chainsOf, isLadder } from './rollover';
import { spotKey } from './spot';
import { tidyText, type NameCasing } from './tidy';
import { betTone, type Tone } from './tone';
import type { Bet, Leg, Result } from './types';
import { figures, toLine, type Behind, type BehindLine } from './who';

/** How far back "the last 30 days" goes, today included, as the period switch's 30d. */
export const RECENT_DAYS = 30;

export interface SpotPick {
  id: string;
  spot: string;
  market: string;
  bet: Bet;
  leg: Leg;
  result: Result;
  date: string;
  /** Its row in the Bets table. */
  row: string;
  /** What it was one part of; '' when it was the whole bet. */
  partOf: '' | 'dutch' | 'combination' | 'rollover' | 'ladder';
  /** The ladder it ended. */
  killed: string | null;
}

const isWon = (r: Result) => r === 'won' || r === 'half-won';
const decided = (p: SpotPick) => isWon(p.result) || isLost(p.result);
const newestFirst = (a: SpotPick, b: SpotPick) => `${b.date}|${b.bet.createdAt}`.localeCompare(`${a.date}|${a.bet.createdAt}`);

/** Every pick with a spot, newest first. `raw`: whole dutches and chains. */
export function spotPicks(raw: Bet[]): SpotPick[] {
  if (!raw.some((b) => b.legs.some((l) => l.spot))) return [];
  const row = new Map(rowsOf(raw, raw).flatMap(([key, g]) => g.map((b) => [b.id, key] as const)));
  const dutches = new Map<string, Bet[]>();
  for (const b of raw) if (b.dutchId) dutches.set(b.dutchId, [...(dutches.get(b.dutchId) ?? []), b]);
  const ladders = new Set<string>();
  // the bets of the rung each dead ladder ended on: a dutch rung with one side in is not one
  const deadly = new Set<string>();
  for (const [id, chain] of chainsOf(raw)) {
    if (!isLadder(chain)) continue;
    ladders.add(id);
    for (const rung of chainLegs(chain)) if (asRung(rung).result === 'lost') for (const b of rung) deadly.add(b.id);
  }
  const seen = new Set<string>();
  return raw
    .flatMap((b) => {
      if (!b.legs.some((l) => l.spot)) return [];
      const known = b.type === 'solo' ? [b.result] : knownLegResults(b, b.dutchId ? dutches.get(b.dutchId) : []);
      const partOf: SpotPick['partOf'] = b.rolloverId ? (ladders.has(b.rolloverId) ? 'ladder' : 'rollover') : b.dutchId ? 'dutch' : b.type === 'combination' && b.legs.length > 1 ? 'combination' : '';
      return b.legs.flatMap((leg, i): SpotPick[] => {
        if (!leg.spot) return [];
        const same = `${b.dutchId}|${legKey(leg)}|${leg.part ?? 'full'}`;
        if (b.dutchId && b.type === 'combination') {
          if (seen.has(same)) return [];
          seen.add(same);
        }
        const result = known[i] ?? 'pending';
        return [{ id: `${b.id}|${i}`, spot: leg.spot, market: leg.market.trim(), bet: b, leg, result, date: b.gameDate || b.placedDate, row: row.get(b.id) ?? `bet:${b.id}`, partOf, killed: b.rolloverId && isLost(result) && deadly.has(b.id) ? b.rolloverId : null }];
      });
    })
    .sort(newestFirst);
}

export interface PickRecord {
  /** Won + lost: what the rate is of. */
  settled: number;
  won: number;
  lost: number;
  winRate: number | null;
  /** Of the won and lost picks that have odds. */
  odds: number | null;
  /** The win rate those average odds need to break even: 1 / odds. */
  needs: number | null;
}

export function pickRecord(picks: SpotPick[]): PickRecord {
  const on = picks.filter(decided);
  const won = on.filter((p) => isWon(p.result)).length;
  const priced = on.flatMap((p) => (p.leg.odds ? [p.leg.odds] : []));
  const odds = priced.length ? priced.reduce((s, o) => s + o, 0) / priced.length : null;
  return { settled: on.length, won, lost: on.length - won, winRate: on.length ? won / on.length : null, odds, needs: odds && 1 / odds };
}

export const recentRange = (today: string): DateRange => ({ from: addDays(today, 1 - RECENT_DAYS), to: today });

/** The settled picks of the last 30 days. */
export const recentPicks = (picks: SpotPick[], today: string) => picks.filter((p) => decided(p) && inRange(p.date, recentRange(today)));

export interface SpotRow {
  key: string;
  spot: string;
  /** Null: the spot's own line, its markets added up. */
  market: string | null;
  /** Of the page's period, the open ones too. */
  picks: SpotPick[];
  /** Of them, without a result. */
  pending: number;
  record: PickRecord;
  /** The last 30 days, whatever the period. */
  recent: SpotPick[];
  recentRecord: PickRecord;
  /** The settled bets a pick was the whole of. */
  wholes: Bet[];
  /** The ladders that ended on one of the picks. */
  ladders: string[];
}

/** "Moneyline · opponent missing key players", or the spot alone. */
export const rowName = (r: Pick<SpotRow, 'spot' | 'market'>) => [r.market, r.spot].filter(Boolean).join(' · ');

function toRow(key: string, spot: string, market: string | null, picks: SpotPick[], every: SpotPick[], today: string): SpotRow {
  const recent = recentPicks(every, today);
  return {
    key,
    spot,
    market,
    picks,
    pending: picks.filter((p) => p.result === 'pending').length,
    record: pickRecord(picks),
    recent,
    recentRecord: pickRecord(recent),
    wholes: picks.filter((p) => !p.partOf && p.bet.result !== 'pending').map((p) => p.bet),
    ladders: [...new Set(picks.flatMap((p) => p.killed ?? []))],
  };
}

export const marketKey = (market: string) => normalize(market);

const groupBy = (picks: SpotPick[], keyOf: (p: SpotPick) => string) => {
  const out = new Map<string, SpotPick[]>();
  for (const p of picks) out.set(keyOf(p), [...(out.get(keyOf(p)) ?? []), p]);
  return [...out].sort(([, a], [, b]) => b.length - a.length);
};

/** Each spot with a pick in the period, the most used first, and under it a line per market. `all`: the picks of every period. */
export function spotRows(all: SpotPick[], range: DateRange, today: string, names: NameCasing = new Map()): SpotRow[] {
  const every = new Map(groupBy(all, (p) => spotKey(p.spot)));
  return groupBy(all.filter((p) => inRange(p.date, range)), (p) => spotKey(p.spot)).flatMap(([key, picks]) => {
    const mine = every.get(key)!;
    const spot = picks[0]!.spot;
    const markets = groupBy(picks, (p) => marketKey(p.market)).map(([m, of]) => toRow(`${key}|${m}`, spot, of[0]!.market ? tidyText(of[0]!.market, names) : NOT_SET, of, mine.filter((p) => marketKey(p.market) === m), today));
    return [toRow(key, spot, null, picks, mine, today), ...markets];
  });
}

const TONE: Partial<Record<Result, Tone>> = { won: 'win', lost: 'loss', 'half-won': 'partial', 'half-lost': 'partial', pending: 'pending' };
export const pickTone = (p: SpotPick): Tone => (p.partOf ? (TONE[p.result] ?? 'neutral') : betTone(p.bet));
export const pickName = (p: SpotPick, names: NameCasing) => tidyText(p.leg.selection, names) || p.bet.betText || p.leg.game;

const PART_OF: Record<SpotPick['partOf'], string> = { '': '', dutch: 'in a dutch', combination: 'in a combination', rollover: 'in a rollover', ladder: 'in a ladder' };

/** Picks as the popup's lines: each its own result and odds, with money only where it was the whole bet. */
export function picksBehind(title: string, picks: SpotPick[], raw: Bet[], names: NameCasing): Behind {
  const lines = picks.map((p): BehindLine => {
    const whole = p.partOf ? null : toLine([p.row, [p.bet]], raw, names);
    return { key: p.row, id: p.id, tone: pickTone(p), name: pickName(p, names), odds: p.leg.odds ?? 0, date: p.date, game: '', net: whole?.net ?? [], stake: whole?.stake ?? [], ids: [p.bet.id], chains: [], leg: p.leg.id, note: p.killed ? 'the ladder died on it' : PART_OF[p.partOf], part: !!p.partOf };
  });
  const money = figures(picks.filter((p) => !p.partOf).map((p) => p.bet), raw);
  const r = pickRecord(picks);
  const pending = picks.filter((p) => p.result === 'pending').length;
  return {
    title,
    lines,
    all: { ...money, bets: picks.length, settled: picks.length - pending, pending, wins: r.won, losses: r.lost, winRate: r.winRate },
    stake: money.money.map((m) => ({ money: m.money, amount: m.wagered })),
    ...(r.odds != null ? { odds: r.odds } : {}),
  };
}

/** What a number of a row opens. The rate, the average odds and what they need are all of the won and lost picks. */
export type SpotFigure = 'picks' | 'won' | 'lost' | 'winRate' | 'odds' | 'needs' | 'recent' | 'net' | 'ladders';

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function spotBehind(row: SpotRow, figure: SpotFigure, raw: Bet[], names: NameCasing): Behind {
  const name = rowName(row);
  if (figure === 'ladders') {
    const chains = chainsOf(raw);
    const on = new Map<string, string[]>();
    for (const p of row.picks) if (p.killed) on.set(p.killed, [...(on.get(p.killed) ?? []), pickName(p, names)]);
    const bets = row.ladders.map((id) => chainAsBet(chains.get(id)!, raw));
    const all = figures(bets, raw);
    const lines = bets.map((b, i): BehindLine => ({ ...toLine([`rollover:${row.ladders[i]}`, [b]], raw, names), note: `died on ${[...new Set(on.get(row.ladders[i]!))].join(', ')}` }));
    return { title: `${name} · ${count(bets.length, 'ladder')} died on it`, lines, all, stake: all.money.map((m) => ({ money: m.money, amount: m.wagered })) };
  }
  const picks =
    figure === 'picks' ? row.picks
    : figure === 'recent' ? row.recent
    : figure === 'net' ? row.picks.filter((p) => !p.partOf && p.bet.result !== 'pending')
    : row.picks.filter((p) => (figure === 'won' ? isWon(p.result) : figure === 'lost' ? isLost(p.result) : decided(p)));
  const what = figure === 'won' ? 'won' : figure === 'lost' ? 'lost' : figure === 'recent' ? `last ${RECENT_DAYS} days` : figure === 'net' ? 'the whole bet' : '';
  return picksBehind([name, what, count(picks.length, 'pick')].filter(Boolean).join(' · '), picks, raw, names);
}
