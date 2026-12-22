import { NextResponse } from 'next/server';
import { oneLadder, openLadders } from '@/lib/ladderCard';
import { readLadders } from '@/lib/server/db';
import { nbaSchedule } from '@/lib/server/nbaSchedule';

export const dynamic = 'force-dynamic';

/**
 * BT-147: GET /api/ladders: the open ladders, to pick one; GET /api/ladders?id=<id>: that ladder, playing or over, as
 * the betkit's LadderCard draws it (404 when there is none by that id). Read only, behind the password; the stamp is
 * also the ETag, as on /api/cards. One ladder's legs link to their game's board (BT-170), found in the NBA schedule the
 * server keeps for a day. Nothing in bettracker calls this (the gauntlet whiteboard does).
 */
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get('id');
  const [input, schedule] = await Promise.all([readLadders(), id == null ? undefined : nbaSchedule()]);
  const answer = id == null ? openLadders(input) : oneLadder(id, { ...input, schedule });
  if (!answer) return NextResponse.json({ error: 'This ladder is not in bettracker any more' }, { status: 404 });
  const headers = { ETag: `"${answer.stamp}"`, 'Cache-Control': 'private, no-cache' };
  if (request.headers.get('if-none-match') === headers.ETag) return new NextResponse(null, { status: 304, headers });
  return NextResponse.json(answer, { headers });
}
