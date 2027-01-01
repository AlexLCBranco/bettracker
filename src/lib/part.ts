// BT-94: which part of the game a bet (or a leg) is on. Full game is the start value (a missing field reads as it);
// 1H / 2H / 1Q–4Q / OT count only that whole half or quarter; More is "X more from here", with the time that was
// left when it was placed kept as typed ("5 min left in 3Q").

export const PARTS = ['full', '1h', '2h', '1q', '2q', '3q', '4q', 'ot', 'et', 'more'] as const;
export type GamePart = (typeof PARTS)[number];

/** BT-337: the parts offered: a football match has no quarters and its extra time is ET. `now`, the one a bet is on, is always among them. */
export const partsFor = (football: boolean, now?: GamePart): GamePart[] =>
  PARTS.filter((p) => p === now || (football ? ['full', '1h', '2h', 'et', 'more'].includes(p) : p !== 'et'));

export const PART_LABEL: Record<GamePart, string> = {
  full: 'Full game',
  '1h': '1H',
  '2h': '2H',
  '1q': '1Q',
  '2q': '2Q',
  '3q': '3Q',
  '4q': '4Q',
  ot: 'OT',
  et: 'ET',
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

export interface OnPart {
  part?: GamePart;
  timeLeft?: string;
}

/**
 * BT-267: THE rule for a bet with legs: it is on the part all of them are on; on different ones it is on none, saved as
 * Full game, and `mixed` names each once, in leg order ("4Q · Full game"). The time left is said when they all say the same.
 */
export function partOfLegs(legs: OnPart[]): { part: GamePart; timeLeft: string; mixed: string } {
  const parts = [...new Set(legs.map((l) => readPart(l.part)))];
  if (parts.length > 1) return { part: 'full', timeLeft: '', mixed: parts.map((p) => PART_LABEL[p]).join(' · ') };
  const left = [...new Set(legs.map((l) => l.timeLeft?.trim() ?? ''))];
  return { part: parts[0] ?? 'full', timeLeft: left.length === 1 ? left[0]! : '', mixed: '' };
}
/** What is saved on the bet itself. */
export const wholePart = (legs: OnPart[]): { part: GamePart; timeLeft: string } => {
  const { part, timeLeft } = partOfLegs(legs);
  return { part, timeLeft };
};

type WithLegs = OnPart & { type?: string; legs: OnPart[] };
/** BT-267: bets saved on a part none of their legs is on: "Fix old bets" gives them their legs'. */
export const offTheirLegs = <T extends WithLegs>(bets: T[]): PartFix<T>[] =>
  bets.flatMap((bet) => {
    const own = readPart(bet.part);
    if (bet.type !== 'combination' || !bet.legs.length || bet.legs.some((l) => readPart(l.part) === own)) return [];
    const whole = partOfLegs(bet.legs);
    return whole.part === own ? [] : [{ bet, part: whole.part, timeLeft: whole.timeLeft, ...(whole.mixed ? { mixed: whole.mixed } : {}) }];
  });

/**
 * The `@` ending of a typed text: "Shai 12 pts @2h" → "Shai 12 pts" + 2H; "Jokic 5 pts @more 5 min left in 3q" →
 * "Jokic 5 pts" + More, "5 min left in 3Q". BT-207: "@4q had 26" also says what he had coming in.
 * BT-337: on a football match "@2h had 0-1", the score; BT-362: a team's pick "@4q had 78-81" too.
 * BT-281: after "@more", "min 24" at the very end is the minutes he had played ("5 min left" is the time left: its number comes first). Only at the end of the text; null when there is none.
 */
export function cutPartEnding(text: string): { text: string; part: GamePart; timeLeft: string; had?: number; scoreIn?: string; minIn?: number } | null {
  const m = /(^|\s)@(?:(1h|2h|1q|2q|3q|4q|ot|et|full)(?:,?\s+had\s+(\d{1,3}-\d{1,3}|\d{1,4}(?:[.,]\d+)?))?|more(?:\s+(?!(?:had|min)\s+\d)(.*?))?(?:,?\s+had\s+(\d{1,3}-\d{1,3}|\d{1,4}(?:[.,]\d+)?)(?:,?\s+min\s+(\d{1,2}))?|(?<!\d),?\s+min\s+(\d{1,2}))?)\s*$/i.exec(text);
  if (!m) return null;
  const rest = text.slice(0, m.index).trim();
  const [count, min] = [m[3] ?? m[5], m[6] ?? m[7]];
  const had = !count ? {} : count.includes('-') ? { scoreIn: count } : { had: Number(count.replace(',', '.')) };
  if (m[2]) return { text: rest, part: m[2].toLowerCase() as GamePart, timeLeft: '', ...had };
  return { text: rest, part: 'more', timeLeft: tidyTimeLeft(m[4] ?? ''), ...had, ...(min ? { minIn: Number(min) } : {}) };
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
  /** The legs are on different parts: which. */
  mixed?: string;
}

/** The "Fix old bets" list: bets still on Full game whose text suggests a part (a bet whose legs say one already has it from them, BT-267). */
export function findOldBets<B extends { type?: string; betText: string; legs: (OnPart & { selection: string })[]; part?: GamePart }>(bets: B[]): PartFix<B>[] {
  const out: PartFix<B>[] = [];
  for (const b of bets) {
    if (readPart(b.part) !== 'full' || (b.type === 'combination' && b.legs.some((l) => readPart(l.part) !== 'full'))) continue;
    const g = guessPart(textOf(b));
    if (g) out.push({ bet: b, ...g });
  }
  return out;
}

/** What "Set" saves: a combination's legs get the part, the ones whose own text says it, or all of them when none does; the bet follows. */
export function fixPatch<L extends OnPart & { selection: string }>(f: PartFix<{ type?: string; legs: L[] }>): OnPart & { legs?: L[] } {
  const { part, timeLeft } = f;
  if (f.bet.type !== 'combination' || !f.bet.legs.length) return { part, timeLeft };
  const says = (l: L) => guessPart(l.selection)?.part === part;
  const some = f.bet.legs.some(says);
  const legs = f.bet.legs.map((l) => (some && !says(l) ? l : { ...l, part, timeLeft }));
  return { ...wholePart(legs), legs };
}
