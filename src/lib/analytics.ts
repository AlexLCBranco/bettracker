// Analytics page: performance broken down by one dimension at a time, and how combinations lose.
// Pending bets count towards "bets" and "wagered"; profit, ROI and win rate use settled bets only (as on the Dashboard).
// Money is bet by bet; counts (bets, pending, wins, losses) take a dutch as one bet (src/lib/dutch.ts).
import type { DutchNotes } from './dutchNotes';
import { angleSide } from './angle';
import { normalize } from './autocomplete';
import { betLabel, countBets, countRows, wonRungs } from './dutch';
import { ladderEnds, type LadderEnd } from './ladderEnds';
import type { DateRange } from './period';
import { profit, realStake } from './money';
import { isNba } from './nbaBets';
import { groupNoBrainer } from './noBrainer';
import { groupTags, SPECIAL_LABEL, TV_LABEL } from './occasion';
import { situationOf } from './situation';
import { asRung, chainOrder, collapseRollovers, TIERS, tierOf } from './rollover';
import { dutchPart, ownText, singlesOf } from './rungParts';
import { CHOICES, type Bet, type BetAngle, type Leg, type Result } from './types';
import { WATCH_LABEL, WATCH_STATES, watchState, type Watched, type WatchState } from './watched';
import { closeness, CLOSENESS, CLOSENESS_LABEL } from './margin';
import { isMoneyline } from './labelStarters';
import { partOfLegs, PART_LABEL, PARTS, readPart, type GamePart } from './part';

export const DIMENSIONS = ['sport', 'book', 'market', 'odds', 'type', 'situation', 'part', 'watched', 'tv', 'b2b', 'special', 'noBrainer', 'label'] as const;
export type Dimension = (typeof DIMENSIONS)[number];

export const DIMENSION_LABEL: Record<Dimension, string> = {
  sport: 'Sport',
  book: 'Book',
  market: 'Market',
  odds: 'Odds',
  type: 'Type',
  situation: 'Situation',
  part: 'Part of game',
  watched: 'Watched',
  tv: TV_LABEL,
  b2b: 'Back-to-back',
  special: SPECIAL_LABEL,
  noBrainer: 'No brainer',
  label: 'Label',
};

/** BT-329: breakdowns of NBA bets only: any other bet is in none of their rows. */
export const NBA_ONLY: ReadonlySet<Dimension> = new Set<Dimension>(['tv', 'b2b']);
/** A breakdown's title over its table. */
export const dimensionTitle = (d: Dimension) => `${DIMENSION_LABEL[d]}${NBA_ONLY.has(d) ? ' (NBA only)' : ''}`;

export const NOT_SET = 'Not set';
export const MIXED = 'Mixed';
export const NO_LABEL = 'No label';
const NOT_SPECIAL = { key: '\u0000not-special', label: 'Not special' };

/**
 * Total-odds buckets, lowest first. `max` is exclusive. BT-61: the main breakdown uses the shot bands below instead;
 * these stay for the dutch "By combined odds" table (BT-41).
 */
export const ODDS_RANGES = [
  { label: '1.01–1.49', max: 1.5 },
  { label: '1.50–1.99', max: 2 },
  { label: '2.00–2.99', max: 3 },
  { label: '3.00–4.99', max: 5 },
  { label: '5.00+', max: Infinity },
] as const;

export function oddsRange(odds: number): string {
  return ODDS_RANGES.find((r) => odds < r.max)!.label;
}

// BT-61: the Odds breakdown by the owner's bands (mini, semi, Pepsi, shot), taken from the rollover tiers (one source:
// a rename or a new minimum there shows here), plus "Below mini". Shot is split into finer sub-rows.
const odds2 = (n: number) => n.toFixed(2);
const BELOW = 'Below mini';

/** The bands lowest first, each with its label ("Semi 1.33–1.50"). */
export const ODDS_BANDS: { key: string; label: string }[] = [
  { key: BELOW, label: `${BELOW} under ${odds2(TIERS[0].min)}` },
  ...TIERS.map((t, i) => {
    const next = TIERS[i + 1];
    return { key: t.name as string, label: `${t.name} ${odds2(t.min)}${next ? `–${odds2(next.min - 0.01)}` : '+'}` };
  }),
];

/** The band odds fall in (judged at 2 decimals, as the tiers are). */
export function oddsBand(odds: number): { key: string; label: string } {
  const t = tierOf(odds) ?? BELOW;
  return ODDS_BANDS.find((b) => b.key === t)!;
}

