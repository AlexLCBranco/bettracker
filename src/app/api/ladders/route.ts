import { NextResponse } from 'next/server';
import { asksRoster, gameFinder } from '@/lib/gameLegs';
import { listLadders, oneLadder } from '@/lib/ladderCard';
import { plannedOf } from '@/lib/ladderPlan';
import { readLadders, readPastGames } from '@/lib/server/db';
import { footballFinder } from '@/lib/server/footballSnapshot';
import { nbaSchedule } from '@/lib/server/nbaSchedule';
import { playersFile } from '@/lib/server/playersFile';
import { isFootball } from '@/lib/tidy';

export const dynamic = 'force-dynamic';

/**
 * BT-147: GET /api/ladders: the open ladders, to pick one, and (BT-202) the newest 50 finished ones in `finished`;
 * `?q=<words>`: the ones with those words in their name or picks, however old; GET /api/ladders?id=<id>: that ladder, playing or over, as
 * the betkit's LadderCard draws it (404 when there is none by that id). Read only, behind the password; the stamp is
 * also the ETag, as on /api/cards. One ladder's legs link to their game's board (BT-170), found in the NBA schedule the
 * server keeps for a day, or in footykit's matches (BT-279); BT-245: it also has all its board on the whiteboard shows: rungs with bets, legs, games and
 * notes, planned picks, skipped bets, and `chat` (BT-263), its messages in SelfChat. Nothing in bettracker calls this (the gauntlet whiteboard does).
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const id = params.get('id');
  const [input, schedule] = await Promise.all([readLadders(), id == null ? undefined : nbaSchedule()]);
  const football = id != null && input.bets.some((b) => b.rolloverId === id && b.legs.some((l) => isFootball(l.sport))) ? await footballFinder() : undefined;
  const picks = id == null ? [] : plannedOf(input.bets.filter((b) => b.rolloverId === id));
  const days = picks.flatMap((p) => p.date || []);
  let past = days.length ? await readPastGames(days[0]!) : undefined;
  if (past && asksRoster(picks, past, gameFinder(schedule))) past = { ...past, roster: (await playersFile())?.players };
  const answer = id == null ? listLadders(input, params.get('q') ?? '') : oneLadder(id, { ...input, schedule, football, past });
  if (!answer) return NextResponse.json({ error: 'This ladder is not in bettracker any more' }, { status: 404 });
  const headers = { ETag: `"${answer.stamp}"`, 'Cache-Control': 'private, no-cache' };
  if (request.headers.get('if-none-match') === headers.ETag) return new NextResponse(null, { status: 304, headers });
  return NextResponse.json(answer, { headers });
}
