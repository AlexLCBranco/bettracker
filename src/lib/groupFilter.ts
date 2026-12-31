// BT-66: a click on an Analytics row opens the Bets page filtered to exactly that row's bets. The filter lives in the
// address (/?sport=Basketball, /?odds=Semi, /?nb=nb, /?label=trap, /?dutchSplits=3, /?bet=<id>) and selects with the
// same grouping function the Analytics row used, so the Bets page counts what the row counted.

import { DUTCH_TYPE_LABEL, isDutchType, type DutchNotes } from './dutchNotes';
import { dutchTypes } from './dutchName';
import { addDays, formatDayHeader, formatDayMonth, isValidISODate } from './dates';
import { closeKey, DIMENSION_LABEL, DIMENSIONS, groupKeyFn, inGroup, ODDS_BANDS, type Dimension, type NightOf } from './analytics';
import { normalize } from './autocomplete';
import { groupRows, rowBets, withWholeGroups } from './dutch';
import { dutchGroupKeys } from './dutchStats';
import { dutchSituations, SITUATION_VIEW_LABEL } from './situation';
import { collapseRollovers } from './rollover';
import { rowDate } from './table';
import { CLOSENESS_LABEL } from './margin';
import type { Bet } from './types';
import type { Watched } from './watched';

// BT-69: 'day' / 'week' come from the Analytics Calendar (a day, or a week by its Monday)
export type GroupKind = Dimension | 'dutchSplits' | 'dutchOdds' | 'dutchType' | 'dutchLevel' | 'dutchSituation' | 'bet' | 'day' | 'week';

export interface GroupFilter {
  kind: GroupKind;
  key: string;
}

/** The address parameter of each kind. */
export const GROUP_PARAM: Record<GroupKind, string> = {
  sport: 'sport',
  book: 'book',
  market: 'market',
  odds: 'odds',
  type: 'type',
  situation: 'situation',
  part: 'part',
  watched: 'watched',
  tv: 'tv',
  b2b: 'b2b',
  special: 'special',
  noBrainer: 'nb',
  label: 'label',
  dutchSplits: 'dutchSplits',
  dutchOdds: 'dutchOdds',
  dutchType: 'dutchType',
  dutchLevel: 'dutchLevel',
  dutchSituation: 'dutchSituation',
  bet: 'bet',
  day: 'day',
  week: 'week',
};
const KINDS = Object.keys(GROUP_PARAM) as GroupKind[];
const TEXT_KINDS = new Set<GroupKind>(['sport', 'book', 'market', 'special', 'label']);

export const GROUP_LABEL: Record<GroupKind, string> = { ...DIMENSION_LABEL, dutchSplits: 'Dutch splits', dutchOdds: 'Dutch odds', dutchType: 'Dutch type', dutchLevel: 'Dutch level', dutchSituation: 'Dutch situation', bet: 'Bet', day: 'Day', week: 'Week' };

// the "Not set" / "Mixed" / "No label" keys start with \u0000: written "~not-set" in the address
const encodeKey = (k: string) => k.replace(/^\u0000/, '~');
const decodeKey = (k: string) => k.replace(/^~/, '\u0000');

/** The Bets page address for some group filters (the period and money scope carry over by themselves). */
export function groupHref(groups: GroupFilter[]): string {
  const q = new URLSearchParams();
  for (const g of groups) q.set(GROUP_PARAM[g.kind], encodeKey(g.key));
  const s = q.toString();
  return s ? `/?${s}` : '/';
}

/** The group filters in an address. */
export function parseGroups(params: Pick<URLSearchParams, 'get'>): GroupFilter[] {
  const out: GroupFilter[] = [];
  for (const kind of KINDS) {
    const v = params.get(GROUP_PARAM[kind]);
    if (v) out.push({ kind, key: decodeKey(v) });
  }
  return out;
}

/** The address with one group filter removed (other parameters kept). */
export function withoutGroup(params: URLSearchParams, kind: GroupKind): string {
  const q = new URLSearchParams(params);
  q.delete(GROUP_PARAM[kind]);
  const s = q.toString();
  return s ? `/?${s}` : '/';
}

/** The address with every group filter removed. */
export function withoutGroups(params: URLSearchParams): string {
  const q = new URLSearchParams(params);
  for (const k of KINDS) q.delete(GROUP_PARAM[k]);
  const s = q.toString();
  return s ? `/?${s}` : '/';
}

/**
 * The bets of one group, by the grouping the Analytics row used (a rollover shot whole; dutches are made whole by
 * the caller, as Bets filters do), and the row's label for the chip ("" when nothing matches).
 */
