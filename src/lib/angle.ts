// BT-183: what a planned pick made from the whiteboard's Angle card carries (its game, the reason, the choice, how sure
// he is, the game board's address), and what of it stays on the bet placed from it: `Bet.angle`, one JSON column
// (`bets.angle`). The game and the confidence become the bet's own. No total, count or stake reads any of it.

import { readConfidence } from './confidence';
import { isValidISODate } from './dates';
import type { GameMark } from './boxScore';
import { planNote, withPlanNote } from './ladderPlan';
import { sharedWords } from './pickWords';
import { CHOICES, type AngleChoice, type Bet, type BetAngle, type BetInput, type PickAngle, type PlannedBet } from './types';

const ID = /^[A-Za-z0-9_-]{1,100}$/;
const REASON_MAX = 300;
const line = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const choiceOf = (v: unknown): AngleChoice | undefined => CHOICES.find((c) => c === v);

/** A game board's address: http(s) only, at most 500 characters; '' when it is not one. */
function boardLink(v: unknown): string {
  const t = typeof v === 'string' ? v.trim() : '';
  if (!t || t.length > 500) return '';
  try {
    return ['http:', 'https:'].includes(new URL(t).protocol) ? t : '';
  } catch {
    return '';
  }
}

/** The fields as stored or sent by a client: one that is empty or does not read is left out. */
export function readPickAngle(raw: unknown): PickAngle {
  const r = (raw ?? {}) as Record<string, unknown>;
  const game = line(r.game, 200);
  const reason = line(r.reason, REASON_MAX);
  const choice = choiceOf(r.choice);
  const confidence = readConfidence(r.confidence);
  const board = boardLink(r.board);
  return { ...(game ? { game } : {}), ...(reason ? { reason } : {}), ...(choice ? { choice } : {}), ...(confidence ? { confidence } : {}), ...(board ? { board } : {}) };
}

