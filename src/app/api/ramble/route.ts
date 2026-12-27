import { NextResponse } from 'next/server';
import { isValidISODate } from '@/lib/dates';
import { rambleLadders } from '@/lib/ladderCard';
import { rambleDay } from '@/lib/ramble';
import { RAMBLE_HEADER, rambleKeyOk } from '@/lib/rambleKey';
import { readDay, readLadders } from '@/lib/server/db';
import { nbaSchedule } from '@/lib/server/nbaSchedule';

export const dynamic = 'force-dynamic';

/**
 * BT-105: GET /api/ramble?date=YYYY-MM-DD: the day's games that have a bet and their bets, plus the day's other NBA
 * games (BT-113, from the schedule the server keeps for a day: no request of its own), for SelfChat's Bets chat
 * (selfchat SC-39); BT-263: and in `ladders` the ladders alive and the ones that ended that day (SC-60). Opened by the X-Ramble-Key header only (src/lib/rambleKey.ts; the proxy checks it first, this
 * checks it again). No stakes, money, book or notes in the answer.
 */
export async function GET(request: Request) {
  if (!rambleKeyOk(request.headers.get(RAMBLE_HEADER), { RAMBLE_KEY: process.env.RAMBLE_KEY, APP_PASSWORD: process.env.APP_PASSWORD })) return NextResponse.json({ error: 'Wrong or missing ramble key' }, { status: 401 });
  const date = new URL(request.url).searchParams.get('date') ?? '';
  if (!isValidISODate(date)) return NextResponse.json({ error: 'date must be YYYY-MM-DD' }, { status: 400 });
  const [{ bets, dutchNotes, names }, schedule, ladders] = await Promise.all([readDay(date), nbaSchedule(), readLadders()]);
  return NextResponse.json({ ...rambleDay(date, { bets, dutchNotes, names, schedule }), ladders: rambleLadders(date, ladders) }, { headers: { 'Cache-Control': 'no-store' } });
}
