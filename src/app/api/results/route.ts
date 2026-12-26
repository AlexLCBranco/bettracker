import { NextResponse } from 'next/server';
import { readNote, type ResultNote } from '@/lib/results';
import { applyNotes, markSeen, undoNotes } from '@/lib/server/results';

export const dynamic = 'force-dynamic';

const MAX = 500;
const idsIn = (v: unknown): string[] | null => (Array.isArray(v) && v.length > 0 && v.length <= MAX && v.every((x) => typeof x === 'string') ? v : null);

/**
 * BT-246: results that came in by themselves (src/lib/results.ts): { notes } fills, settles and corrects their bets. The
 * answer: every bet it changed, and the notes kept. A page load reads the notes with /api/units.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { notes?: unknown } | null;
  const sent = Array.isArray(body?.notes) && body.notes.length <= MAX ? body.notes : [];
  const notes = sent.map(readNote).filter((n): n is ResultNote => !!n);
  if (!sent.length || notes.length !== sent.length) return NextResponse.json({ error: 'Send { notes }' }, { status: 400 });
  return NextResponse.json(await applyNotes(notes));
}

/** { undo: ids } puts their bets back; { seen: ids } takes them off the notice. */
export async function PUT(request: Request) {
  const body = (await request.json().catch(() => null)) as { undo?: unknown; seen?: unknown } | null;
  const [undo, seen] = [idsIn(body?.undo), idsIn(body?.seen)];
  if (undo) return NextResponse.json(await undoNotes(undo));
  if (seen) return NextResponse.json(await markSeen(seen));
  return NextResponse.json({ error: 'Send { undo: [ids] } or { seen: [ids] }' }, { status: 400 });
}
