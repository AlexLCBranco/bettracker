// BT-94: which part of the game a bet (or a leg) is on. Full game is the start value (a missing field reads as it);
// 1H / 2H / 1Q–4Q / OT count only that whole half or quarter; More is "X more from here", with the time that was
// left when it was placed kept as typed ("5 min left in 3Q").

export const PARTS = ['full', '1h', '2h', '1q', '2q', '3q', '4q', 'ot', 'more'] as const;
export type GamePart = (typeof PARTS)[number];

export const PART_LABEL: Record<GamePart, string> = {
  full: 'Full game',
  '1h': '1H',
  '2h': '2H',
  '1q': '1Q',
  '2q': '2Q',
  '3q': '3Q',
  '4q': '4Q',
  ot: 'OT',
  more: 'More',
};

export const isPart = (v: unknown): v is GamePart => typeof v === 'string' && (PARTS as readonly string[]).includes(v);

/** A stored value: one of PARTS, anything else (missing, older files) is Full game. */
export const readPart = (v: unknown): GamePart => (isPart(v) ? v : 'full');

/** "5 min left in 3q" → "5 min left in 3Q": halves, quarters and OT written as the tags are; the rest as typed. */
export function tidyTimeLeft(s: string): string {
  return s
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b([12]h|[1-4]q|ot)\b/gi, (m) => m.toUpperCase())
    .slice(0, 60);
}

/** The tag on a bet's muted line: "2H", "More · 5 min left in 3Q", "More"; null for Full game. */
export function partTag(part: GamePart | undefined, timeLeft?: string): string | null {
  const p = readPart(part);
  if (p === 'full') return null;
  if (p === 'more') return timeLeft?.trim() ? `More · ${timeLeft.trim()}` : 'More';
  return PART_LABEL[p];
}

/**
 * The `@` ending of a typed text: "Shai 12 pts @2h" → "Shai 12 pts" + 2H; "Jokic 5 pts @more 5 min left in 3q" →
 * "Jokic 5 pts" + More, "5 min left in 3Q". BT-207: "@4q had 26" also says what he had coming in. Only at the end of the text; null when there is none.
 */
export function cutPartEnding(text: string): { text: string; part: GamePart; timeLeft: string; had?: number } | null {
  const m = /(^|\s)@(?:(1h|2h|1q|2q|3q|4q|ot|full)|more(?:\s+(?!had\s+\d)(.*?))?)(?:,?\s+had\s+(\d{1,4}(?:[.,]\d+)?))?\s*$/i.exec(text);
  if (!m) return null;
  const rest = text.slice(0, m.index).trim();
  const had = m[4] ? { had: Number(m[4].replace(',', '.')) } : {};
  if (m[2]) return { text: rest, part: m[2].toLowerCase() as GamePart, timeLeft: '', ...had };
  return { text: rest, part: 'more', timeLeft: tidyTimeLeft(m[3] ?? ''), ...had };
}

/**
 * Old bets (before the field): what their text suggests. "more" with a "(…)" → More, the text inside the brackets as
 * time left; else one half or quarter written as a word of its own ("2h", "4Q"). Two different halves / quarters (a
 * combination of both) suggest nothing: which one the bet is on is not clear.
 */
export function guessPart(text: string): { part: GamePart; timeLeft: string } | null {
  const more = /\bmore\b/i.exec(text);
  if (more) {
    const after = /\(([^()]*)\)/.exec(text.slice(more.index)) ?? /\(([^()]*)\)/.exec(text);
    if (after) return { part: 'more', timeLeft: tidyTimeLeft(after[1]!) };
  }
  const found = new Set([...text.matchAll(/(?<![\w.,])([12]h|[1-4]q)(?![\w])/gi)].map((x) => x[1]!.toLowerCase()));
  if (found.size !== 1) return null;
  return { part: [...found][0] as GamePart, timeLeft: '' };
}

/** What a bet's text is, for the finder: its bet text, else its legs' selections. */
const textOf = (b: { betText: string; legs: { selection: string }[] }) => b.betText.trim() || b.legs.map((l) => l.selection).filter(Boolean).join(' + ');

export interface PartFix<B> {
  bet: B;
  part: GamePart;
  timeLeft: string;
}

/** The "Fix old bets" list: bets still on Full game whose text suggests a part. */
export function findOldBets<B extends { betText: string; legs: { selection: string }[]; part?: GamePart }>(bets: B[]): PartFix<B>[] {
  const out: PartFix<B>[] = [];
  for (const b of bets) {
    if (readPart(b.part) !== 'full') continue;
    const g = guessPart(textOf(b));
    if (g) out.push({ bet: b, ...g });
  }
  return out;
}
