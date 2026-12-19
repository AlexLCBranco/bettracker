import { NextResponse } from 'next/server';
import { isWinKey } from '@/lib/ladderReady';
import { setLadderDismissed } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

/** BT-138: dismisses a "Ladder ready" win, or takes that back. Body: { key, dismissed }. A page load reads them all with /api/units. */
export async function PUT(request: Request) {
  const body = (await request.json().catch(() => null)) as { key?: unknown; dismissed?: unknown } | null;
  if (!isWinKey(body?.key) || typeof body.dismissed !== 'boolean') return NextResponse.json({ error: 'Send { key, dismissed }' }, { status: 400 });
  await setLadderDismissed(body.key, body.dismissed);
  return NextResponse.json({ key: body.key, dismissed: body.dismissed });
}