const TOP = TIERS[TIERS.length - 1]!;
/** The top band (Shot) split finer, so a 1.85 and a 6.0 are not read as the same thing. */
export const SHOT_SUBS = [TOP.min, 2, 3, 5].map((min, i, all) => {
  const next = all[i + 1];
  return { min, label: next ? `${odds2(min)}–${odds2(next - 0.01)}` : `${odds2(min)}+` };
});

export function shotSub(odds: number): { key: string; label: string } {
  const o = Math.round(odds * 100) / 100;
  let sub = SHOT_SUBS[0]!;
  for (const x of SHOT_SUBS) if (o >= x.min) sub = x;
  return { key: `${TOP.name}:${sub.label}`, label: sub.label };
}

export interface Row {
  /** Grouping key (case- and accent-insensitive for text dimensions). */
  key: string;
  label: string;
  bets: number;
  pending: number;
  wagered: number;
  settledStake: number;
  profit: number;
  /** profit / settled stake; null with no settled stake. */
  roi: number | null;
  wins: number;
  losses: number;
  /** wins / (wins + losses); null when there are none. */
  winRate: number | null;
  /**
   * BT-71: the win rate needed to break even: the average of 1 / odds over the bets the win rate counts (won + lost; a
   * dutch once at its combined odds, a shot at its total odds); null when there are none.
   */
  needs: number | null;
  /** BT-61: a sub-row (Shot's finer ranges): its parent row's key. Sub-rows sort with their parent. */
  parent?: string;
  /** BT-251: how the ladders in it ended: their money is in the row, they are in none of its counts. */
  ends?: LadderEnd[];
  /** BT-251: the Type breakdown's Ladder row: its counts are the ladders' own record. */
  own?: true;
}

/** BT-251: what a row's counts need besides its bets: the won bets that became a ladder's first rung, and how the ladders ended. */
interface Beside {
  won: Bet[];
  ends: LadderEnd[];
}
const besideOf = (bets: Bet[], range?: DateRange): Beside => ({ won: wonRungs(bets, range), ends: ladderEnds(bets, range) });

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * BT-65: a row with fewer settled bets than this (won + lost, a dutch once) is a small sample: shown faded, never
 * Best / Worst (BT-62). Proposed by Claude, confirmed by the owner (2026-11-26); one constant, easy to change.
 */
export const SMALL_SAMPLE = 10;
export const isSmallSample = (r: Pick<Row, 'wins' | 'losses'>) => r.wins + r.losses < SMALL_SAMPLE;

/** A bet's sport or market: its legs' single value, "Mixed" when they differ, "Not set" when none is entered. */
export function legValue(b: Bet, k: 'sport' | 'market'): { key: string; label: string } {
  const seen = new Map<string, string>();
  for (const l of b.legs) {
    const v = l[k].trim();
    if (v && !seen.has(normalize(v))) seen.set(normalize(v), v);
  }
  if (seen.size === 0) return { key: '\u0000not-set', label: NOT_SET };
  if (seen.size > 1) return { key: '\u0000mixed', label: MIXED };
  const [[key, label]] = [...seen];
  return { key, label };
}

/** BT-64: the dutches and rollover chains of the bets, so a dutch or a chain is judged as a whole. */
interface Groups {
  dutch: Map<string, Bet[]>;
  chain: Map<string, Bet[]>;
  /** BT-204: pregame or live, a dutch or chain as a whole. */
  situation: ReturnType<typeof situationOf>;
}
function groupsOf(bets: Bet[]): Groups {
  const g: Groups = { dutch: new Map(), chain: new Map(), situation: situationOf(bets) };
  for (const b of bets) {
    if (b.dutchId) g.dutch.set(b.dutchId, [...(g.dutch.get(b.dutchId) ?? []), b]);
    if (b.rolloverId) g.chain.set(b.rolloverId, [...(g.chain.get(b.rolloverId) ?? []), b]);
  }
  return g;
}
/** The bets a (collapsed) bet stands for: its rollover chain, its dutch, or itself. */
const membersOf = (b: Bet, g: Groups) => (b.rolloverId ? g.chain.get(b.rolloverId) : undefined) ?? (b.dutchId ? g.dutch.get(b.dutchId) : undefined) ?? [b];

