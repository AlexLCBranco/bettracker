import { NextResponse } from 'next/server';
import { MAX_BOXES } from '@/lib/results';
import { boxScores } from '@/lib/server/boxScores';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** BT-247: ?ids=<NBA game ids>: the box scores of finished games, by id; one that cannot be read yet is left out. They never change: with all of them there the browser keeps the answer. */
export async function GET(request: Request) {
  const ids = [...new Set((new URL(request.url).searchParams.get('ids') ?? '').split(','))];
  if (ids.length > MAX_BOXES || !ids.every((id) => /^\d{10}$/.test(id))) return NextResponse.json({ error: `Send ?ids= with 1 to ${MAX_BOXES} NBA game ids` }, { status: 400 });
  // BT-343: &again=1 looks for numbers corrected since they were read
  const again = new URL(request.url).searchParams.get('again') === '1';
  const boxes = await boxScores(ids, again);
  return NextResponse.json(boxes, { headers: { 'Cache-Control': !again && ids.every((id) => boxes[id]) ? 'private, max-age=2592000' : 'no-store' } });
}
