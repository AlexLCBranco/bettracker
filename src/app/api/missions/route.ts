import { NextResponse } from 'next/server';
import { validateMission } from '@/lib/missions';
import { createMission, getMission, listMissions } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

// BT-76: missions (a bookmaker's task that pays a bonus)

export async function GET() {
  return NextResponse.json(await listMissions(), { headers: { 'Cache-Control': 'no-store' } });
}

/** Body: one mission. With `restore: { id, createdAt }` it puts back a deleted mission as it was (undo). */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const v = validateMission(body);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const r = body?.restore as { id?: unknown; createdAt?: unknown } | undefined;
  let restore: { id: string; createdAt: string } | undefined;
  if (r && typeof r.id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(r.id) && typeof r.createdAt === 'string' && !Number.isNaN(Date.parse(r.createdAt))) {
    if (await getMission(r.id)) return NextResponse.json({ error: 'That mission already exists' }, { status: 409 });
    restore = { id: r.id, createdAt: r.createdAt };
  }
  // a new mission is never claimed: only a restored one keeps its claim
  return NextResponse.json(await createMission(restore ? v.value : { ...v.value, claimEntryId: null }, restore), { status: 201 });
}
