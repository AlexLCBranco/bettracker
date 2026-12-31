// BT-198: a logged dutch copied into the Betting Tool as a ladder's rung. The tool holds only names and odds, so what else
// the dutch says (games, markets, results, labels, its name and notes) travels on its rows (`LegText.copy`,
// `SplitText.split`, `ToolState.copied`) and goes on to the "log as bets" form. The stakes never do: they are worked out
// from what the ladder holds. The copy is good for the ladder it was made for only; the dutch copied from is never written.

import { formatDate } from './dates';
import { sharedLegNames, isLeg, type DraftLeg, type DutchDraft, type DutchDraftRow } from './dutch';
import { noteReasons, type DutchNote, type DutchNotePatch } from './dutchNotes';
import { DUTCH_START_STAKE } from './dutching';
import { asLegs } from './ladderLegs';
import { leagueMark } from './league';
import { spotMark } from './spot';
import { formatOdds, type OddsFormat } from './money';
import { nbMark } from './noBrainer';
import { legMark } from './overtime';
import { readPart } from './part';
import type { LegCopy, LegText, SplitCopy, SplitLeg, SplitText } from './splits';
import { injuryFor } from './injuryInfo';
import type { Bet, Leg, Result, Situation } from './types';
import { placedOdds } from './voidLegs';

export interface ToolState {
  /** As typed. Missing = untouched: one unit of the dutch's money (BT-115), or BT-90's 1000 without a unit size. */
  stake?: string;
  step: 0.01 | 1;
  rows: SplitText[];
  /** Legs that are part of every split, typed once. Missing in calculations saved before BT-5. */
  shared?: LegText[];
  /** BT-40: "target" solves the one split left with empty odds for a wanted combined odds. Missing = "dutch". */
  mode?: 'dutch' | 'target';
  /** The combined odds wanted, as typed, and how to read it. */
  target?: string;
  targetFormat?: OddsFormat;
  /** The odds the book really offers on the solved split ("What I found"), any format. */
  found?: string;
  /** BT-198: the dutch these rows are a copy of. */
  copied?: ToolCopy;
}

export interface ToolCopy {
  /** The ladder it was copied for: opened for anything else, the rows are names and odds only. */
  ladder: string;
  dutch: string;
  name: string;
  /** Some of it is settled: its results came along. */
  results: boolean;
  sport: string;
  situation: Situation;
  /** "YYYY-MM-DD". `placedDate`: of a settled dutch; null = today. */
  gameDate: string;
  placedDate: string | null;
  noBrainer: boolean;
  tvGame: boolean;
  special: string[] | null;
  note: DutchNotePatch | null;
  /** What the tool held, for "Undo copy". */
  before?: ToolState;
}

const STORAGE_KEY = 'bettracker.dutching';
const blankRow = (id: number): SplitText => ({ id, name: '', odds: '', format: 'auto' });
export const INITIAL_TOOL: ToolState = { step: 0.01, rows: [blankRow(1), blankRow(2), blankRow(3)], shared: [] };

/** The last calculation, kept across visits in this browser. */
export function loadTool(): ToolState {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as ToolState | null;
    // BT-115: a stake left at BT-90's old start (1000) was never typed: it now starts at 1u like a new dutch
    if (saved?.rows?.length) return saved.stake === DUTCH_START_STAKE ? { ...saved, stake: undefined } : saved;
  } catch {
    // ignore a corrupt entry
  }
  return INITIAL_TOOL;
}
export const saveTool = (s: ToolState) => localStorage.setItem(STORAGE_KEY, JSON.stringify(s));

const round2 = (n: number) => Math.round(n * 100) / 100;

/** A leg's part of the game as it is typed after a selection: " @4q had 26"; the minutes (BT-281) of a settled one only. */
function ending(l: Pick<Leg, 'part' | 'timeLeft' | 'had' | 'scoreIn' | 'minIn' | 'result'>): string {
  const part = readPart(l.part);
  if (part === 'full') return '';
  return ` @${part}${part === 'more' && l.timeLeft?.trim() ? ` ${l.timeLeft.trim()}` : ''}${l.scoreIn ? ` had ${l.scoreIn}` : l.had != null ? ` had ${l.had}` : ''}${part === 'more' && l.minIn != null && l.result !== 'pending' ? ` min ${l.minIn}` : ''}`;
}

/** A leg's result where a bet has several: a cash-out or half result is the whole bet's, not a leg's. */
const legResult = (r: Result | undefined): Result => (r === 'won' || r === 'lost' || r === 'void' ? r : 'pending');

