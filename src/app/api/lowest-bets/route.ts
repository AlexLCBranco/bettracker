import { NextResponse } from 'next/server';
import { bookKey } from '@/lib/ppSize';
import { getLowestBets, saveLowestBet } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

/** BT-133: the lowest bet of each book he set one for: { "<book key>": 1 }. Any other book: 0.50. A page load reads them with /api/units; this is for after an import or a failed save. */
export async function GET() {
  return NextResponse.json(await getLowestBets(), { headers: { 'Cache-Control': 'no-store' } });
}

/** Body: { book, amount }: one book's lowest bet. Answers with all of them. */
export async function PUT(request: Request) {
  const body = (await request.json().catch(() => null)) as { book?: unknown; amount?: unknown } | null;
  if (typeof body?.book !== 'string' || !bookKey(body.book)) return NextResponse.json({ error: 'The book is missing' }, { status: 400 });
  if (typeof body.amount !== 'number' || !(Math.round(body.amount * 100) > 0)) return NextResponse.json({ error: 'The lowest bet must be above 0' }, { status: 400 });
  return NextResponse.json(await saveLowestBet(body.book, body.amount));
}
