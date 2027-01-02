import { NextResponse } from 'next/server';
import { createBets, getUnitSettings, listBets } from '@/lib/server/db';
import type { BetInput } from '@/lib/types';
import { validateBet } from '@/lib/validate';
import { autoBankPatch } from '@/lib/autoBank';
import { madeLive } from '@/lib/onlyLive';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(await listBets(), { headers: { 'Cache-Control': 'no-store' } });
}

/** Body: one bet, or a list of bets to create together (all or none), e.g. the bets of a dutch. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as unknown;
  const many = Array.isArray(body);
  const raw = many ? body : [body];
  if (!raw.length || raw.length > 50) return NextResponse.json({ error: 'Send 1 to 50 bets' }, { status: 400 });
  const inputs: BetInput[] = [];
  for (const [i, b] of raw.entries()) {
    const v = validateBet(b);
    if (!v.ok) return NextResponse.json({ error: many ? `Bet ${i + 1}: ${v.error}` : v.error }, { status: 400 });
    // a new bet is never part of a split shot, whatever it was copied from
    delete v.value.splitFrom;
    // BT-264: nor was it in a cancelled ladder
    delete v.value.cancelled;
    // BT-380: nor put on a rollover later than it was made
    delete v.value.joinedAt;
    // BT-87: a bet logged already won, with the tick, is banked at once
    // BT-254: whatever made it, a bet on a later part of the game is live
    inputs.push(madeLive({ ...v.value, ...autoBankPatch(null, v.value) }));
  }
  // BT-212: a tie is only kept when both of its bets are made here (a bet copied from one has none)
  const ties = inputs.map((i) => i.pair);
  for (const i of inputs) if (i.pair && ties.filter((p) => p?.id === i.pair!.id).map((p) => p!.n).sort().join() !== '1,2') delete i.pair;
  // BT-38: a new bet keeps the unit size of its money type in force now
  const { unitSizes } = await getUnitSettings();
  for (const i of inputs) if (i.unitSize == null) i.unitSize = unitSizes[i.money];
  const created = await createBets(inputs);
  return NextResponse.json(many ? created : created[0], { status: 201 });
}
