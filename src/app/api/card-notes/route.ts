import { NextResponse } from 'next/server';
import { noteOf } from '@/lib/cardNotes';
import { SLOT_FIELD } from '@/lib/descriptions';
import { dutchTexts, readDutchPatch } from '@/lib/dutchNotes';
import { notePatch, readNoteSave } from '@/lib/noteSave';
import { withLadderWins } from '@/lib/ladderMoney';
import { dutchSplits, getBet, listDutchNotes, patchDutchNote, readDay } from '@/lib/server/db';
import { editBet } from '@/lib/server/editBet';
import { twinsOf } from '@/lib/twice';
import type { Bet } from '@/lib/types';

export const dynamic = 'force-dynamic';

const stale = (text: string) => NextResponse.json({ error: 'The note changed in BetTracker since: nothing was saved', note: noteOf(text) }, { status: 409 });
/** BT-212: the twin of a card that is two identical bets, as they are before the note is saved: it gets the note too. */
async function twinNow(b: Bet): Promise<Bet | null> {
  if (!b.pair) return null;
  const day = await readDay(b.gameDate || b.placedDate);
  return twinsOf(b, withLadderWins(day.bets, day.ladderSeeds), day.dutchNotes)?.get(b.id) ?? null;
}
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * BT-159: PUT /api/card-notes { of: { kind, id }, slot: "pre" | "post", text, stamp }: a note written on the gauntlet's
 * game board, behind the password like every change. Saved as the app saves it: a bet's edit, or the dutch's notes.
 * Answers { note: { text, stamp } } as stored; 409 with the note as it is now when it is not the one `stamp` was of.
 */
export async function PUT(request: Request) {
  const v = readNoteSave(await request.json().catch(() => null));
  if (!v.ok) return bad(v.error);
  const { of, slot, stamp } = v.value;
  const field = SLOT_FIELD[slot];
  if (of.kind === 'bet') {
    const bet = await getBet(of.id);
    if (!bet) return bad('Bet not found', 404);
    if (noteOf(bet[field]).stamp !== stamp) return stale(bet[field]);
    const twin = await twinNow(bet);
    const r = await editBet(bet, notePatch(v.value));
    const other = r.ok && twin ? await getBet(twin.id) : null;
    if (other) await editBet(other, notePatch(v.value));
    return r.ok ? NextResponse.json({ note: noteOf(r.bet[field]) }) : bad(r.error);
  }
  const splits = await dutchSplits(of.id);
  if (!splits.length) return bad('Dutch not found', 404);
  const now = dutchTexts((await listDutchNotes()).find((n) => n.dutchId === of.id))[field];
  if (noteOf(now).stamp !== stamp) return stale(now);
  const p = readDutchPatch({ dutchId: of.id, ...notePatch(v.value) });
  if (!p.ok) return bad(p.error);
  const twin = await twinNow(splits[0]!);
  const saved = await patchDutchNote(p.dutchId, p.patch);
  if (twin?.dutchId) await patchDutchNote(twin.dutchId, p.patch);
  return NextResponse.json({ note: noteOf(saved[field]) });
}
