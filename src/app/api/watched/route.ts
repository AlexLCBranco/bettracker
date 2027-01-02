import { NextResponse } from 'next/server';
import { isValidISODate } from '@/lib/dates';
import { changeWatched, getWatched } from '@/lib/server/db';
import { nbaSchedule } from '@/lib/server/nbaSchedule';
import { readWatchedChanges } from '@/lib/watched';
import { readDates, WATCHED_API, watchedDay, type WatchedDays } from '@/lib/watchedDay';

export const dynamic = 'force-dynamic';

/**
 * BT-372: GET /api/watched?date=YYYY-MM-DD: that day's games, each watched (true), not (false) or not said (null), for the
 * whiteboard's Slate, behind the password like /api/cards. Nothing in bettracker calls it.
 * BT-377: ?dates=YYYY-MM-DD,YYYY-MM-DD (20 at most) gives { api, days }, each day as ?date= gives it.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const several = params.get('dates');
  if (several !== null) {
    const asked = readDates(several);
    if ('error' in asked) return NextResponse.json(asked, { status: 400 });
    const [schedule, watched] = await Promise.all([nbaSchedule(), getWatched()]);
    const answer: WatchedDays = { api: WATCHED_API, days: asked.dates.map((d) => watchedDay(d, schedule, watched)) };
    return NextResponse.json(answer, { headers: { 'Cache-Control': 'no-store' } });
  }
  const date = params.get('date') ?? '';
  if (!isValidISODate(date)) return NextResponse.json({ error: 'date must be YYYY-MM-DD' }, { status: 400 });
  const [schedule, watched] = await Promise.all([nbaSchedule(), getWatched()]);
  return NextResponse.json(watchedDay(date, schedule, watched), { headers: { 'Cache-Control': 'no-store' } });
}

/**
 * BT-223: games marked watched (true) or not (false), or the mark taken off (null): { "2026-12-25|NYK vs SAS": true }. A page load
 * reads them all with /api/units. BT-372: the Slate sends its changes here too, with the keys the GET gave; the newest change wins.
 */
export async function PUT(request: Request) {
  const changes = readWatchedChanges(await request.json().catch(() => null));
  if (!changes) return NextResponse.json({ error: 'Send { "<YYYY-MM-DD>|<game>": true, false or null }' }, { status: 400 });
  await changeWatched(changes);
  return NextResponse.json(changes);
}
