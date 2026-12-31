import 'server-only';

import { movePatch, readNote, seenNote, withFound, type FactFound, type NoteBet, type ResultNote } from '../results';
import type { Bet } from '../types';
import { db, getBet } from './db';
import { editBet } from './editBet';

/** BT-246: the results that came in by themselves (src/lib/results.ts). */
export async function listResultNotes(): Promise<ResultNote[]> {
  return (await (await db()).execute('SELECT data FROM auto_results ORDER BY id')).rows.flatMap((r) => {
    try {
      return readNote(JSON.parse(String(r.data))) ?? [];
    } catch {
      return [];
    }
  });
}

async function save(notes: ResultNote[]): Promise<void> {
  if (notes.length) await (await db()).batch(notes.map((n) => ({ sql: 'INSERT INTO auto_results (id, data) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data', args: [n.id, JSON.stringify(n)] })), 'write');
}

/** Takes the bets of a note one way or the other, as any edit does; every bet that changed. */
async function move(bets: NoteBet[], back: boolean): Promise<Bet[]> {
  const out: Bet[] = [];
  for (const x of bets) {
    const bet = x.was && x.now ? await getBet(x.id) : null;
    const patch = bet && movePatch(bet, back ? x.now! : x.was!, back ? x.was! : x.now!);
    if (!patch) continue;
    const r = await editBet(bet, patch as Record<string, unknown>);
    if (!r.ok) throw new Error(r.error);
    out.push(...r.also, r.bet);
  }
  return out;
}

export interface ResultsAnswer {
  bets: Bet[];
  notes: ResultNote[];
}
/** Each bet once, as it was left. */
const latest = (bets: Bet[]) => [...new Map(bets.map((b) => [b.id, b])).values()];
const picksOf = (n: ResultNote) => n.bets.flatMap((b) => b.picks.map((p) => `${b.id}|${p}`));

/** Saves what came in. A note one of whose bets changed since it was planned, or is gone, does nothing: the next visit looks again. */
export async function applyNotes(notes: ResultNote[]): Promise<ResultsAnswer> {
  const have = new Set((await listResultNotes()).flatMap((n) => [n.id, ...picksOf(n)]));
  const bets: Bet[] = [];
  const saved: ResultNote[] = [];
  for (const n of notes) {
    if (have.has(n.id) || picksOf(n).some((p) => have.has(p))) continue;
    const now = await Promise.all(n.bets.map((b) => getBet(b.id)));
    if (now.some((b, i) => b?.updatedAt !== n.bets[i]!.stamp)) continue;
    bets.push(...(await move(n.bets, false)));
    await save([n]);
    saved.push(n);
  }
  return { bets: latest(bets), notes: saved };
}

const bare = (b: Bet) => b.legs.map(({ id: _id, ...l }) => (void _id, l));

/** BT-257: what the box scores say, kept on the legs: once each, and only on the pick it was read for. */
export async function applyFound(found: FactFound[]): Promise<Bet[]> {
  const out: Bet[] = [];
  for (const id of new Set(found.map((f) => f.bet))) {
    const bet = await getBet(id);
    const next = bet && withFound([bet], found)[0]!;
    if (!bet || !next || next === bet) continue;
    const r = await editBet(bet, { legs: bare(next), ...(next.had === bet.had ? {} : { had: next.had }) });
    if (!r.ok) throw new Error(r.error);
    out.push(...r.also, r.bet);
  }
  return out;
}

/** Undo: the bets as they were, and never touched again. */
export async function undoNotes(ids: string[]): Promise<ResultsAnswer> {
  const mine = (await listResultNotes()).filter((n) => ids.includes(n.id) && !n.undone && !n.seen && n.kind !== 'unread');
  const notes = mine.map((n): ResultNote => ({ ...n, undone: true }));
  // the mark first: a bet put back without it would be settled again
  await save(notes);
  const bets: Bet[] = [];
  for (const n of mine) bets.push(...(await move(n.bets, true)));
  // BT-257: nor said what the box score has of them
  for (const id of new Set(mine.flatMap((n) => n.bets.map((b) => b.id)))) {
    const bet = await getBet(id);
    if (!bet?.legs.some((l) => l.facts?.box || l.facts?.min)) continue;
    const r = await editBet(bet, { legs: bare(bet).map(({ facts, ...l }) => ({ ...l, facts: { ...facts, box: undefined, says: undefined, fixed: undefined, min: undefined } })) });
    if (!r.ok) throw new Error(r.error);
    bets.push(r.bet);
  }
  return { bets: latest(bets), notes };
}

export async function markSeen(ids: string[]): Promise<ResultsAnswer> {
  const notes = (await listResultNotes()).filter((n) => ids.includes(n.id) && !n.seen).map(seenNote);
  await save(notes);
  return { bets: [], notes };
}