/** What a combination's result is by its legs. */
export function resultOf(legs: (Result | undefined)[]): Result {
  const rs = legs.map(legResult);
  if (rs.includes('lost')) return 'lost';
  if (!rs.length || rs.includes('pending')) return 'pending';
  return rs.every((r) => r === 'void') ? 'void' : 'won';
}

/** The tool with a copy of this dutch in it, for this ladder. A split that is settled brings its results. */
export function toolWithDutch(was: ToolState, from: { dutch: string; bets: Bet[]; name: string }, note: DutchNote | undefined, ladder: string): ToolState {
  const { bets } = from;
  let names = sharedLegNames(bets);
  const isShared = (l: { selection: string }) => names.some((n) => isLeg(l.selection, n));
  const all = bets.map((b) =>
    asLegs(b).map((l) => {
      if (b.result === 'pending') return { ...l, result: 'pending' as Result, actual: '', overtime: null };
      return l.result === 'pending' && (b.result === 'won' || b.result === 'void') ? { ...l, result: b.result } : l;
    }),
  );
  // a split that is only the shared legs has no row of its own then: every split keeps all its legs
  if (all.some((legs) => legs.every(isShared))) names = [];
  let id = 0;
  const text = (l: (typeof all)[number][number]): LegText => ({
    id: ++id,
    name: `${l.selection}${ending(l)}`,
    odds: formatOdds(l.odds),
    format: 'auto',
    copy: { sport: l.sport, game: l.game, market: l.market, result: l.result, actual: l.actual, overtime: l.overtime ?? null, noBrainer: !!l.noBrainer, ...leagueMark(l.league), ...spotMark(l.spot) },
  });
  const rows = bets.map((b, i): SplitText => {
    const [first, ...legs] = all[i]!.filter((l) => !isShared(l)).map(text);
    const full = placedOdds(b);
    const product = all[i]!.reduce<number | null>((p, l) => (p == null || l.odds == null ? null : p * l.odds), 1);
    const split: SplitCopy = { book: b.book, result: b.result, legs: all[i]!.length, paid: b.result === 'cash-out' && b.cashout != null && b.stake > 0 ? b.cashout / b.stake : null, label: b.label, labelWhy: b.labelWhy ?? '', labelReasons: b.labelReasons ?? [], labelInjury: b.labelInjury ?? null };
    return { ...first!, legs, split, ...(all[i]!.length > 1 && (product == null || round2(product) !== round2(full)) ? { total: formatOdds(full) } : {}) };
  });
  // the same leg on every split has one result: the first split that knows it says it
  const shared = names.map((n) => {
    const same = all.flatMap((legs) => legs.filter((l) => isLeg(l.selection, n)));
    return text(same.find((l) => l.result !== 'pending') ?? same[0]!);
  });
  const results = bets.some((b) => b.result !== 'pending');
  const { copied: old, ...rest } = was;
  return {
    ...was,
    mode: 'dutch',
    rows,
    shared,
    copied: {
      ladder,
      dutch: from.dutch,
      name: from.name,
      results,
      sport: all[0]![0]!.sport,
      situation: bets[0]!.situation,
      gameDate: bets.map((b) => b.gameDate).sort()[0]!,
      placedDate: bets.every((b) => b.result !== 'pending') ? bets.map((b) => b.placedDate).sort()[0]! : null,
      noBrainer: bets.some((b) => b.noBrainer),
      tvGame: bets.some((b) => b.tvGame),
      special: bets.find((b) => b.special)?.special ?? null,
      note: note ? { label: note.label, labelLink: note.labelLink ?? null, labelReasons: note.labelReasons ?? null, labelInjury: note.labelInjury ?? null, name: note.name ?? null, type: note.type ?? null, preAnalysis: note.preAnalysis, liveAnalysis: note.liveAnalysis, postAnalysis: note.postAnalysis } : null,
      before: old ? { ...rest, copied: { ...old, before: undefined } } : rest,
    },
  };
}

/** A line of the tool as edited: emptied, it is another pick, and nothing copied is on it any more. */
export function editLine<T extends LegText>(l: T, patch: Partial<T>): T {
  const next = { ...l, ...patch };
  if (patch.name === undefined || patch.name.trim()) return next;
  delete next.copy;
  delete (next as Partial<SplitText>).split;
  return next;
}

/** A leg's game and result, for the grey line under it in the tool; '' = nothing copied. */
export const copiedText = (c: LegCopy | undefined, label: (r: Result) => string): string => (c ? [c.game, c.result === 'pending' ? '' : label(c.result)].filter(Boolean).join(' · ') : '');

