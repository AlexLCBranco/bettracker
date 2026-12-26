import { NextResponse } from 'next/server';
import { nbaSchedule } from '@/lib/server/nbaSchedule';

export const dynamic = 'force-dynamic';

const MAX_AGE = 6 * 60 * 60;
/** calendarkit's snapshot, with last night's scores, is there by about this time of day (UTC). */
const NEW_SCORES_HOUR = 18;

/** BT-246: kept for six hours, but never past the next snapshot. */
const maxAge = (now = new Date()) => {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + (now.getUTCHours() < NEW_SCORES_HOUR ? 0 : 1), NEW_SCORES_HOUR);
  return Math.min(MAX_AGE, Math.max(60, Math.round((next - now.getTime()) / 1000)));
};

/** BT-74: the NBA schedule cut down to teams and games (id, date, away, home). The browser keeps it for up to six hours. */
export async function GET() {
  const data = await nbaSchedule();
  return NextResponse.json(data, { headers: { 'Cache-Control': data.games.length ? `private, max-age=${maxAge()}` : 'no-store' } });
}
