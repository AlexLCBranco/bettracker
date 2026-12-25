import { NextResponse } from 'next/server';
import { changeWatched } from '@/lib/server/db';
import { readWatchedChanges } from '@/lib/watched';

export const dynamic = 'force-dynamic';

/** BT-223: games marked watched (true) or not (false), or the mark taken off (null): { "2026-12-25|NYK vs SAS": true }. A page load reads them all with /api/units. */
export async function PUT(request: Request) {
  const changes = readWatchedChanges(await request.json().catch(() => null));
  if (!changes) return NextResponse.json({ error: 'Send { "<YYYY-MM-DD>|<game>": true, false or null }' }, { status: 400 });
  await changeWatched(changes);
  return NextResponse.json(changes);
}