/**
 * A row's one label: the one typed on the rollover as a whole, else on the dutch as a whole, else its bets' (Mixed
 * when they differ). A row is in exactly one label's line, so nothing is counted twice.
 */
function labelOf(b: Bet, g: Groups, notes: DutchNotes): { key: string; label: string } {
  const own = (b.rolloverId && notes[b.rolloverId]?.label?.trim()) || (b.dutchId && notes[b.dutchId]?.label?.trim()) || '';
  if (own) return { key: normalize(own), label: own.toUpperCase() };
  const labels = new Map<string, string>();
  for (const m of membersOf(b, g)) if (!labels.has(normalize(m.label.trim()))) labels.set(normalize(m.label.trim()), m.label.trim());
  if (labels.size > 1) return { key: '\u0000mixed', label: MIXED };
  const [[key, label]] = [...labels];
  return key ? { key, label: label.toUpperCase() } : { key: '\u0000no-label', label: NO_LABEL };
}

/** BT-233: the "Special game" occasions of a bet, a dutch or a chain as a whole: more than one is allowed. */
function occasionsOf(b: Bet, g: Groups): { key: string; label: string }[] {
  const tags = groupTags(membersOf(b, g).map((m) => ({ special: m.special })));
  return tags.length ? tags.map((label) => ({ key: normalize(label), label })) : [NOT_SPECIAL];
}

const LADDER = { key: 'ladder', label: 'Ladder' };
/** BT-331: the rows of "Back-to-back", in order; which one a pick is in is src/lib/backToBack.ts. */
const B2B_ROWS = { own: 'His side on its 2nd night', against: 'Against a side on its 2nd night', both: 'Both sides on their 2nd night', neither: 'Neither', none: 'No side', unknown: 'Not known' };
export type B2bRow = keyof typeof B2B_ROWS;
/** The row of a bet's leg, by its place in the bet as saved. */
export type NightOf = (b: Bet, i: number) => B2bRow;
const NO_NIGHTS: NightOf = () => 'unknown';
const TV_ROWS = { tv: 'TV game', not: 'Not a TV game', mixed: MIXED };
/** The group of a bet no row of the breakdown has. */
const NOWHERE = { key: '', label: '' };

function groupOf(b: Bet, d: Dimension, g: Groups, notes: DutchNotes, watched: Watched, nightOf: NightOf): { key: string; label: string } {
  if (NBA_ONLY.has(d) && !isNba(membersOf(b, g))) return NOWHERE;
  switch (d) {
    // BT-64: a dutch or chain by its own mark (X marks the whole dutch; a chain is one when all its bets are)
    case 'noBrainer':
      return groupNoBrainer(membersOf(b, g), !!b.rolloverId) ? { key: 'nb', label: 'No brainer' } : { key: 'other', label: 'Other' };
    case 'label':
      return labelOf(b, g, notes);
    case 'sport':
    case 'market':
      return legValue(b, d);
    case 'book': {
      const v = b.book.trim();
      return v ? { key: normalize(v), label: v } : { key: '\u0000not-set', label: NOT_SET };
    }
    case 'odds':
      return oddsBand(b.odds);
    case 'type':
      if (b.dutchId) return { key: 'dutch', label: 'Dutch' };
      // BT-35: a ladder next to the rollover shots
      if (b.ladder) return LADDER;
      if (b.rolloverId) return { key: 'rollover', label: 'Rollover' };
      return { key: b.type, label: b.type === 'solo' ? 'Solo' : 'Combination' };
    case 'situation': {
      const s = g.situation(b);
      return { key: s, label: s === 'pregame' ? 'Pregame' : 'Live' };
    }
    // BT-223: a dutch or a chain by all of its games
    case 'watched': {
      const w = watchState(membersOf(b, g), watched);
      return { key: w, label: WATCH_LABEL[w] };
    }
    // BT-329: a dutch or a chain by all of its bets
    case 'tv': {
      const on = membersOf(b, g).filter((m) => m.tvGame).length;
      const key = !on ? 'not' : on === membersOf(b, g).length ? 'tv' : 'mixed';
      return { key, label: TV_ROWS[key] };
    }
    // BT-331: one row when all of its picks are in it
    case 'b2b': {
      const rows = new Set(membersOf(b, g).flatMap((m) => m.legs.map((_, i) => nightOf(m, i))));
      const [key] = rows;
      return rows.size === 1 && key ? { key, label: B2B_ROWS[key] } : { key: 'mixed', label: MIXED };
    }
    // a row per occasion: `breakdown` and `inGroup` take them one by one
    case 'special': {
      const all = occasionsOf(b, g);
      return { key: all.map((o) => o.key).join('\n'), label: all.map((o) => o.label).join('\n') };
    }
    // BT-94: no value is Full game; More is one row, whatever time was left. BT-267: a mixed bet is in each of its legs' rows
    case 'part': {
      if (onMixedParts(b)) {
        const on = PARTS.filter((p) => b.legs.some((l) => readPart(l.part) === p));
        return { key: on.join('\n'), label: on.map((p) => PART_LABEL[p]).join('\n') };
      }
      const p = readPart(b.part);
      return { key: p, label: PART_LABEL[p] };
    }
  }
}

