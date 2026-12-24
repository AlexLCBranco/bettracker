// BT-209: names he said are the same player or team ("Wemby" is "Wembanyama"). Joined by hand only, never by itself.
// Kept in the database (one meta row, sent with /api/units). An id is "<sport>|<name>", as src/lib/marketRecord.ts makes it.

/** { the name joined: the one it counts as }. Always one step: what a name counts as is never itself joined to another. */
export type SameNames = Record<string, string>;

export const isWhoId = (v: unknown): v is string => typeof v === 'string' && v.length <= 200 && /^[^|]*\|[^|]*[^|\s][^|]*$/.test(v);

const sportOf = (id: string) => id.slice(0, id.indexOf('|'));

/** What has to change for `from` to count as `to`: the names already joined to `from` go with it. Nothing for two sports, or one name twice. */
export function joinChanges(same: SameNames, from: string, to: string): Record<string, string | null> {
  const [a, b] = [same[from] ?? from, same[to] ?? to];
  if (a === b || sportOf(a) !== sportOf(b)) return {};
  return Object.fromEntries([a, ...Object.keys(same).filter((k) => same[k] === a)].map((k) => [k, b]));
}

/** The map with some names joined (to an id) or on their own again (null). */
export function withChanges(same: SameNames, changes: Record<string, string | null>): SameNames {
  const out = { ...same };
  for (const [k, v] of Object.entries(changes)) {
    if (v === null) delete out[k];
    else out[k] = v;
  }
  return out;
}

/** What puts these names back as they are in `same`. */
export const changesBack = (same: SameNames, changes: Record<string, string | null>): Record<string, string | null> => Object.fromEntries(Object.keys(changes).map((k) => [k, same[k] ?? null]));

/** Changes as sent; null when they are not that. */
export function readChanges(raw: unknown): Record<string, string | null> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const all = Object.entries(raw as Record<string, unknown>);
  if (!all.length || !all.every(([k, v]) => isWhoId(k) && (v === null || (isWhoId(v) && v !== k && sportOf(v) === sportOf(k))))) return null;
  return Object.fromEntries(all) as Record<string, string | null>;
}

/** A stored map, cleaned: every name goes straight to the one it counts as, and a circle is dropped. */
export function readSameNames(raw: unknown): SameNames {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: SameNames = {};
  for (const k of Object.keys(o)) {
    if (!isWhoId(k)) continue;
    const seen = new Set([k]);
    let to: unknown = o[k];
    while (isWhoId(to) && !seen.has(to) && o[to] !== undefined) {
      seen.add(to);
      to = o[to];
    }
    if (isWhoId(to) && !seen.has(to) && sportOf(to) === sportOf(k)) out[k] = to;
  }
  return out;
}
