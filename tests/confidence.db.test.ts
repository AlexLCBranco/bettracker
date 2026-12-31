// BT-157: confidence, 1 to 5, on a bet: saved and read back with the time it was set; no total reads it.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { confidenceText, confidenceTime, nextConfidence, readConfidence } from '@/lib/confidence';
import { draftToBets, planDutchEdit } from '@/lib/dutch';
import { duplicateForm, editPatch, formFromBet, formToBet, newForm, nextForm } from '@/lib/form';
import { checkSkipped } from '@/lib/skippedBets';
import { parseImport, toCSV } from '@/lib/transfer';
import { revertPatch } from '@/lib/undo';
import { validateBet } from '@/lib/validate';
import { bet } from './helpers';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-confidence-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'd.db').replace(/\\/g, '/')}`;
const db = await import('@/lib/server/db');
const { PATCH } = await import('@/app/api/bets/[id]/route');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const input = (over: Record<string, unknown> = {}) => {
  const v = validateBet({ stake: 100, odds: 2, result: 'pending', placedDate: '2026-11-20', gameDate: '2026-11-20', betText: 'lakers ml', legs: [], ...over });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};
const patch = async (id: string, body: unknown) => {
  const r = await PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify(body) }) as never, { params: Promise.resolve({ id }) } as never);
  return { status: r.status, body: await r.json() };
};
const T1 = '2026-11-20T10:00:00.000Z';
const T2 = '2026-11-20T11:00:00.000Z';
const NOW = '2026-11-20T12:00:00.000Z';

describe('confidence', () => {
  it('is 1 to 5 or none', () => {
    expect([1, 5, null, undefined, ''].map(readConfidence)).toEqual([1, 5, null, null, null]);
    expect([0, 6, 2.5, '3', true].map(readConfidence)).toEqual([undefined, undefined, undefined, undefined, undefined]);
    expect(validateBet({ ...bet(), confidence: 6 })).toEqual({ ok: false, error: 'Confidence must be 1 to 5' });
    expect([confidenceText(bet({ confidence: 3 })), confidenceText(bet())]).toEqual(['3/5', '']);
    expect([nextConfidence(3, 3), nextConfidence(3, 5), nextConfidence(null, 1)]).toEqual([null, 5, 1]);
  });

  it('its time moves only when the number does; undo brings the old time back', () => {
    const was = { confidence: 3, confidenceAt: T1 };
    expect(confidenceTime(null, { confidence: 3 }, NOW)).toBe(NOW);
    expect(confidenceTime(was, { confidence: 3, confidenceAt: null }, NOW)).toBe(T1);
    expect(confidenceTime(was, { confidence: 5, confidenceAt: T1 }, NOW)).toBe(NOW);
    expect(confidenceTime(was, { confidence: null, confidenceAt: T1 }, NOW)).toBeNull();
    expect(confidenceTime({ confidence: 5, confidenceAt: T2 }, was, NOW)).toBe(T1);
  });

  it('saves and reads back with its time; other edits leave both alone', async () => {
    const none = await db.createBet(input());
    expect(await db.getBet(none.id)).toMatchObject({ confidence: null, confidenceAt: null });
    const made = await db.createBet(input({ confidence: 3 }));
    expect(made.confidenceAt).toBe(made.createdAt);
    expect(await db.getBet(made.id)).toMatchObject({ confidence: 3, confidenceAt: made.confidenceAt });
    // set before the edits below, so a time that moved shows
    await (await db.db()).execute({ sql: 'UPDATE bets SET confidence_at = ? WHERE id = ?', args: [T1, made.id] });

    expect((await patch(made.id, { result: 'won' })).body).toMatchObject({ result: 'won', confidence: 3, confidenceAt: T1, stake: 100 });
    const five = (await patch(made.id, { confidence: 5 })).body;
    expect(five).toMatchObject({ confidence: 5, stake: 100, noBrainer: false });
    expect(five.confidenceAt > T1).toBe(true);
    expect((await patch(made.id, { confidence: 3, confidenceAt: T1 })).body).toMatchObject({ confidence: 3, confidenceAt: T1 });
    expect((await patch(made.id, { confidence: null })).body).toMatchObject({ confidence: null, confidenceAt: null });
    expect((await patch(made.id, { confidence: 9 })).status).toBe(400);
  });

  it('a database from before has none on its bets', async () => {
    const { createClient } = await import('@libsql/client');
    const c = createClient({ url: `file:${join(dir, 'old.db').replace(/\\/g, '/')}` });
    await db.migrate(c);
    await c.execute('ALTER TABLE bets DROP COLUMN confidence');
    await c.execute('ALTER TABLE bets DROP COLUMN confidence_at');
    await c.execute("INSERT INTO bets (id, placed_date, game_date, type, situation, stake, odds, result, created_at, updated_at) VALUES ('old', '2026-11-20', '2026-11-20', 'solo', 'pregame', 10, 2, 'won', '', '')");
    await db.migrate(c);
    expect((await c.execute('SELECT confidence, confidence_at FROM bets')).rows[0]).toMatchObject({ confidence: null, confidence_at: null });
    c.close();
  });

  it('the bet form sets, changes and clears it, and one undo takes the time back too', () => {
    const f = { ...newForm({ book: '', sport: '', situation: 'pregame', type: 'solo' }), stake: '10', odds: '2', betText: 'x', confidence: 4 };
    const v = formToBet(f);
    expect(v.ok && v.value.confidence).toBe(4);
    const saved = bet({ confidence: 4, confidenceAt: T1 });
    expect(formFromBet(saved).confidence).toBe(4);
    const cleared = formToBet({ ...formFromBet(saved), confidence: null });
    if (!cleared.ok) throw new Error(cleared.error);
    const p = editPatch(saved, cleared.value);
    expect(p.confidence).toBeNull();
    expect(revertPatch(saved, p)).toMatchObject({ confidence: 4, confidenceAt: T1 });
    expect([duplicateForm(saved).confidence, nextForm(f).confidence]).toEqual([null, null]);
  });

  it('each split keeps its own when the dutch is edited', () => {
    const row = (selection: string, betId?: string) => ({ selection, legs: [{ selection, odds: 2, game: 'A @ B', market: 'ML' }], odds: 2, stake: 10, book: 'B', ...(betId ? { betId } : {}) });
    const draft = { rows: [row('One', 'a'), row('Two', 'b')], shared: [], games: ['A @ B'], markets: ['ML'], sport: 'Basketball', game: 'A @ B', market: 'ML', placedDate: '20/11/2026', gameDate: '20/11/2026', money: 'real', situation: 'pregame' } as unknown as Parameters<typeof draftToBets>[0];
    const r = planDutchEdit(draft, [bet({ id: 'a', dutchId: 'd', confidence: 2, confidenceAt: T1 }), bet({ id: 'b', dutchId: 'd' })], 'B', 'd');
    if (!r.ok) throw new Error(r.error);
    expect(r.plan.updates.map((u) => [u.patch.confidence, u.patch.confidenceAt])).toEqual([[2, T1], [null, null]]);
  });

  it('is in the export files, and a skipped bet has none', () => {
    const b = bet({ confidence: 2, confidenceAt: T1 });
    const back = parseImport({ format: 'bettracker-export', formatVersion: 1, bets: [JSON.parse(JSON.stringify(b))] });
    expect(back.ok ? back.bets[0]!.input : back.error).toMatchObject({ confidence: 2, confidenceAt: T1 });
    const [head, line] = toCSV([b]).trim().split('\r\n');
    expect([head!.endsWith('confidence,confidence_at,had,label_reasons,min_in,label_injury,league,spot'), line!.endsWith(`2,${T1},,,,,,`)]).toEqual([true, true]);
    const s = checkSkipped({ id: 's', why: 'w', bet: { ...b } });
    expect(s.ok && s.value.bet.confidence).toBeNull();
  });
});