/** BT-267: a bet of its own (no dutch, rollover or ladder) whose legs are on different parts of the game. */
export const onMixedParts = (b: Bet) => b.type === 'combination' && !b.dutchId && !b.rolloverId && !!partOfLegs(b.legs).mixed;

/**
 * BT-267: for "Part of game", such a bet is its legs: each counts under its own part by how it went, and the bet's money
 * is in no row. A leg of a settled bet that was never marked won with it, else counts as neither.
 */
const byLegs = (b: Bet): Bet[] =>
  !onMixedParts(b)
    ? [b]
    : b.legs.map((l) => ({
        ...b,
        id: `${b.id}#${l.id}`,
        type: 'solo',
        legs: [l],
        part: readPart(l.part),
        stake: 0,
        cashout: null,
        toLadder: undefined,
        fromWin: undefined,
        covered: undefined,
        gave: undefined,
        // no price of its own: an even share of the bet's
        odds: l.odds ?? b.odds ** (1 / b.legs.length),
        result: l.result !== 'pending' || b.result === 'pending' ? l.result : b.result === 'won' ? 'won' : 'void',
      }));

/** One row per group of (already collapsed) bets. A row's counts are the normal record's (BT-251), its money all its bets'. */
function aggregate(collapsed: Bet[], keyOf: (b: Bet) => { key: string; label: string }, { won, ends }: Beside): Row[] {
  const rows = new Map<string, Row>();
  const members = new Map<string, Bet[]>();
  for (const b of [...collapsed, ...won]) {
    const g = keyOf(b);
    let r = rows.get(g.key);
    if (!r) {
      r = { key: g.key, label: g.label, bets: 0, pending: 0, wagered: 0, settledStake: 0, profit: 0, roi: null, wins: 0, losses: 0, winRate: null, needs: null };
      rows.set(g.key, r);
      members.set(g.key, []);
    }
    members.get(g.key)!.push(b);
    if (b.rungOf) continue;
    r.wagered += realStake(b);
    if (b.result === 'pending') continue;
    r.settledStake += realStake(b);
    r.profit += profit(b);
  }
  // counts: a dutch is one bet within each row it has bets in (judged by those bets)
  return [...rows.values()].map((r) => {
    const mine = members.get(r.key)!;
    const own = mine.every((b) => b.ladder) && r.key === LADDER.key;
    const c = own ? countRows(mine) : countBets(mine);
    const over = own ? [] : ends.filter((e) => mine.some((b) => b.ladder && b.rolloverId === e.id));
    return {
      ...r,
      ...(own ? { own: true as const } : {}),
      ...(over.length ? { ends: over } : {}),
      bets: c.count,
      pending: c.pending,
      wins: c.wins,
      losses: c.losses,
      wagered: round2(r.wagered),
      settledStake: round2(r.settledStake),
      profit: round2(r.profit),
      roi: r.settledStake > 0 ? r.profit / r.settledStake : null,
      winRate: c.wins + c.losses > 0 ? c.wins / (c.wins + c.losses) : null,
      needs: c.wins + c.losses > 0 ? c.implied / (c.wins + c.losses) : null,
    };
  });
}

/**
 * One row per group. Bets are expected newest first (as the app holds them), so a group's label is its
 * most recent spelling. Rows are sorted by number of bets, then label; odds bands keep their natural order, with
 * Shot's sub-rows right after it. `range`: the dates the bets were picked by (see `recordBets`, src/lib/dutch.ts).
 */
