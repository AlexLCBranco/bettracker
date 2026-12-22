import { NextResponse } from 'next/server';
import { noteOf } from '@/lib/cardNotes';
import { SLOT_FIELD } from '@/lib/descriptions';
import { dutchTexts, readDutchPatch } from '@/lib/dutchNotes';
import { notePatch, readNoteSave } from '@/lib/noteSave';
import { dutchSplits, getBet, listDutchNotes, patchDutchNote } from '@/lib/server/db';
import { editBet } from '@/lib/server/editBet';

export const dynamic = 'force-dynamic';

const stale = (text: string) => NextResponse.json({ error: 'The note changed in BetTracker since: nothing was saved', note: noteOf(text) }, { status: 409 });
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
    const r = await editBet(bet, notePatch(v.value));
    return r.ok ? NextResponse.json({ note: noteOf(r.bet[field]) }) : bad(r.error);
  }
  if (!(await dutchSplits(of.id)).length) return bad('Dutch not found', 404);
  const now = dutchTexts((await listDutchNotes()).find((n) => n.dutchId === of.id))[field];
  if (noteOf(now).stamp !== stamp) return stale(now);
  const p = readDutchPatch({ dutchId: of.id, ...notePatch(v.value) });
  if (!p.ok) return bad(p.error);
  return NextResponse.json({ note: noteOf((await patchDutchNote(p.dutchId, p.patch))[field]) });
}
