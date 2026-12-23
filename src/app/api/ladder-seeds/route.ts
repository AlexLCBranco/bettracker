import { NextResponse } from 'next/server';
import { readSeed } from '@/lib/ladderSeed';
import { changeLadderSeeds, deleteLadderSeed, saveLadderSeed } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

/** Saves a ladder waiting for its first bet. A page load reads them all with /api/units. */
export async function PUT(request: Request) {
  const seed = readSeed(await request.json().catch(() => null));
  if (!seed) return NextResponse.json({ error: 'A ladder needs an amount above 0, its money, and a goal of 1 to 100 rungs or an amount above 0' }, { status: 400 });
  await saveLadderSeed(seed);
  return NextResponse.json(seed);
}

/** BT-180: joins waiting amounts, or puts money into a running ladder: { put: the ones as they are now, gone: ids }, all or none. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { put?: unknown; gone?: unknown } | null;
  const put = Array.isArray(body?.put) ? body.put.map(readSeed) : [];
  const gone: unknown[] = Array.isArray(body?.gone) ? body.gone : [];
  if (!put.length && !gone.length) return NextResponse.json({ error: 'Send { put, gone }' }, { status: 400 });
  const seeds = put.filter((s) => s != null);
  const ids = gone.filter((id): id is string => typeof id === 'string' && !!id);
  if (seeds.length < put.length || ids.length < gone.length) return NextResponse.json({ error: 'An amount could not be read: nothing was changed' }, { status: 400 });
  await changeLadderSeeds(seeds, ids);
  return NextResponse.json({ put: seeds, gone: ids });
}

/** Body: { id }. */
export async function DELETE(request: Request) {
  const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
  if (typeof body?.id !== 'string' || !body.id) return NextResponse.json({ error: 'Send { id }' }, { status: 400 });
  await deleteLadderSeed(body.id);
  return NextResponse.json({ id: body.id });
}