/** A bet's angle from a client, a file or the database (an object or its JSON); anything unreadable is none, never an error. */
export function readAngle(raw: unknown): BetAngle | null {
  let r = raw as Record<string, unknown> | null;
  if (typeof raw === 'string') {
    try {
      r = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  if (!r || typeof r !== 'object' || typeof r.pick !== 'string' || !ID.test(r.pick)) return null;
  const { reason, choice, board } = readPickAngle(r);
  if (!reason && !choice && !board) return null;
  const side = choice === 'Both' && (r.side === 'ML' || r.side === 'Edge') ? r.side : undefined;
  return { pick: r.pick, ...(reason ? { reason } : {}), ...(choice ? { choice } : {}), ...(board ? { board } : {}), ...(side ? { side } : {}), ...(typeof r.held === 'boolean' ? { held: r.held } : {}) };
}

/** As stored; null = none. */
export const angleJSON = (a: BetAngle | null | undefined): string | null => (a ? JSON.stringify(a) : null);

/** A pick that says something of an angle; its words on why are `reason` (BT-291), another's are `why`. */
export const isAnglePick = (p: PickAngle) => !!(p.reason || p.choice || p.board);
/** The words on why, whichever pick it is. */
export const pickWhy = (p: PickAngle & { why?: string }) => p.reason || p.why || '';

/** What a bet placed from this pick keeps; null for a pick made by hand. */
export const angleOf = (p: PlannedBet): BetAngle | null => {
  const a = readAngle({ ...p, pick: p.id });
  return a?.choice === 'Both' ? { ...a, side: sideOf(a, p.selection) } : a;
};

/**
 * BT-185: which bet of a "Both" this text is. The whiteboard writes the edge as the reason itself (cut with "…" when it
 * is long) and the other as "Lakers ML"; an edge typed over as something else is still the edge.
 */
function sideOf(a: BetAngle, text: string): 'ML' | 'Edge' {
  const t = line(text, 300).toLowerCase();
  const reason = (a.reason ?? '').toLowerCase();
  if (t && reason && (t === reason || (t.endsWith('…') && reason.startsWith(t.slice(0, -1))))) return 'Edge';
  return /\b(ml|moneyline)\b/.test(t) ? 'ML' : 'Edge';
}

/** The side a "Both" bet is on; the bets placed before it was kept are read by their text. */
export const angleSide = (b: Pick<Bet, 'betText' | 'legs'>, a: BetAngle): 'ML' | 'Edge' => a.side ?? sideOf(a, b.legs.map((l) => l.selection).find((s) => s.trim()) ?? b.betText);

/** One Angle card: the same pick, or the same reason on the same game board (a "Both" is two picks). */
const sameCard = (a: BetAngle, b: BetAngle) => a.pick === b.pick || (!!a.board && a.board === b.board && !!a.reason && a.reason === b.reason);

/** BT-184: the answer put on every bet of `of`'s card (null = cleared): the bets that change, each with its angle after. */
export function heldChanges<T extends Pick<Bet, 'id' | 'angle'>>(bets: T[], of: BetAngle, held: boolean | null): { id: string; angle: BetAngle }[] {
  return bets.flatMap(({ id, angle }) => {
    if (!angle || !sameCard(angle, of) || (angle.held ?? null) === held) return [];
    const { held: _was, ...rest } = angle;
    void _was;
    return [{ id, angle: held == null ? rest : { ...rest, held } }];
  });
}

/** PUT /bets/api/planned: the whiteboard's answer for the picks of one card. */
export function readHeldSave(raw: unknown): { ok: true; value: { picks: string[]; held: boolean | null } } | { ok: false; error: string } {
  const r = (raw ?? {}) as Record<string, unknown>;
  const picks = r.picks;
  if (!Array.isArray(picks) || !picks.length || picks.length > 50 || !picks.every((p): p is string => typeof p === 'string' && ID.test(p))) return { ok: false, error: 'picks must be the ids of 1 to 50 picks' };
  if (r.held !== null && typeof r.held !== 'boolean') return { ok: false, error: 'held must be true, false or null' };
  return { ok: true, value: { picks, held: r.held } };
}

/**
 * Bets (a dutch: its splits) made from these picks without "Place": each keeps the angle of the pick it looks like, else
 * the first one's; a game, a spot, a confidence or a Pre note it already has stays its own. A dutch's why goes on the dutch
 * (src/components/DutchFormModal.tsx).
 */
export function withPicks<T extends BetInput>(bets: T[], picks: PlannedBet[]): T[] {
  if (!picks.length) return bets;
  return bets.map((b) => {
    const like = (text: string) => picks.filter((p) => sharedWords(p.selection, text)).sort((x, y) => sharedWords(y.selection, text) - sharedWords(x.selection, text))[0];
    const own = like([...b.legs.map((l) => l.selection), b.betText].join(' '));
    const from = own ?? picks[0]!;
    const angle = angleOf(from) ?? picks.map(angleOf).find((a) => a) ?? null;
    const confidence = b.confidence ?? from.confidence ?? null;
    const legs = b.legs.map((l) => {
      const pick = b.legs.length === 1 ? own : like(l.selection);
      const game = l.game.trim() ? undefined : pick?.game;
      const spot = l.spot ? undefined : pick?.spot;
      return game || spot ? { ...l, ...(game ? { game } : {}), ...(spot ? { spot } : {}) } : l;
    });
    const said = b.dutchId ? '' : planNote(picks, b.legs.length > 1);
    return withPlanNote({ ...b, legs, confidence, ...(angle ? { angle } : {}) }, said);
  });
}

/** "Both · B2B, no Jokic": a bet's angle (or a pick's) in words, "" when there are none. */
export const angleText = (a: Pick<BetAngle, 'choice' | 'reason'>) => [a.choice, a.reason].filter(Boolean).join(' · ');

export const boardLinkMark = (url: string): GameMark => ({ site: 'gameboard', url, mark: 'BOARD', title: 'Open the game board it came from on the whiteboard' });

/** The angles of a row's bets, each pick once (a dutch's splits usually share one). */
export function anglesOf(bets: Pick<Bet, 'angle'>[]): BetAngle[] {
  const seen = new Map<string, BetAngle>();
  for (const { angle } of bets) if (angle && !seen.has(angle.pick)) seen.set(angle.pick, angle);
  return [...seen.values()];
}

type NewPick = Omit<PlannedBet, 'id' | 'createdAt'>;
const FIELDS = ['date', 'selection', 'odds', 'game', 'reason', 'choice', 'confidence', 'board'];

/** POST /bets/api/planned: one pick from the whiteboard. Unlike a stored pick, a value that does not read is refused, never dropped. */
export function readNewPick(raw: unknown): { ok: true; value: NewPick } | { ok: false; error: string } {
  const no = (error: string) => ({ ok: false as const, error });
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return no('Body must be one pick: { date, selection, … }');
  const r = raw as Record<string, unknown>;
  const extra = Object.keys(r).find((k) => !FIELDS.includes(k));
  if (extra) return no(`"${extra}" is not a field of a pick`);
  if (typeof r.date !== 'string' || !isValidISODate(r.date)) return no('date must be YYYY-MM-DD');
  const text = (k: string, max: number) => r[k] == null || (typeof r[k] === 'string' && (r[k] as string).trim().length <= max);
  if (!text('selection', 200) || !line(r.selection, 200)) return no('selection must be the pick, 200 characters at most');
  if (r.odds != null && !(typeof r.odds === 'number' && Number.isFinite(r.odds) && r.odds > 1)) return no('odds must be a number above 1');
  if (!text('game', 200)) return no('game must be a text, 200 characters at most');
  if (!text('reason', REASON_MAX)) return no(`reason must be one line, ${REASON_MAX} characters at most`);
  const given = (k: string) => r[k] != null && r[k] !== '';
  if (given('choice') && !choiceOf(r.choice)) return no(`choice must be ${CHOICES.join(', ')}`);
  if (readConfidence(r.confidence) === undefined) return no('confidence must be 1 to 5');
  if (given('board') && !boardLink(r.board)) return no('board must be a web address');
  return { ok: true, value: { selection: line(r.selection, 200), odds: (r.odds as number | null | undefined) ?? null, date: r.date, ...readPickAngle(r) } };
}
