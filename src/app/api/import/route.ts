import { NextResponse } from 'next/server';
import { importBatches, importBets, importDayNotes, importDutchNotes, importEntries, importLadderDismissed, importLadderSeeds, importLowestBets, importMissions, importPlannedBets, importSkippedBets, importWatched } from '@/lib/server/db';
import { parseImport } from '@/lib/transfer';

export const dynamic = 'force-dynamic';

/** Body: a BetTracker JSON export. Adds the bets (and money entries) that aren't in the database yet; never overwrites or deletes. */
export async function POST(request: Request) {
  const parsed = parseImport(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  // BT-138: first, while what is here already can still be told from what the file brings
  const ladderDismissed = await importLadderDismissed(parsed.ladderDismissed, { bets: parsed.bets.map((b) => ({ ...b.input, id: b.id, createdAt: b.createdAt, updatedAt: b.updatedAt, legs: [] })), batches: parsed.batches });
  const bets = await importBets(parsed.bets);
  // BT-33: the bankroll's entries come along (added the same way: only ids not already here)
  const entries = await importEntries(parsed.entries);
  // BT-30: and the PP batches
  const batches = await importBatches(parsed.batches);
  // BT-73: and each dutch's own label and notes
  const dutchNotes = await importDutchNotes(parsed.dutchNotes);
  // BT-76: and the missions
  const missions = await importMissions(parsed.missions);
  // BT-93: and the day notes
  const dayNotes = await importDayNotes(parsed.dayNotes);
  // BT-133: and the books' lowest bets
  const lowestBets = await importLowestBets(parsed.lowestBets);
  // and the ladders waiting for their first bet
  await importLadderSeeds(parsed.ladderSeeds);
  // BT-142: and the planned bets
  await importPlannedBets(parsed.plannedBets);
  // BT-146: and the skipped bets
  await importSkippedBets(parsed.skippedBets);
  // BT-223: and the games watched
  await importWatched(parsed.watched);
  return NextResponse.json({ ...bets, entries, batches, dutchNotes, missions, dayNotes, lowestBets, ladderDismissed });
}
