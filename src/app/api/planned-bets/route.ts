import { NextResponse } from 'next/server';
import { readPlanEnd, readPlannedBet } from '@/lib/plannedBets';
import { deletePlannedBet, savePlannedBet } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

/** BT-142: saves a planned bet (new or changed). A page load reads them all with /api/units. */
export async function PUT(request: Request) {
  const planned = readPlannedBet(await request.json().catch(() => null));
  if (!planned) return NextResponse.json({ error: 'A planned bet needs an id and a pick' }, { status: 400 });
  await savePlannedBet(planned);
  return NextResponse.json(planned);
}

/** Body: { id }, with `bet` or `skip` (an id) when it was placed or skipped (BT-171). */
export async function DELETE(request: Request) {
  const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
  if (typeof body?.id !== 'string' || !body.id) return NextResponse.json({ error: 'Send { id }' }, { status: 400 });
  await deletePlannedBet(body.id, readPlanEnd(body));
  return NextResponse.json({ id: body.id });
}
