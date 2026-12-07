import { NextResponse } from 'next/server';
import { nbaSchedule } from '@/lib/server/nbaSchedule';

export const dynamic = 'force-dynamic';

/** BT-74: the NBA schedule cut down to teams and games (id, date, away, home). The browser keeps it for six hours. */
export async function GET() {
  const data = await nbaSchedule();
  return NextResponse.json(data, { headers: { 'Cache-Control': data.games.length ? 'private, max-age=21600' : 'no-store' } });
}