export function breakdown(bets: Bet[], d: Dimension, notes: DutchNotes = {}, watched: Watched = {}, range?: DateRange, nightOf?: NightOf): Row[] {
  return rowsBy(bets, d, notes, watched, besideOf(bets, range), nightOf);
}

function rowsBy(bets: Bet[], d: Dimension, notes: DutchNotes, watched: Watched, beside: Beside, nightOf: NightOf = NO_NIGHTS): Row[] {
  const wonOf = (keep: (b: Bet) => boolean): Beside => ({ ...beside, won: beside.won.filter(keep) });
  // BT-29: a rollover shot is one bet, grouped by its first bet (book, situation) and its legs, at its total odds
  const collapsed = collapseRollovers(bets);
  if (d === 'odds') {
    const order = ODDS_BANDS.map((x) => x.key);
    const subOrder = SHOT_SUBS.map((x) => `${TOP.name}:${x.label}`);
    const out: Row[] = [];
    for (const row of aggregate(collapsed, (b) => oddsBand(b.odds), beside).sort((x, y) => order.indexOf(x.key) - order.indexOf(y.key))) {
      out.push(row);
      if (row.key !== TOP.name) continue;
      const subs = aggregate(
        collapsed.filter((b) => oddsBand(b.odds).key === TOP.name),
        (b) => shotSub(b.odds),
        wonOf((b) => oddsBand(b.odds).key === TOP.name),
      ).sort((x, y) => subOrder.indexOf(x.key) - subOrder.indexOf(y.key));
      out.push(...subs.map((x) => ({ ...x, parent: row.key })));
    }
    return out;
  }
  const g = groupsOf(bets);
  if (NBA_ONLY.has(d)) {
    const all = new Map([...collapsed, ...beside.won].map((b) => [b, groupOf(b, d, g, notes, watched, nightOf)]));
    const here = (b: Bet) => all.get(b) !== NOWHERE;
    const order = [...Object.keys(TV_ROWS), ...Object.keys(B2B_ROWS)].filter((k) => k !== 'mixed').concat('mixed');
    return aggregate(collapsed.filter(here), (b) => all.get(b)!, wonOf(here)).sort((x, y) => order.indexOf(x.key) - order.indexOf(y.key));
  }
  if (d === 'special') {
    // a bet on two occasions is in both rows
    const on = [...collapsed, ...beside.won].map((b) => ({ b, all: occasionsOf(b, g) }));
    const kinds = new Map(on.flatMap(({ all }) => all.map((o) => [o.key, o] as const)).reverse());
    const last = (r: Row) => (r.key === NOT_SPECIAL.key ? 1 : 0);
    return [...kinds.values()]
      .flatMap((k) => {
        const mine = on.filter(({ all }) => all.some((o) => o.key === k.key)).map(({ b }) => b);
        return aggregate(mine.filter((b) => !b.rungOf), () => k, { ...beside, won: mine.filter((b) => b.rungOf) });
      })
      .sort((x, y) => last(x) - last(y) || y.bets - x.bets || x.label.localeCompare(y.label));
  }
  const rows = d === 'part' ? aggregate(collapsed.flatMap(byLegs), (b) => groupOf(b, d, g, notes, watched, nightOf), { ...beside, won: beside.won.flatMap(byLegs) }) : aggregate(collapsed, (b) => groupOf(b, d, g, notes, watched, nightOf), beside);
  if (d === 'market') return rows.sort((x, y) => y.bets - x.bets || x.label.localeCompare(y.label)).flatMap((r) => [r, ...closeRows(collapsed, r, beside)]);
  if (d === 'watched') return rows.sort((x, y) => WATCH_STATES.indexOf(x.key as WatchState) - WATCH_STATES.indexOf(y.key as WatchState));
  if (d === 'part') return rows.sort((x, y) => PARTS.indexOf(x.key as GamePart) - PARTS.indexOf(y.key as GamePart));
  if (d === 'noBrainer') return rows.sort((x, y) => (x.key === 'nb' ? -1 : 1) - (y.key === 'nb' ? -1 : 1));
  // "No label" last
  const last = (x: Row) => (d === 'label' && x.label === NO_LABEL ? 1 : 0);
  return rows.sort((x, y) => last(x) - last(y) || y.bets - x.bets || x.label.localeCompare(y.label));
}

