import { NextResponse } from 'next/server';
import type { RosterPlayer } from '@/lib/playerBio';
import { playersFile } from '@/lib/server/playersFile';

export const dynamic = 'force-dynamic';

/** BT-361: every NBA player with a team, his name and team only: which game a pick that names none is on. An empty list: the file could not be read. */
export async function GET() {
  const file = await playersFile();
  const players: RosterPlayer[] = file?.players.flatMap(({ name, team }) => (team ? [{ name, team }] : [{ name }])) ?? [];
  return NextResponse.json(players, { headers: { 'Cache-Control': file ? 'private, max-age=3600' : 'no-store' } });
}
