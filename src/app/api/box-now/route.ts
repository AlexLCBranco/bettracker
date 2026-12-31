import { NextResponse } from 'next/server';
import { MAX_NOW } from '@/lib/hadCheck';
import { boxNow } from '@/lib/server/boxScores';

export const dynamic = 'force-dynamic';

/** BT-342: ?ids=<NBA game ids>: the box scores of games being played, as they stand; any other is left out. */
export async function GET(request: Request) {
  const ids = [...new Set((new URL(request.url).searchParams.get('ids') ?? '').split(','))];
  if (ids.length > MAX_NOW || !ids.every((id) => /^\d{10}$/.test(id))) return NextResponse.json({ error: `Send ?ids= with 1 to ${MAX_NOW} NBA game ids` }, { status: 400 });
  return NextResponse.json(await boxNow(ids), { headers: { 'Cache-Control': 'no-store' } });
}
