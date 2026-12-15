import { NextResponse, type NextRequest } from 'next/server';
import { validatePicture } from '@/lib/pictures';
import { addPicture, listPictures } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

// BT-111: pictures in a bet's descriptions. The list never carries the pictures' bytes: each one is read at
// /api/pictures/<id>.

const ID = /^[A-Za-z0-9_-]{1,100}$/;

/** `?bet=a,b`: those bets' pictures; `?all=1`: every picture (the export). Without their bytes. */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  if (q.get('all') === '1') return NextResponse.json(await listPictures(null), { headers: { 'Cache-Control': 'no-store' } });
  const ids = (q.get('bet') ?? '').split(',').filter(Boolean);
  if (!ids.length || ids.length > 200 || !ids.every((id) => ID.test(id))) return NextResponse.json({ error: 'Name 1 to 200 bets' }, { status: 400 });
  return NextResponse.json(await listPictures(ids), { headers: { 'Cache-Control': 'no-store' } });
}

/** Body: { betId, slot, data (a WebP / PNG / JPEG data URL), width, height }, plus id / createdAt / position to put one back. */
export async function POST(request: Request) {
  const v = validatePicture(await request.json().catch(() => null));
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const saved = await addPicture(v.value);
  if (!saved) return NextResponse.json({ error: 'Bet not found' }, { status: 404 });
  return NextResponse.json(saved, { status: 201 });
}
