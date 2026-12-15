import { NextResponse, type NextRequest } from 'next/server';
import { deletePicture, pictureBytes } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

/** BT-111: one picture's bytes. An id is never reused and a picture never changes, so the browser keeps it. */
export async function GET(_request: NextRequest, ctx: RouteContext<'/api/pictures/[id]'>) {
  const { id } = await ctx.params;
  const p = await pictureBytes(id);
  if (!p) return NextResponse.json({ error: 'Picture not found' }, { status: 404 });
  return new NextResponse(Buffer.from(p.bytes), { headers: { 'Content-Type': p.mime, 'Cache-Control': 'private, max-age=31536000, immutable' } });
}

export async function DELETE(_request: NextRequest, ctx: RouteContext<'/api/pictures/[id]'>) {
  const { id } = await ctx.params;
  if (!(await deletePicture(id))) return NextResponse.json({ error: 'Picture not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
