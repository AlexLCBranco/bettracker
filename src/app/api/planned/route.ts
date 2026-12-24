import { NextResponse } from 'next/server';
import { isValidISODate } from '@/lib/dates';
import { readHeldSave, readNewPick } from '@/lib/angle';
import { pickAnswer, plannedDay } from '@/lib/plannedDay';
import { nbaGameDay } from '@/lib/ramble';
import { listSkippedBets, readPick, readPlannedDay, savePlannedBet, setHeld } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

/**
 * BT-171: GET /api/planned?date=YYYY-MM-DD: that day's planned picks and what became of each, as the betkit's
 * PlannedCard draws them. Read only, behind the password; the stamp is also the ETag, as on /api/cards. Nothing in
 * bettracker calls this (the gauntlet whiteboard does).
 * BT-183: GET /api/planned?pick=<id>: that one pick and the bets placed from it, with their result; 404 when nothing is left of it.
 */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  // the app's day where the owner is: the server's own clock is UTC
  const today = nbaGameDay(new Date().toISOString(), '');
  const id = query.get('pick');
  if (id != null) {
    const pick = await readPick(id);
    const skip = pick.left?.skip;
    const one = pickAnswer(id, today, { ...pick, skipped: !!skip && (await listSkippedBets()).some((x) => x.id === skip) });
    return one ? NextResponse.json(one, { headers: { 'Cache-Control': 'private, no-cache' } }) : NextResponse.json({ error: 'Pick not found' }, { status: 404 });
  }
  const date = query.get('date') ?? '';
  if (!isValidISODate(date)) return NextResponse.json({ error: 'date must be YYYY-MM-DD' }, { status: 400 });
  const answer = plannedDay(date, today, await readPlannedDay(date));
  const headers = { ETag: `"${answer.stamp}"`, 'Cache-Control': 'private, no-cache' };
  if (request.headers.get('if-none-match') === headers.ETag) return new NextResponse(null, { status: 304, headers });
  return NextResponse.json(answer, { headers });
}

/**
 * BT-183: POST /api/planned { date, selection, odds?, game?, reason?, choice?, confidence?, board? }: puts one pick from
 * the whiteboard's Angle card on the plan, behind the password like every change. Answers { id }, 201. "Both" is two
 * requests, one per pick.
 */
export async function POST(request: Request) {
  const v = readNewPick(await request.json().catch(() => null));
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const id = crypto.randomUUID();
  await savePlannedBet({ ...v.value, id, createdAt: new Date().toISOString() });
  return NextResponse.json({ id }, { status: 201 });
}

/**
 * BT-184: PUT /api/planned { picks: [id, …], held: true | false | null }: the answer to "Did the reason hold?" on every
 * bet that carries the angle of one of these picks, all of them at once; null clears it. Answers { held, bets: [id, …] },
 * the bets that have it now (none when no pick was placed).
 */
export async function PUT(request: Request) {
  const v = readHeldSave(await request.json().catch(() => null));
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const { picks, held } = v.value;
  return NextResponse.json({ held, bets: await setHeld(picks, held) });
}
