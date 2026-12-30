import { NextResponse } from 'next/server';
import { findBio } from '@/lib/playerBio';
import { playersFile } from '@/lib/server/playersFile';

export const dynamic = 'force-dynamic';

const MAX_NAMES = 50;

/** BT-318: ?name=<one of his names>, repeated: the one NBA player they are, with the season the file is of; `player` null when that is not sure. */
export async function GET(request: Request) {
  const names = new URL(request.url).searchParams.getAll('name').filter((n) => n.trim());
  if (!names.length || names.length > MAX_NAMES || names.some((n) => n.length > 200)) return NextResponse.json({ error: `Send ?name= 1 to ${MAX_NAMES} times` }, { status: 400 });
  const file = await playersFile();
  return NextResponse.json({ player: file && findBio(file.players, names), season: file?.season ?? '' }, { headers: { 'Cache-Control': file ? 'private, max-age=3600' : 'no-store' } });
}
