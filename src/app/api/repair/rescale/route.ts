import { NextResponse } from 'next/server';
import { listBets, restoreRescaled } from '@/lib/server/db';
import { planRestore, RESCALE_WRITE_AT } from '@/lib/repairRescale';

export const dynamic = 'force-dynamic';

/** One-time repair (2026-11-28): puts back the hypothetical bets the bad rescale cut to a third. The server works out
 * the amounts itself from what is stored; nothing comes from the request. */
export async function POST() {
  const plan = planRestore(await listBets());
  return NextResponse.json({ restored: await restoreRescaled(plan, RESCALE_WRITE_AT), planned: plan.length });
}
