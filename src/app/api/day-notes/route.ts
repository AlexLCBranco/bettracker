import { NextResponse } from 'next/server';
import { readDayNote } from '@/lib/dayNotes';
import { listDayNotes, saveDayNote } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

// BT-93: one note per day.

export async function GET() {
  return NextResponse.json(await listDayNotes(), { headers: { 'Cache-Control': 'no-store' } });
}

/** Body: { date: "YYYY-MM-DD", text }. Empty text removes the day's note. */
export async function PUT(request: Request) {
  const v = readDayNote(await request.json().catch(() => null));
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  return NextResponse.json(await saveDayNote(v.value.date, v.value.text));
}