const distinct = (xs: (string | undefined)[]) => [...new Set(xs.map((x) => x?.trim() ?? '').filter(Boolean))];

/**
 * The draft with what was copied on it. `splits` and `shared`: the tool's rows as they are now, in the draft's order.
 * `playing`: they go on a rung being played, whose own legs are still pending: only won, lost and void mean something.
 */
export function withCopied(draft: DutchDraft, c: ToolCopy, splits: { split?: SplitCopy; legs: SplitLeg[] }[], shared: SplitLeg[], playing = false): DutchDraft {
  const several = playing || draft.rows.some((r) => r.legs.length + draft.shared.length > 1);
  const legOf = (l: DraftLeg, x: LegCopy | undefined): DraftLeg =>
    !x ? l : { ...l, game: x.game, market: x.market, ...(x.sport && x.sport !== c.sport ? { sport: x.sport } : {}), result: several ? legResult(x.result) : x.result, actual: x.actual, ...leagueMark(x.league), ...spotMark(x.spot), ...legMark(x.overtime), ...nbMark(x.noBrainer) };
  const sharedLegs = draft.shared.map((l, k) => legOf(l, shared[k]?.copy));
  const rows = draft.rows.map((r, i): DutchDraftRow => {
    const { split, legs: own } = splits[i]!;
    const legs = r.legs.map((l, k) => legOf(l, own[k]?.copy));
    const now = [...own, ...shared];
    // legs put on or taken off since: its result is what the legs say
    const whole = !!split && now.length === split.legs && now.every((l) => l.copy);
    const said = whole ? split.result : resultOf(now.map((l) => l.copy?.result));
    const result = playing ? legResult(said) : said;
    return { ...r, legs, result, book: split?.book || null, cashout: result === 'cash-out' && split?.paid != null ? String(round2(split.paid * r.stake)) : '', label: split?.label ?? '', labelWhy: split?.labelWhy ?? '', labelReasons: split?.labelReasons ?? [], labelInjury: split?.labelInjury ?? null };
  });
  const every = [...rows.flatMap((r) => r.legs), ...sharedLegs];
  return {
    ...draft,
    rows,
    shared: sharedLegs,
    sport: c.sport || draft.sport,
    games: distinct(every.map((l) => l.game)),
    markets: distinct(every.map((l) => l.market)),
    situation: c.situation,
    gameDate: formatDate(c.gameDate),
    ...(c.placedDate ? { placedDate: formatDate(c.placedDate) } : {}),
    noBrainer: c.noBrainer,
    tvGame: c.tvGame,
    special: c.special,
    copied: { dutch: c.dutch, name: c.name, results: c.results },
    note: c.note ?? {},
  };
}

const isRow = (r: Result) => r === 'pending' || r === 'won' || r === 'lost' || r === 'void';

/** A split's result set by hand: its own legs follow (won, void and pending are the same for all of them). */
export const setSplitResult = (d: DutchDraft, i: number, result: Result): DutchDraft => ({
  ...d,
  rows: d.rows.map((r, j) => (j !== i ? r : { ...r, result, resultHeld: true, legs: r.legs.map((l) => (r.legs.length + d.shared.length === 1 ? { ...l, result, resultHeld: true } : result === 'lost' || !isRow(result) || (result === 'won' && l.result === 'void') ? l : { ...l, result, resultHeld: true })) })),
});

/** A leg's result set by hand (`i` null: a shared one): the splits it is on follow their legs, but for one cashed out or half settled. */
export function setCopiedLegResult(d: DutchDraft, i: number | null, k: number, result: Result): DutchDraft {
  const put = (legs: DraftLeg[]) => legs.map((l, m) => (m === k ? { ...l, result, resultHeld: true } : l));
  const shared = i == null ? put(d.shared) : d.shared;
  return {
    ...d,
    shared,
    rows: d.rows.map((r, j) => {
      if (i != null && j !== i) return r;
      const legs = i == null ? r.legs : put(r.legs);
      return isRow(r.result ?? 'pending') ? { ...r, legs, result: resultOf([...legs, ...shared].map((l) => l.result)), resultHeld: false } : { ...r, legs };
    }),
  };
}

/** The dutch's name, label and notes as they are saved; null = it has none. */
export function noteToSave(note: DutchNotePatch | undefined): DutchNotePatch | null {
  if (!note) return null;
  const n = { ...note, ...(note.label?.trim() ? {} : { labelLink: null }), labelReasons: noteReasons(note.label, note.labelReasons), labelInjury: injuryFor(note.label, note.labelInjury) };
  return Object.values(n).some((v) => (typeof v === 'string' ? v.trim() : v != null)) ? n : null;
}
