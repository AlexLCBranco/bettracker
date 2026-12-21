import { NextResponse } from 'next/server';
import { deleteSkippedBet, saveSkippedBet } from '@/lib/server/db';
import { checkSkipped } from '@/lib/skippedBets';

export const dynamic = 'force-dynamic';

/** BT-146: saves a skipped bet (new or changed). A page load reads them all with /api/units. */
export async function PUT(request: Request) {
  const skipped = checkSkipped(await request.json().catch(() => null));
  if (!skipped.ok) return NextResponse.json({ error: skipped.error }, { status: 400 });
  await saveSkippedBet(skipped.value);
  return NextResponse.json(skipped.value);
}

/** Body: { id }. */
export async function DELETE(request: Request) {
  const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
  if (typeof body?.id !== 'string' || !body.id) return NextResponse.json({ error: 'Send { id }' }, { status: 400 });
  await deleteSkippedBet(body.id);
  return NextResponse.json({ id: body.id });
}
