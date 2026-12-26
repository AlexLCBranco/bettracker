import { NextResponse } from 'next/server';
import { getAppSettings, getLowestBets, getSameNames, getUnitSettings, getWatched, listLadderDismissed, listLadderSeeds, listPlannedBets, listSkippedBets, saveUnitSettings } from '@/lib/server/db';
import { listResultNotes } from '@/lib/server/results';
import { MONEY, type Money } from '@/lib/types';
import { readUnitSizes } from '@/lib/units';

export const dynamic = 'force-dynamic';

/**
 * BT-38: the unit size per money type, and which types were already offered "apply to older bets". With them the books'
 * lowest bets (BT-133) and the "Ladder ready" wins dismissed (BT-138) and the ladders waiting for their first bet, the planned bets (BT-142) and the skipped ones (BT-146), the Settings page's own (BT-174) and the names joined (BT-209) and the games watched (BT-223) and the results that came in by themselves (BT-246): every page load asks for this one anyway, so they
 * cost no request of their own.
 */
export async function GET() {
  const [units, lowestBets, ladderDismissed, ladderSeeds, plannedBets, skippedBets, appSettings, sameNames, watched, resultNotes] = await Promise.all([getUnitSettings(), getLowestBets(), listLadderDismissed(), listLadderSeeds(), listPlannedBets(), listSkippedBets(), getAppSettings(), getSameNames(), getWatched(), listResultNotes()]);
  return NextResponse.json({ ...units, lowestBets, ladderDismissed, ladderSeeds, plannedBets, skippedBets, appSettings, sameNames, watched, resultNotes }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PUT(request: Request) {
  const body = (await request.json().catch(() => null)) as { unitSizes?: unknown; offered?: unknown } | null;
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Body must be an object' }, { status: 400 });
  const raw = (body.unitSizes ?? {}) as Record<string, unknown>;
  for (const m of MONEY) {
    const v = raw[m];
    if (v != null && !(typeof v === 'number' && Number.isFinite(v) && v > 0)) return NextResponse.json({ error: 'A unit size must be above 0' }, { status: 400 });
  }
  const offered = Array.isArray(body.offered) ? (body.offered.filter((m) => MONEY.includes(m as Money)) as Money[]) : [];
  return NextResponse.json(await saveUnitSettings({ unitSizes: readUnitSizes(raw), offered }));
}
