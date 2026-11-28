import { NextResponse } from 'next/server';
import { getUnitSettings, rescaleUnits } from '@/lib/server/db';
import type { Money } from '@/lib/types';
import { RESCALABLE } from '@/lib/units';

export const dynamic = 'force-dynamic';

/**
 * Rescale (2026-11-28): the bets of a money type follow its current unit size, each keeping its units. `from` is what
 * 1u was for bets with no unit size (and the bankroll entries). Hypothetical money only.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { money?: unknown; from?: unknown } | null;
  const money = body?.money as Money;
  if (!RESCALABLE.includes(money)) return NextResponse.json({ error: 'Only hypothetical bets can be rescaled' }, { status: 400 });
  const from = body?.from;
  if (!(typeof from === 'number' && Number.isFinite(from) && from > 0)) return NextResponse.json({ error: 'The old unit size must be above 0' }, { status: 400 });
  const to = (await getUnitSettings()).unitSizes[money];
  if (!to) return NextResponse.json({ error: 'Set a unit size first' }, { status: 400 });
  return NextResponse.json({ updated: await rescaleUnits(money, from, to) });
}
