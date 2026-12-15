// BT-110: a label can carry a short "why" of its own on one bet (one line, optional), shown when its chip is hovered
// or focused.

/** The why as stored: one line, spaces collapsed, at most 200 characters; '' when none. */
export function cleanWhy(v: unknown): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
}
