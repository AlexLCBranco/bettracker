// BT-55: the Bets page's headline tiles. They count the chosen period and filters, never the tab, and never add real
// and hypothetical money together: scope "All" gives one group per money type, side by side.

import type { MoneyScope } from './money';
import { ladderEnds, type LadderEnd } from './ladderEnds';
import type { DateRange } from './period';
import { bankedMade } from './rollover';
import { cumulativeProfit, summarize, summarizeUnits, type Summary } from './stats';
import { asUnitBets, formatUnits } from './units';
import { formatMoney } from './money';
import type { Bet, Money } from './types';
import type { OtherCounts, OtherKind } from './dutch';

/** One figure of the Net header: `value` in units when they are shown, then `money` is the same in money (null in the money view). */
export interface NetFigure {
  value: number;
  money: number | null;
}

/** BT-193: the Net header's boxes that count bets (the money in ladders, under Open, is `inLadders`). */
export interface NetBoxes {
  /** The net: settled bets only. */
  settled: NetFigure;
  /** What the banked wins still waiting for their next bet have made, on their own (`bankedMade`); null with none waiting. */
  banked: (NetFigure & { count: number }) | null;
  /** The two added up: the net if those wins simply counted as won (BT-172). */
  asWins: NetFigure | null;
}

/** The boxes of one money type's bets; `units` only when every one of them has a unit size (`asUnitBets`). */
export function netBoxes(bets: Bet[], units: boolean): NetBoxes {
  const inMoney = { net: summarize(bets).netProfit, ...bankedMade(bets) };
  const shown = units ? { net: summarizeUnits(bets)?.netProfit ?? 0, ...bankedMade(bets, true) } : inMoney;
  const figure = (of: (x: typeof inMoney) => number): NetFigure => ({ value: of(shown), money: units ? of(inMoney) : null });
  return {
    settled: figure((x) => x.net),
    banked: shown.count ? { ...figure((x) => x.made), count: shown.count } : null,
    asWins: shown.count ? figure((x) => x.net + x.made) : null,
  };
}

/** BT-240: what the fourth box says: the money in ladders now (`inLadders`), one figure per kind of money, never added up. */
export interface LadderBox {
  label: 'Ladder alive' | 'No ladder alive';
  /** `inMoney`: the same in money, when `text` is in units; '' when it is money already. */
  figures: { money: Money; text: string; inMoney: string }[];
  /** "2 ladders"; '' with one or none. */
  count: string;
}

/** `unitOf`: the app's unit size for a kind of money; null = shown in money. */
export function ladderBox({ ladders, amounts }: { ladders: number; amounts: { money: Money; amount: number }[] }, unitOf: (m: Money) => number | null | undefined): LadderBox {
  if (!ladders) return { label: 'No ladder alive', figures: [], count: '' };
  const figures = amounts.map(({ money, amount }) => {
    const unit = unitOf(money);
    const said = formatMoney(amount, money);
    return { money, text: unit ? formatUnits(amount / unit) : said, inMoney: unit ? said : '' };
  });
  return { label: 'Ladder alive', figures, count: ladders > 1 ? `${ladders} ladders` : '' };
}

export interface HeadlineGroup {
  /** The money its figures are in: "real" (real + bonus bets, as the Real scope counts), "bonus" or "hypothetical". */
  money: Exclude<MoneyScope, 'both'>;
  summary: Summary;
  /** BT-251: how its ladders ended, in no win or loss of `summary`. */
  ends: LadderEnd[];
  /** Cumulative profit by game date, for the sparkline. */
  curve: number[];
  /** True when the figures are units (BT-38): every bet has a unit size and one money type. */
  units: boolean;
  /** 2026-11-28: hypothetical money counted in units also keeps its money figures, shown beside the units. */
  moneySummary?: Summary | null;
  boxes: NetBoxes;
}

