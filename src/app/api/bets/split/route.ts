import { NextResponse } from 'next/server';
import { applySwap, swapShot } from '@/lib/server/db';
import { readDutchNote } from '@/lib/dutchNotes';
import { planJoin, planSplit } from '@/lib/splitShot';
import { EXPORT_FORMAT, EXPORT_FORMAT_VERSION, parseImport } from '@/lib/transfer';
import type { Bet } from '@/lib/types';

export const dynamic = 'force-dynamic';

const ID = /^[A-Za-z0-9_-]{1,100}$/;
const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && ID.test(x)) : []);

/** Body: { split: rollover id } or { join: split id }. Answers what was written, and `back`: the body of a PUT that undoes it. */
export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as { split?: unknown; join?: unknown } | null;
  const [split] = ids([b?.split]);
  const [join] = ids([b?.join]);
  if (!split && !join) return NextResponse.json({ error: 'Send { split } or { join }' }, { status: 400 });
  const r = await swapShot((bets, notes, seeds) => (split ? planSplit(split, bets, notes, seeds) : planJoin(join!, bets, notes, seeds)));
  return r.ok ? NextResponse.json(r) : NextResponse.json({ error: r.error }, { status: 409 });
}

/** Undo: writes the bets and notes back as they were and deletes the ones the split made. */
export async function PUT(request: Request) {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || !Array.isArray(b.put) || !b.put.length || b.put.length > 200) return NextResponse.json({ error: 'Send 1 to 200 bets' }, { status: 400 });
  const parsed = parseImport({ format: EXPORT_FORMAT, formatVersion: EXPORT_FORMAT_VERSION, bets: b.put });
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const put = parsed.bets.map((x): Bet => ({ ...x.input, id: x.id, createdAt: x.createdAt, updatedAt: x.updatedAt, legs: x.input.legs.map((l, i) => ({ ...l, id: x.legIds[i] ?? crypto.randomUUID() })) }));
  await applySwap({ put, gone: ids(b.gone), notes: (Array.isArray(b.notes) ? b.notes : []).flatMap((n) => readDutchNote(n) ?? []), notesGone: ids(b.notesGone) });
  return NextResponse.json({ ok: true });
}
