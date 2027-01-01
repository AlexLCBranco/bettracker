import { NextResponse } from 'next/server';
import { nbaPlayers } from '@/lib/server/nbaPlayers';
import { nbaSchedule } from '@/lib/server/nbaSchedule';

export const dynamic = 'force-dynamic';

const MAX_AGE = 6 * 60 * 60;
/** Without the players (their file did not answer): asked again sooner. */
const NO_PLAYERS_AGE = 10 * 60;
/** calendarkit's snapshot, with last night's scores, is there by about this time of day (UTC). */
const NEW_SCORES_HOUR = 18;

/** BT-246: kept for six hours, but never past the next snapshot. */
const maxAge = (now = new Date()) => {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + (now.getUTCHours() < NEW_SCORES_HOUR ? 0 : 1), NEW_SCORES_HOUR);
  return Math.min(MAX_AGE, Math.max(60, Math.round((next - now.getTime()) / 1000)));
};

/** BT-74: the NBA schedule cut down to teams and games (id, date, away, home), and (BT-373) the players with their NBA ids, for the databallr links: no request of their own. The browser keeps it for up to six hours. */
export async function GET() {
  const [data, players] = await Promise.all([nbaSchedule(), nbaPlayers()]);
  return NextResponse.json({ ...data, players }, { headers: { 'Cache-Control': data.games.length ? `private, max-age=${players.length ? maxAge() : Math.min(NO_PLAYERS_AGE, maxAge())}` : 'no-store' } });
}
