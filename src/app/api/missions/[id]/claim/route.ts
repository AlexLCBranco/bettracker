import { NextResponse, type NextRequest } from 'next/server';
import { validateEntry } from '@/lib/bankroll';
import { isValidISODate } from '@/lib/dates';
import { claimEntry, missionProgress, ownDeposits, rewardOf } from '@/lib/missions';
import { atCurrentUnit } from '@/lib/units';
import { claimMission, getMission, getUnitSettings, listBets, listEntries, listMissions, unclaimMission } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

/**
 * BT-76: claims a done mission. Body: { date } (the owner's local "today": the server has no local date). Inserts the
 * reward into the bankroll as the mission's money type, once: a second claim is refused (409).
 */
export async function POST(request: NextRequest, ctx: RouteContext<'/api/missions/[id]/claim'>) {
  const { id } = await ctx.params;
  const mission = await getMission(id);
  if (!mission) return NextResponse.json({ error: 'Mission not found' }, { status: 404 });
  const body = (await request.json().catch(() => null)) as { date?: unknown } | null;
  const date = typeof body?.date === 'string' ? body.date : '';
  if (!isValidISODate(date)) return NextResponse.json({ error: 'Date must be a valid date' }, { status: 400 });
  if (mission.claimEntryId) return NextResponse.json({ error: 'This mission is already claimed' }, { status: 409 });
  const onDeposit = mission.targetKind === 'deposit';
  const deposits = onDeposit ? ownDeposits(await listEntries(), await listMissions()) : [];
  // BT-312: H$ at today's 1u, as the card shows it
  const { unitSizes } = await getUnitSettings();
  const bets = onDeposit ? [] : (await listBets()).map((b) => atCurrentUnit(b, unitSizes.hypothetical));
  const progress = missionProgress(mission, bets, date, deposits);
  if (progress.state !== 'done') return NextResponse.json({ error: progress.back ? 'There is nothing to claim' : 'The target is not met yet' }, { status: 400 });
  const reward = validateEntry(claimEntry({ ...mission, rewardAmount: rewardOf(mission, progress) }, date));
  if (!reward.ok) return NextResponse.json({ error: reward.error }, { status: 400 });
  const done = await claimMission(id, reward.value);
  if (!done) return NextResponse.json({ error: 'This mission is already claimed' }, { status: 409 });
  return NextResponse.json(done, { status: 201 });
}

/** Undoes the claim: the reward's entry leaves the bankroll, the mission is done (not claimed) again. */
export async function DELETE(_request: NextRequest, ctx: RouteContext<'/api/missions/[id]/claim'>) {
  const { id } = await ctx.params;
  const mission = await getMission(id);
  if (!mission) return NextResponse.json({ error: 'Mission not found' }, { status: 404 });
  const entryId = await unclaimMission(mission);
  return NextResponse.json({ mission: (await getMission(id)) ?? { ...mission, claimEntryId: null }, entryId });
}
