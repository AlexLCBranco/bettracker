import { NextResponse, type NextRequest } from 'next/server';
import { validateMission } from '@/lib/missions';
import { deleteMission, getMission, updateMission } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

/** Partial update: the given fields are merged into the mission, then the whole mission is validated again. */
export async function PATCH(request: NextRequest, ctx: RouteContext<'/api/missions/[id]'>) {
  const { id } = await ctx.params;
  const existing = await getMission(id);
  if (!existing) return NextResponse.json({ error: 'Mission not found' }, { status: 404 });
  const patch = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!patch || typeof patch !== 'object') return NextResponse.json({ error: 'Body must be an object' }, { status: 400 });
  const v = validateMission({ ...existing, ...patch });
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  return NextResponse.json(await updateMission(existing, v.value));
}

/** Deletes the mission only: a reward already claimed stays in the bankroll. */
export async function DELETE(_request: NextRequest, ctx: RouteContext<'/api/missions/[id]'>) {
  const { id } = await ctx.params;
  if (!(await deleteMission(id))) return NextResponse.json({ error: 'Mission not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