/** The bets of a scope split by money type: one group, or real and hypothetical side by side for "All". */
export function moneyGroups(bets: Bet[], scope: MoneyScope): { money: HeadlineGroup['money']; bets: Bet[] }[] {
  if (scope !== 'both') return [{ money: scope, bets }];
  const hypo = bets.filter((b) => b.money === 'hypothetical');
  const real = bets.filter((b) => b.money !== 'hypothetical');
  return [{ money: 'real' as const, bets: real }, ...(hypo.length ? [{ money: 'hypothetical' as const, bets: hypo }] : [])];
}

/** `range`: the dates the bets were picked by. The tiles' figures per money group; in the units view a group falls back to money when it cannot be counted in units. */
export function headline(bets: Bet[], scope: MoneyScope, unitsView: boolean, range?: DateRange): HeadlineGroup[] {
  return moneyGroups(bets, scope).map(({ money, bets: g }) => {
    // 2026-11-28: hypothetical money is always counted in units (when every bet has a unit size), money beside it
    const hypo = money === 'hypothetical';
    const u = unitsView || hypo ? asUnitBets(g) : null;
    const summary = (u && summarizeUnits(g, range)) ?? summarize(g, range);
    const moneySummary = hypo && u ? summarize(g) : null;
    return { money, summary, ends: ladderEnds(g, range), curve: cumulativeProfit(u?.bets ?? g).map((p) => p.cumulative), units: !!u, moneySummary, boxes: netBoxes(g, !!u) };
  });
}

const OTHER_ORDER = ['void', 'cash-out', 'half-won', 'half-lost', 'even'] as const;

/** The bets that are neither a win, a loss nor pending, by name ("2 void", "1 cash-out"), in a fixed order. */
export function otherParts(other: OtherCounts): { key: OtherKind; text: string }[] {
  return OTHER_ORDER.filter((k) => other[k]).map((k) => ({ key: k, text: `${other[k]} ${k === 'even' ? 'break-even' : k}` }));
}

/** The same as one text: "2 void · 1 cash-out"; "" with none. */
export const otherText = (other: OtherCounts): string =>
  otherParts(other)
    .map((p) => p.text)
    .join(' · ');

/** An SVG path for a sparkline of `values` in a w × h box (a flat line for one point); "" with none. */
export function sparkPath(values: number[], w: number, h: number): string {
  if (!values.length) return '';
  const pts = values.length === 1 ? [0, values[0]!] : [0, ...values];
  const min = Math.min(0, ...pts);
  const max = Math.max(0, ...pts);
  const span = max - min || 1;
  const x = (i: number) => (i / (pts.length - 1)) * w;
  const y = (v: number) => h - ((v - min) / span) * h;
  return pts.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
}

/**
 * BT-63: a headline figure against the previous period: "▲ +R$ 20,00 vs previous" (percentages in points). Null when
 * there is no previous figure to compare with.
 */
export function vsText(
  g: { money: HeadlineGroup['money']; units: boolean; summary: Summary; previous?: Summary | null },
  k: 'net' | 'roi' | 'winRate' | 'bets',
): { text: string; title: string; tone: string } | null {
  const p = g.previous;
  if (!p) return null;
  const pick = (s: Summary) => (k === 'net' ? s.netProfit : k === 'roi' ? s.roi : k === 'winRate' ? s.winRate : s.betCount);
  const now = pick(g.summary);
  const before = pick(p);
  if (now == null || before == null) return null;
  const d = now - before;
  const money = (n: number, signed = false) => (g.units ? formatUnits(n, signed) : formatMoney(n, g.money, signed));
  const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
  const delta = k === 'net' ? money(d, true) : k === 'bets' ? `${d > 0 ? '+' : ''}${d}` : `${d > 0 ? '+' : ''}${(d * 100).toFixed(1)} pp`;
  const was = k === 'net' ? money(before) : k === 'bets' ? String(before) : pct(before);
  const arrow = Math.abs(d) < 1e-9 ? '=' : d > 0 ? '▲' : '▼';
  const tone = k === 'bets' || Math.abs(d) < 1e-9 ? 'text-zinc-500' : d > 0 ? 'text-emerald-400/80' : 'text-red-400/80';
  return { text: `${arrow} ${delta} vs previous`, title: `Previous period: ${was}`, tone };
}