export function matchGroup(bets: Bet[], g: GroupFilter, notes: DutchNotes = {}, watched: Watched = {}, nightOf?: NightOf): { bets: Bet[]; label: string } {
  if (g.kind === 'day' || g.kind === 'week') {
    const r = dateGroupRange(g);
    if (!r) return { bets: [], label: '' };
    // the rows the Bets table puts under those days (a dutch on its earliest day), as the Calendar counted them
    const hit = groupRows(bets).filter((x) => rowDate(x) >= r.from && rowDate(x) <= r.to).flatMap(rowBets);
    return { bets: hit, label: g.kind === 'day' ? formatDayHeader(r.from) : `${formatDayMonth(r.from)} – ${formatDayMonth(r.to)}` };
  }
  if (g.kind === 'bet') {
    const hit = bets.filter((b) => b.id === g.key);
    return { bets: hit, label: hit[0] ? hit[0].betText || hit[0].legs.map((l) => l.selection).filter(Boolean).join(' + ') || 'one bet' : '' };
  }
  if (g.kind === 'dutchSplits' || g.kind === 'dutchOdds' || g.kind === 'dutchLevel') {
    const keys = dutchGroupKeys(bets);
    const field = g.kind === 'dutchSplits' ? 'splits' : g.kind === 'dutchOdds' ? 'odds' : 'level';
    const pick = (b: Bet) => (b.dutchId ? keys.get(b.dutchId)?.[field] : undefined);
    const hit = bets.filter((b) => pick(b)?.key === g.key);
    return { bets: hit, label: hit[0] ? pick(hit[0])!.label : '' };
  }
  if (g.kind === 'dutchType') {
    // BT-85: the dutches of one type (Single player / Multi player)
    const types = dutchTypes(bets, notes);
    const hit = bets.filter((b) => !!b.dutchId && types.get(b.dutchId) === g.key);
    return { bets: hit, label: hit.length && isDutchType(g.key) ? DUTCH_TYPE_LABEL[g.key] : '' };
  }
  if (g.kind === 'dutchSituation') {
    // BT-204: the dutches with a live split, or with none
    const of = dutchSituations(bets);
    const hit = bets.filter((b) => !!b.dutchId && of.get(b.dutchId) === g.key);
    return { bets: hit, label: hit[0] ? SITUATION_VIEW_LABEL[of.get(hit[0].dutchId!)!] : '' };
  }
  const d = g.kind;
  const fn = groupKeyFn(bets, d, notes, watched, nightOf);
  // text keys are case- and accent-insensitive (as the breakdown groups them), so a typed "?sport=Basketball" works
  const key = TEXT_KINDS.has(d) && !g.key.startsWith('\u0000') ? normalize(g.key) : g.key;
  const rows = collapseRollovers(bets).filter((c) => inGroup(fn, d, key, c));
  const ids = new Set(rows.filter((c) => !c.rolloverId).map((c) => c.id));
  const chains = new Set(rows.flatMap((c) => (c.rolloverId ? [c.rolloverId] : [])));
  // odds: a band's label ("Shot 1.80+"), or a Shot sub-row's with its band ("Shot 2.00–2.99")
  const said = (d === 'special' || d === 'part') && rows[0] ? fn(rows[0]) : null;
  // of the occasions of a bet, the one asked for
  const split = d === 'market' ? closeKey(key) : null;
  const label = !rows[0] ? '' : split ? `${fn(rows[0]).label} · ${CLOSENESS_LABEL[split.close]}` : said ? said.label.split('\n')[said.key.split('\n').indexOf(key)]! : d !== 'odds' ? fn(rows[0]).label : g.key.includes(':') ? `${g.key.split(':')[0]} ${fn(rows[0]).label}` : (ODDS_BANDS.find((x) => x.key === g.key)?.label ?? g.key);
  return { bets: bets.filter((b) => ids.has(b.id) || (!!b.rolloverId && chains.has(b.rolloverId))), label };
}

/**
 * Every group filter applied in turn, each group's dutches whole (as Bets filters keep them). BT-140: a sport and a
 * part together are one Analytics row, so the same bet has to match both: a dutch with a football split on the full
 * game and a tennis one on the 2H is not a football 2H.
 */
export function applyGroups(bets: Bet[], groups: GroupFilter[], notes: DutchNotes = {}, watched: Watched = {}, nightOf?: NightOf): Bet[] {
  const sport = groups.find((g) => g.kind === 'sport');
  const part = groups.find((g) => g.kind === 'part');
  if (sport && part) {
    const onPart = new Set(matchGroup(bets, part, notes).bets.map((b) => b.id));
    const both = matchGroup(bets, sport, notes).bets.filter((b) => onPart.has(b.id));
    return applyGroups(withWholeGroups(bets, both), groups.filter((g) => g !== sport && g !== part), notes, watched, nightOf);
  }
  return groups.reduce((acc, g) => withWholeGroups(acc, matchGroup(acc, g, notes, watched, nightOf).bets), bets);
}

export const isDimension = (k: GroupKind): k is Dimension => (DIMENSIONS as readonly string[]).includes(k);

/** BT-69: the dates a Day or Week filter covers (a week from its Monday to its Sunday); null for a bad date. */
export function dateGroupRange(g: GroupFilter): { from: string; to: string } | null {
  if (!isValidISODate(g.key)) return null;
  return { from: g.key, to: g.kind === 'week' ? addDays(g.key, 6) : g.key };
}

/** BT-69: a Day or Week filter picks its own dates, so the period does not apply while one is on. */
export const hasDateGroup = (groups: GroupFilter[]) => groups.some((g) => g.kind === 'day' || g.kind === 'week');