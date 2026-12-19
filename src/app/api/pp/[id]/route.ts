import { NextResponse, type NextRequest } from 'next/server';
import { validateBatch } from '@/lib/pp';
import { deleteBatch, getBatch, saveBatch, StaleBatchError } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

/**
 * Replaces the batch as a whole (fields, tiers, legs, tickets). With `expect` (the `updatedAt` it was made from, BT-130)
 * a batch that changed since is left as it is: 409.
 */
export async function PUT(request: NextRequest, ctx: RouteContext<'/api/pp/[id]'>) {
  const { id } = await ctx.params;
  if (!(await getBatch(id))) return NextResponse.json({ error: 'Batch not found' }, { status: 404 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const v = validateBatch(body);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  try {
    return NextResponse.json(await saveBatch(v.value, id, undefined, typeof body?.expect === 'string' ? body.expect : undefined));
  } catch (e) {
    if (e instanceof StaleBatchError) return NextResponse.json({ error: e.message }, { status: 409 });
    throw e;
  }
}

export async function DELETE(_request: NextRequest, ctx: RouteContext<'/api/pp/[id]'>) {
  const { id } = await ctx.params;
  if (!(await deleteBatch(id))) return NextResponse.json({ error: 'Batch not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
