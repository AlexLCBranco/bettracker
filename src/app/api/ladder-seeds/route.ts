import { NextResponse } from 'next/server';
import { readSeed } from '@/lib/ladderSeed';
import { deleteLadderSeed, saveLadderSeed } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

/** Saves a ladder waiting for its first bet. A page load reads them all with /api/units. */
export async function PUT(request: Request) {
  const seed = readSeed(await request.json().catch(() => null));
  if (!seed) return NextResponse.json({ error: 'A ladder needs an amount above 0, its money, and a goal of 1 to 100 rungs or an amount above 0' }, { status: 400 });
  await saveLadderSeed(seed);
  return NextResponse.json(seed);
}

/** Body: { id }. */
export async function DELETE(request: Request) {
  const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
  if (typeof body?.id !== 'string' || !body.id) return NextResponse.json({ error: 'Send { id }' }, { status: 400 });
  await deleteLadderSeed(body.id);
  return NextResponse.json({ id: body.id });
}
