import { NextResponse } from 'next/server';
import { isValidISODate } from '@/lib/dates';
import { dayCards } from '@/lib/dayCards';
import { MONEY_SCOPES } from '@/lib/scope';
import { nbaGameDay } from '@/lib/ramble';
import { asksRoster, gameFinder } from '@/lib/gameLegs';
import { getSameNames, readDay, readDayPlan } from '@/lib/server/db';
import { nbaSchedule } from '@/lib/server/nbaSchedule';
import { playersFile } from '@/lib/server/playersFile';

export const dynamic = 'force-dynamic';

/**
 * BT-81: GET /api/cards?date=YYYY-MM-DD[&units=1][&money=real|bonus|hypothetical|both]: that day's bet cards, as "Copy
 * cards" builds them (the money shown is Real unless asked otherwise, as the app's own switch), behind the
 * password like every other read. The stamp is also the ETag: asked again with If-None-Match, an unchanged day
 * answers 304 with no body. BT-244: each card's legs with their own games, and the day's planned picks, are found in the
 * NBA schedule the server keeps for a day. Nothing in bettracker calls this (the gauntlet whiteboard's widget does).
 */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const date = q.get('date') ?? '';
  if (!isValidISODate(date)) return NextResponse.json({ error: 'date must be YYYY-MM-DD' }, { status: 400 });
  const money = MONEY_SCOPES.find((m) => m === (q.get('money') ?? 'real'));
  if (!money) return NextResponse.json({ error: `money must be one of ${MONEY_SCOPES.join(', ')}` }, { status: 400 });
  const [day, plan, schedule, sameNames] = await Promise.all([readDay(date), readDayPlan(date), nbaSchedule(), getSameNames()]);
  const roster = asksRoster(plan.planned, plan, gameFinder(schedule)) ? (await playersFile())?.players : undefined;
  // the app's day where the owner is: the server's own clock is UTC
  const today = nbaGameDay(new Date().toISOString(), '');
  const answer = dayCards(date, { ...day, plan: { ...plan, roster, today }, schedule, sameNames, unitsView: q.get('units') === '1', money });
  const headers = { ETag: `"${answer.stamp}"`, 'Cache-Control': 'private, no-cache' };
  if (request.headers.get('if-none-match') === headers.ETag) return new NextResponse(null, { status: 304, headers });
  return NextResponse.json(answer, { headers });
}
