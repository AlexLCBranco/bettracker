import { NextResponse } from 'next/server';
import { readDutchPatch } from '@/lib/dutchNotes';
import { deleteDutchNote, listDutchNotes, patchDutchNote } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

// BT-73: what belongs to a dutch as a whole: its own label and Pre / Live / Post notes, by dutch id.

export async function GET() {
  return NextResponse.json(await listDutchNotes(), { headers: { 'Cache-Control': 'no-store' } });
}

/** Body: { dutchId, label?, preAnalysis?, liveAnalysis?, postAnalysis? }: only the fields named are changed. */
export async function PUT(request: Request) {
  const p = readDutchPatch(await request.json().catch(() => null));
  if (!p.ok) return NextResponse.json({ error: p.error }, { status: 400 });
  return NextResponse.json(await patchDutchNote(p.dutchId, p.patch));
}

/** Body: { dutchId }. */
export async function DELETE(request: Request) {
  const body = (await request.json().catch(() => null)) as { dutchId?: unknown } | null;
  if (!body || typeof body.dutchId !== 'string') return NextResponse.json({ error: 'Body must be { dutchId }' }, { status: 400 });
  return NextResponse.json({ ok: await deleteDutchNote(body.dutchId) });
}