/** BT-246: under a moneyline market, its bets by how close the game was; nothing while no bet in it has a score. */
function closeRows(collapsed: Bet[], market: Row, beside: Beside): Row[] {
  if (!isMoneyline(market.label)) return [];
  const here = (b: Bet) => legValue(b, 'market').key === market.key;
  const mine = collapsed.filter(here);
  if (!mine.some((b) => closeness(b) !== 'none')) return [];
  return CLOSENESS.flatMap((c) => aggregate(mine.filter((b) => closeness(b) === c), () => ({ key: `${market.key}:${c}`, label: CLOSENESS_LABEL[c] }), { ...beside, won: beside.won.filter((b) => here(b) && closeness(b) === c) })).map((r) => ({ ...r, parent: market.key }));
}

/** The market and how close, of a key such a sub-row has; null for a market's own. */
export function closeKey(key: string): { market: string; close: (typeof CLOSENESS)[number] } | null {
  const at = key.lastIndexOf(':');
  const close = CLOSENESS.find((c) => c === key.slice(at + 1));
  return at > 0 && close && isMoneyline(key.slice(0, at)) ? { market: key.slice(0, at), close } : null;
}

/** BT-140: one sport of the "Part of game" breakdown: its parts in chip order, and the sport as a whole. */
export interface SportBlock {
  /** The sport's own row of the Sport breakdown ("Mixed" and "Not set" included). */
  total: Row;
  rows: Row[];
}

/**
 * BT-140: "Part of game" split by sport, so an NBA 2H is never added to a football 2H. Most bets first. The total is
 * counted from the bets, not from its rows: a dutch with splits on two parts is in both rows and once in the total.
 */
export function partBySport(bets: Bet[], range?: DateRange): SportBlock[] {
  const collapsed = collapseRollovers(bets);
  const beside = besideOf(bets, range);
  return rowsBy(bets, 'sport', {}, {}, beside).map((total) => {
    const here = (b: Bet) => legValue(b, 'sport').key === total.key;
    return { total, rows: rowsBy(collapsed.filter(here), 'part', {}, {}, { ...beside, won: beside.won.filter(here) }) };
  });
}

/** BT-185: a line of the "Angle bets" section; `depth` is how far in it is drawn. */
export interface AngleRow extends Row {
  depth: 0 | 1 | 2;
}

export interface AngleBlock {
  /** The sport, as in the Sport breakdown ("Mixed" and "Not set" included). */
  key: string;
  label: string;
  rows: AngleRow[];
}

const HELD = [
  { key: 'yes', label: 'Reason held', is: true },
  { key: 'no', label: "Reason didn't hold", is: false },
  { key: 'none', label: 'Not answered', is: undefined },
];

/**
 * BT-185: the bets placed from an Angle card, per sport: a line per choice, under it one per answer to "Did the reason
 * hold?". The two bets of a "Both" are two bets with a line each; the line above them has the pair's net. Counted as
 * everywhere here: a dutch once, a rollover or ladder once, by how it ended, with the first angle in it. Lines with no
 * bet are left out.
 */
export function angleBlocks(bets: Bet[], range?: DateRange): AngleBlock[] {
  const idOf = (b: Bet) => (b.rolloverId ? `rollover:${b.rolloverId}` : b.id);
  const angles = new Map<string, { angle: BetAngle; side: 'ML' | 'Edge' }>();
  for (const b of chainOrder(bets)) if (b.angle && !angles.has(idOf(b))) angles.set(idOf(b), { angle: b.angle, side: angleSide(b, b.angle) });
  if (!angles.size) return [];
  const beside = besideOf(bets, range);
  // a won bet that became a rung is counted by its own angle, not its ladder's
  for (const b of beside.won) if (b.angle) angles.set(b.id, { angle: b.angle, side: angleSide(b, b.angle) });
  const of = (b: Bet) => angles.get(idOf(b));
  const on = [...collapseRollovers(bets), ...beside.won].filter(of);
  const lines = (part: Bet[], key: string, label: string, depth: AngleRow['depth'], pair: boolean): AngleRow[] => {
    if (!part.length) return [];
    const one = (list: Bet[], k: string, l: string, d: AngleRow['depth']): AngleRow[] => aggregate(list.filter((b) => !b.rungOf), () => ({ key: k, label: l }), { ...beside, won: list.filter((b) => b.rungOf) }).map((r) => ({ ...r, depth: d }));
    const sides = pair ? (['ML', 'Edge'] as const).flatMap((s) => one(part.filter((b) => of(b)!.side === s), `${key}:${s}`, `${s} bet`, (depth + 1) as AngleRow['depth'])) : [];
    return [...one(part, key, label, depth), ...sides];
  };
  return breakdown(on, 'sport').map(({ key, label }) => {
    const here = on.filter((b) => legValue(b, 'sport').key === key);
    const rows = [...CHOICES, undefined].flatMap((choice) => {
      const part = here.filter((b) => of(b)!.angle.choice === choice);
      const pair = choice === 'Both';
      const name = choice ?? NOT_SET;
      return [...lines(part, name, name, 0, pair), ...HELD.flatMap((h) => lines(part.filter((b) => of(b)!.angle.held === h.is), `${name}:${h.key}`, h.label, 1, pair))];
    });
    return { key, label, rows };
  });
}

