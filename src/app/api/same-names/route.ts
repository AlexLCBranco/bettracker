import { NextResponse } from 'next/server';
import { readChanges } from '@/lib/sameNames';
import { changeSameNames } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

/** BT-209: names joined, or on their own again (null): { "nba|wemby": "nba|wembanyama" }; the others stay. A page load reads them all with /api/units. */
export async function PUT(request: Request) {
  const changes = readChanges(await request.json().catch(() => null));
  if (!changes) return NextResponse.json({ error: 'Send { "<sport>|<name>": "<sport>|<name>" or null }, one sport on both sides' }, { status: 400 });
  return NextResponse.json(await changeSameNames(changes));
}
