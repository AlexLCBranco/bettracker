import { NextResponse } from 'next/server';
import { isValidISODate } from '@/lib/dates';
import { plannedDay } from '@/lib/plannedDay';
import { nbaGameDay } from '@/lib/ramble';
import { readPlannedDay } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

/**
 * BT-171: GET /api/planned?date=YYYY-MM-DD: that day's planned picks and what became of each, as the betkit's
 * PlannedCard draws them. Read only, behind the password; the stamp is also the ETag, as on /api/cards. Nothing in
 * bettracker calls this (the gauntlet whiteboard does).
 */
export async function GET(request: Request) {
  const date = new URL(request.url).searchParams.get('date') ?? '';
  if (!isValidISODate(date)) return NextResponse.json({ error: 'date must be YYYY-MM-DD' }, { status: 400 });
  // the app's day where the owner is: the server's own clock is UTC
  const answer = plannedDay(date, nbaGameDay(new Date().toISOString(), ''), await readPlannedDay(date));
  const headers = { ETag: `"${answer.stamp}"`, 'Cache-Control': 'private, no-cache' };
  if (request.headers.get('if-none-match') === headers.ETag) return new NextResponse(null, { status: 304, headers });
  return NextResponse.json(answer, { headers });
}