/**
 * BT-66: the grouping function a breakdown uses, for the Bets page to select exactly a row's bets (one function for
 * both pages). The function takes collapsed bets (see collapseRollovers); `bets` are the raw bets, for dutch and
 * chain lookups.
 */
export function groupKeyFn(bets: Bet[], d: Dimension, notes: DutchNotes = {}, watched: Watched = {}, nightOf: NightOf = NO_NIGHTS): (b: Bet) => { key: string; label: string } {
  if (d === 'odds') return (b) => (oddsBand(b.odds).key === TOP.name ? { key: shotSub(b.odds).key, label: shotSub(b.odds).label } : oddsBand(b.odds));
  const g = groupsOf(bets);
  return (b) => groupOf(b, d, g, notes, watched, nightOf);
}

/** BT-66: does a collapsed bet belong to a row's key? A Shot sub-row key ("Shot:2.00–2.99") is inside the Shot row. */
export function inGroup(fn: (b: Bet) => { key: string }, d: Dimension, key: string, b: Bet): boolean {
  if (d === 'special' || d === 'part') return fn(b).key.split('\n').includes(key);
  const split = d === 'market' ? closeKey(key) : null;
  if (split) return fn(b).key === split.market && closeness(b) === split.close;
  if (d !== 'odds') return fn(b).key === key;
  const sub = fn(b).key;
  return key.includes(':') ? sub === key : oddsBand(b.odds).key === key;
}

export type SortKey = 'natural' | 'bets' | 'wagered' | 'profit' | 'roi' | 'winRate' | 'needs';

/** Rows sorted by a column (missing ROI / win rate last); sub-rows stay under their parent, in their own order. */
export function sortRows(rows: Row[], sort: SortKey): Row[] {
  if (sort === 'natural') return rows;
  const top = rows.filter((r) => !r.parent).sort((x, y) => (y[sort] ?? -Infinity) - (x[sort] ?? -Infinity));
  return top.flatMap((r) => [r, ...rows.filter((x) => x.parent === r.key)]);
}

const legLost = (r: Result) => r === 'lost' || r === 'half-lost';
const legWon = (r: Result) => r === 'won' || r === 'half-won';

export interface LegRecord {
  key: string;
  label: string;
  won: number;
  lost: number;
  /** won / (won + lost); null when there are none. */
  winRate: number | null;
}

export interface ComboReport {
  /** Settled combinations that have their legs entered. */
  settled: number;
  won: number;
  lost: number;
  /** Lost combinations where exactly one leg lost. */
  lostByOne: number;
  /** Stake of those. */
  lostByOneStake: number;
  /** Lost combinations whose legs have no lost leg marked (results not entered). */
  lostUnknown: number;
  /** Leg results inside combinations, by market, most lost legs first. */
  legsByMarket: LegRecord[];
  /** The lost-by-one-leg combinations with the leg that lost, newest first. */
  oneLegAway: { bet: Bet; leg: Leg }[];
}

/**
 * BT-331: under "Back-to-back", the legs of its "Mixed" bets, each in its own row, won or lost, with no money. A leg every split
 * of a dutch has is one leg; one never marked won with its bet, else it is in neither count.
 */
