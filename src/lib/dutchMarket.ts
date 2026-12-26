// BT-232: the market a dutch fills in by itself, from what its selections say: "Dutch pts", "Dutch 2H ass", "Dutch pts / ass",
// "Dutch pts + ML" with a shared leg. Any selection it cannot read: no stat, never a guess. The dutch form follows it until
// a market is typed (src/components/DutchFormModal.tsx); one market for the whole dutch, on every leg.

import { statIn } from './bigSwings';
import { cutDraftParts, draftPart, type DutchDraft } from './dutch';
import { normalize } from './normalize';
import { PART_LABEL } from './part';

/** The owner's words, in the order they are said. */
const WORDS: Record<string, string> = { pts: 'pts', reb: 'reb', ast: 'ass', stl: 'stl', blk: 'blk', tov: 'tov', '3pm': '3pm', sog: 'sog', goal: 'goals' };
const PRA = 'pts+reb+ass';
/** A result, said last: "Celtics W", "Kings ML 4q". */
const WINS = /(?:^|\s)(?:ml|moneyline|money line|w|wins?)(?:\s+(?:[12]h|[1-4]q|ot))?$/i;

/** The market one selection says: "pts", "pts+ass", "pra", "ML"; null when it cannot be read. */
export function marketWord(selection: string): string | null {
  const stat = statIn(selection);
  if (!stat) return WINS.test(selection.trim()) ? 'ML' : null;
  const keys = stat.key.split('+');
  const words = Object.keys(WORDS).filter((k) => keys.includes(k)).map((k) => WORDS[k]!).join('+');
  return words === PRA ? 'pra' : words;
}

const distinct = <T,>(xs: T[]) => [...new Set(xs)];

/** The market of a dutch as its selections are now. Selections still empty say nothing. */
export function dutchMarket(draft: DutchDraft): string {
  const d = cutDraftParts(draft);
  const own = d.rows.flatMap((r) => r.legs).filter((l) => l.selection.trim());
  const parts = distinct((own.length ? own : [{ selection: '', odds: null }]).map((l) => draftPart(d, l).part));
  const [on] = parts;
  const part = parts.length === 1 && on && on !== 'full' ? PART_LABEL[on] : '';
  const words = own.map((l) => marketWord(l.selection));
  const stat = words.every((w) => w != null) ? distinct(words as string[]).join(' / ') : '';
  const shared = distinct(d.shared.flatMap((l) => marketWord(l.selection) ?? []));
  return [['Dutch', part, stat].filter(Boolean).join(' '), ...shared].join(' + ');
}

/** Is the draft's market this one to fill: none on it yet, or the one it was filled with, never one that was typed. */
export function followsSelections(draft: DutchDraft): boolean {
  const { markets } = draft;
  const picked = [...draft.rows.flatMap((r) => r.legs), ...draft.shared].flatMap((l) => l.market?.trim() || []);
  const all = distinct([...markets, ...picked].map(normalize));
  return !all.length || (all.length === 1 && all[0] === normalize(dutchMarket(draft)));
}

/** The draft with no market picked on any leg: they all take the dutch's. */
export const withoutMarkets = (d: DutchDraft): DutchDraft => {
  const clear = <T extends { market?: string }>(l: T): T => ({ ...l, market: '' });
  return { ...d, markets: [], rows: d.rows.map((r) => ({ ...r, legs: r.legs.map(clear) })), shared: d.shared.map(clear) };
};
