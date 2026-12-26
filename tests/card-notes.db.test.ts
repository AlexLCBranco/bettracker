// BT-158: a day's cards bring the Pre and Post notes, the confidence and what saves a note back.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { betCards } from '@/lib/cards';
import { stampOf } from '@/lib/stamp';
import type { Bet } from '@/lib/types';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-cardnotes-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'd.db').replace(/\\/g, '/')}`;
process.env.NBA_SCHEDULE_FILE = 'tests/fixtures/nba-schedule.json';
const db = await import('@/lib/server/db');
const { validateBet } = await import('@/lib/validate');
const { GET } = await import('@/app/api/cards/route');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const DAY = '2026-11-20';
const T = '2026-11-20T10:00:00.000Z';
const input = (over: Record<string, unknown> = {}) => {
  const v = validateBet({ stake: 100, odds: 2, result: 'pending', placedDate: DAY, gameDate: DAY, legs: [], ...over });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};
const get = async (etag = '') => GET(new Request(`http://x/bets/api/cards?date=${DAY}`, { headers: etag ? { 'If-None-Match': etag } : {} }));
const cards = async () => (await (await get()).json()).cards as Record<string, never>[];
const card = async (key: string) => (await cards()).find((c) => c.key === key) as unknown as { notes?: unknown; confidence?: unknown; confidenceAt?: unknown; lines: { notes?: unknown; confidence?: unknown }[] };
const note = (text: string) => ({ text, stamp: stampOf(text) });

let solo: Bet, combo: Bet, splits: Bet[], one: Bet, two: Bet, rung: Bet;
beforeAll(async () => {
  solo = await db.createBet(input({ betText: 'Solo', preAnalysis: 'why solo', liveAnalysis: 'LIVE-solo', postAnalysis: 'after solo', confidence: 4, confidenceAt: T }));
  const leg = (selection: string) => ({ sport: '', game: '', market: '', selection, odds: 2 });
  combo = await db.createBet(input({ betText: 'a + b', type: 'combination', odds: 4, legs: [leg('a'), leg('b')], preAnalysis: 'why combo' }));
  splits = await db.createBets([input({ dutchId: 'd1', betText: 'Split A', preAnalysis: 'SPLIT-own', confidence: 2, confidenceAt: T }), input({ dutchId: 'd1', betText: 'Split B' })]);
  await db.patchDutchNote('d1', { preAnalysis: 'why dutch', liveAnalysis: 'LIVE-dutch', postAnalysis: 'after dutch' });
  one = await db.createBet(input({ rolloverId: 'ro-1', betText: 'First', result: 'won', banked: true, preAnalysis: 'why first', postAnalysis: 'after first', confidence: 5, confidenceAt: T }));
  two = await db.createBet(input({ rolloverId: 'ro-1', betText: 'Second', stake: 200, preAnalysis: 'why second', liveAnalysis: 'LIVE-second' }));
  rung = await db.createBet(input({ rolloverId: 'ro-2', betText: 'Rung', ladder: { goalRungs: null, goalAmount: null, taken: false }, preAnalysis: 'why rung', confidence: 1, confidenceAt: T }));
});

describe('BT-158: notes and confidence on a day’s cards', () => {
  it('a single bet: its own notes, confidence and id', async () => {
    expect(await card(`bet:${solo.id}`)).toMatchObject({ notes: { of: { kind: 'bet', id: solo.id }, pre: note('why solo'), post: note('after solo') }, confidence: 4, confidenceAt: T });
    const c = await card(`bet:${combo.id}`);
    expect(c).toMatchObject({ notes: { of: { kind: 'bet', id: combo.id }, pre: note('why combo'), post: note('') }, confidence: null, confidenceAt: null });
    // a combination's legs are not bets
    expect(c.lines.map((l) => ['notes' in l, 'confidence' in l])).toEqual([[false, false], [false, false]]);
  });

  it('a dutch: the notes of the dutch, each split’s confidence on its line', async () => {
    const c = await card('dutch:d1');
    expect(c.notes).toEqual({ of: { kind: 'dutch', id: 'd1' }, pre: note('why dutch'), post: note('after dutch') });
    expect('confidence' in c).toBe(false);
    expect(c.lines.map((l) => [l.confidence, 'notes' in l])).toEqual([[2, false], [null, false]]);
    expect(splits).toHaveLength(2);
  });

  it('a rollover and a ladder: each bet’s own on its own line', async () => {
    const c = await card('rollover:ro-1');
    expect('notes' in c).toBe(false);
    expect(c.lines).toMatchObject([
      { text: 'First', confidence: 5, confidenceAt: T, notes: { of: { kind: 'bet', id: one.id }, pre: note('why first'), post: note('after first') } },
      { text: 'Second', confidence: null, notes: { of: { kind: 'bet', id: two.id }, pre: note('why second'), post: note('') } },
    ]);
    expect((await card('rollover:ro-2')).lines).toMatchObject([{ confidence: 1, notes: { of: { kind: 'bet', id: rung.id }, pre: note('why rung') } }]);
  });

  it('Live is never in the answer, nor a split’s own note; "Copy cards" has none of it', async () => {
    const text = await (await get()).text();
    expect(text).not.toContain('LIVE-');
    expect(text).not.toContain('SPLIT-own');
    expect(text).not.toContain('liveAnalysis');
    const drawn = JSON.stringify(betCards([{ kind: 'bet', bet: solo }] as never));
    expect(drawn).not.toContain('why solo');
    expect(drawn).not.toContain('confidence');
  });

  it('the stamp moves with a Pre or Post note and a confidence, and with nothing else', async () => {
    const etag = async () => (await get()).headers.get('etag')!;
    const start = await etag();
    expect((await get(start)).status).toBe(304);
    solo = await db.updateBet(solo, { ...solo, liveAnalysis: 'LIVE-again' });
    await db.patchDutchNote('d1', { liveAnalysis: 'LIVE-more' });
    expect(await etag()).toBe(start);

    const seen = [start];
    const moved = async () => {
      const now = await etag();
      expect(now).not.toBe(seen.at(-1));
      seen.push(now);
    };
    solo = await db.updateBet(solo, { ...solo, preAnalysis: 'another why' });
    await moved();
    await db.patchDutchNote('d1', { postAnalysis: 'another after' });
    await moved();
    two = await db.updateBet(two, { ...two, postAnalysis: 'line note' });
    await moved();
    two = await db.updateBet(two, { ...two, confidence: 3 });
    await moved();
    await db.updateBet(two, { ...two, confidence: null });
    await moved();
  });
});