export function nightLegs(bets: Bet[], nightOf: NightOf): LegRecord[] {
  const g = groupsOf(bets);
  const rows = new Map<B2bRow, LegRecord>();
  const mixed = collapseRollovers(bets).filter((b) => groupOf(b, 'b2b', g, {}, {}, nightOf).key === 'mixed');
  const seen = new Set<string>();
  // every split of a dutch stands for the whole of it
  for (const m of new Set(mixed.flatMap((b) => membersOf(b, g))))
    m.legs.forEach((l, i) => {
      const text = `${m.dutchId}|${normalize(l.game)}|${normalize(l.selection)}|${readPart(l.part)}`;
      if (m.dutchId && m.type === 'combination' && seen.has(text)) return;
      seen.add(text);
      const result = m.type === 'solo' ? m.result : l.result === 'pending' && m.result === 'won' ? 'won' : l.result;
      const key = nightOf(m, i);
      const r = rows.get(key) ?? { key, label: B2B_ROWS[key], won: 0, lost: 0, winRate: null };
      if (legWon(result)) r.won++;
      if (legLost(result)) r.lost++;
      rows.set(key, { ...r, winRate: r.won + r.lost > 0 ? r.won / (r.won + r.lost) : null });
    });
  return (Object.keys(B2B_ROWS) as B2bRow[]).flatMap((k) => rows.get(k) ?? []);
}

/** BT-197: a ladder's dutch with single legs next to it is one combination, not one per split: the dutch is one leg of it. */
function rungCombos(bets: Bet[]): Bet[] {
  const dutches = new Map<string, Bet[]>();
  for (const b of bets) if (b.ladder && b.dutchId) dutches.set(b.dutchId, [...(dutches.get(b.dutchId) ?? []), b]);
  return bets.flatMap((b) => {
    const splits = (b.ladder && b.dutchId && dutches.get(b.dutchId)) || [];
    const singles = singlesOf(splits);
    if (!singles.length) return [b];
    if (splits[0] !== b) return [];
    const whole = asRung(splits);
    const dutch: Leg = { ...b.legs[0]!, id: `dutch:${b.dutchId}`, game: '', market: 'Dutch', selection: splits.map((x) => ownText(x.betText || betLabel(x), singles)).join(' / '), odds: null, result: dutchPart(splits), actual: '' };
    return [{ ...whole, type: 'combination', legs: [dutch, ...singles] }];
  });
}

/** How combinations with legs ended, and which legs cost them. */
export function comboReport(raw: Bet[]): ComboReport {
  const bets = rungCombos(raw);
  const rep: ComboReport = { settled: 0, won: 0, lost: 0, lostByOne: 0, lostByOneStake: 0, lostUnknown: 0, legsByMarket: [], oneLegAway: [] };
  const markets = new Map<string, LegRecord>();
  for (const b of bets) {
    if (b.type !== 'combination' || b.legs.length === 0 || b.result === 'pending') continue;
    rep.settled++;
    if (b.result === 'won') rep.won++;
    if (b.result === 'lost') {
      rep.lost++;
      const lostLegs = b.legs.filter((l) => legLost(l.result));
      if (lostLegs.length === 1) {
        rep.lostByOne++;
        rep.lostByOneStake += b.stake;
        rep.oneLegAway.push({ bet: b, leg: lostLegs[0]! });
      } else if (lostLegs.length === 0) rep.lostUnknown++;
    }
    for (const l of b.legs) {
      if (!legWon(l.result) && !legLost(l.result)) continue;
      const v = l.market.trim();
      const key = v ? normalize(v) : '\u0000not-set';
      let m = markets.get(key);
      if (!m) {
        m = { key, label: v || NOT_SET, won: 0, lost: 0, winRate: null };
        markets.set(key, m);
      }
      if (legWon(l.result)) m.won++;
      else m.lost++;
    }
  }
  rep.lostByOneStake = round2(rep.lostByOneStake);
  rep.legsByMarket = [...markets.values()]
    .map((m) => ({ ...m, winRate: m.won + m.lost > 0 ? m.won / (m.won + m.lost) : null }))
    .sort((a, b) => b.lost - a.lost || b.won + b.lost - (a.won + a.lost) || a.label.localeCompare(b.label));
  return rep;
}

/** BT-71: how a row's win rate stands against the rate it needs: above, below or level (null without both). */
export function vsNeeds(r: Pick<Row, 'winRate' | 'needs'>): { tone: 'above' | 'below' | 'level'; text: string } | null {
  if (r.winRate == null || r.needs == null) return null;
  const gap = Math.round((r.winRate - r.needs) * 1000) / 10;
  if (gap === 0) return { tone: 'level', text: 'Level with the break-even rate' };
  return { tone: gap > 0 ? 'above' : 'below', text: `${Math.abs(gap).toFixed(1)} points ${gap > 0 ? 'over' : 'under'}` };
}