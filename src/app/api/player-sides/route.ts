import { NextResponse } from 'next/server';
import { sidesIn } from '@/lib/backToBack';
import { MAX_BOXES } from '@/lib/results';
import { boxScores } from '@/lib/server/boxScores';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** BT-331: ?ids=<NBA game ids>: who was on which side in these finished games, from their box scores (src/app/api/box-scores): only the names, so a season of games stays small. */
export async function GET(request: Request) {
  const ids = [...new Set((new URL(request.url).searchParams.get('ids') ?? '').split(','))];
  if (ids.length > MAX_BOXES || !ids.every((id) => /^\d{10}$/.test(id))) return NextResponse.json({ error: `Send ?ids= with 1 to ${MAX_BOXES} NBA game ids` }, { status: 400 });
  const boxes = await boxScores(ids);
  return NextResponse.json(Object.fromEntries(Object.entries(boxes).map(([id, box]) => [id, sidesIn(box)])), { headers: { 'Cache-Control': ids.every((id) => boxes[id]) ? 'private, max-age=2592000' : 'no-store' } });
}
