import { NextResponse } from 'next/server';
import { listLadders, oneLadder } from '@/lib/ladderCard';
import { readLadders } from '@/lib/server/db';
import { nbaSchedule } from '@/lib/server/nbaSchedule';

export const dynamic = 'force-dynamic';

/**
 * BT-147: GET /api/ladders: the open ladders, to pick one, and (BT-202) the newest 50 finished ones in `finished`;
 * `?q=<words>`: the ones with those words in their name or picks, however old; GET /api/ladders?id=<id>: that ladder, playing or over, as
 * the betkit's LadderCard draws it (404 when there is none by that id). Read only, behind the password; the stamp is
 * also the ETag, as on /api/cards. One ladder's legs link to their game's board (BT-170), found in the NBA schedule the
 * server keeps for a day. Nothing in bettracker calls this (the gauntlet whiteboard does).
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const id = params.get('id');
  const [input, schedule] = await Promise.all([readLadders(), id == null ? undefined : nbaSchedule()]);
  const answer = id == null ? listLadders(input, params.get('q') ?? '') : oneLadder(id, { ...input, schedule });
  if (!answer) return NextResponse.json({ error: 'This ladder is not in bettracker any more' }, { status: 404 });
  const headers = { ETag: `"${answer.stamp}"`, 'Cache-Control': 'private, no-cache' };
  if (request.headers.get('if-none-match') === headers.ETag) return new NextResponse(null, { status: 304, headers });
  return NextResponse.json(answer, { headers });
}
