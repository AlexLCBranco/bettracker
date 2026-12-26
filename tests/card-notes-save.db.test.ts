// BT-159: the whiteboard saves a bet's or a dutch's Pre and Post notes, and nothing else.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NextRequest } from 'next/server';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION_COOKIE, sessionToken } from '@/lib/auth';
import type { CardNote, NoteOwner } from '@/lib/cardNotes';
import { stampOf } from '@/lib/stamp';
import type { Bet } from '@/lib/types';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-notesave-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'd.db').replace(/\\/g, '/')}`;
process.env.NBA_SCHEDULE_FILE = 'tests/fixtures/nba-schedule.json';
const db = await import('@/lib/server/db');
const { validateBet } = await import('@/lib/validate');
const { PUT } = await import('@/app/api/card-notes/route');
const { GET } = await import('@/app/api/cards/route');
const { proxy } = await import('@/proxy');

afterAll(() => {
  vi.unstubAllEnvs();
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const DAY = '2026-11-20';
const input = (over: Record<string, unknown> = {}) => {
  const v = validateBet({ stake: 100, odds: 2, result: 'pending', placedDate: DAY, gameDate: DAY, betText: 'lakers ml', legs: [], ...over });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};
const put = async (body: unknown) => {
  const r = await PUT(new Request('http://x/bets/api/card-notes', { method: 'PUT', body: JSON.stringify(body) }));
  return { status: r.status, body: await r.json() };
};
/** The notes as the day's cards give them. */
const given = async (key: string): Promise<{ of: NoteOwner; pre: CardNote; post: CardNote }> =>
  (await (await GET(new Request(`http://x/bets/api/cards?date=${DAY}`))).json()).cards.find((c: { key: string }) => c.key === key).notes;
const dutchNote = async () => (await db.listDutchNotes()).find((n) => n.dutchId === 'd1');
const rest = (b: Bet | null) => {
  const { preAnalysis, postAnalysis, updatedAt, ...r } = b!;
  void [preAnalysis, postAnalysis, updatedAt];
  return r;
};

let bet: Bet;
beforeEach(async () => {
  const c = await db.db();
  for (const t of ['bets', 'legs', 'dutch_notes']) await c.execute(`DELETE FROM ${t}`);
  bet = await db.createBet(input({ preAnalysis: 'why', liveAnalysis: 'live', result: 'won', confidence: 4, label: 'Good read' }));
  await db.createBets([input({ dutchId: 'd1', betText: 'A' }), input({ dutchId: 'd1', betText: 'B' })]);
  await db.patchDutchNote('d1', { label: 'injury', preAnalysis: 'dutch why', liveAnalysis: 'dutch live' });
});

describe('PUT /api/card-notes', () => {
  it('saves Pre and Post on a bet with what the cards gave, and touches nothing else', async () => {
    const n = await given(`bet:${bet.id}`);
    const pre = await put({ of: n.of, slot: 'pre', text: '  new why\nline two ', stamp: n.pre.stamp });
    expect(pre).toEqual({ status: 200, body: { note: { text: 'new why\nline two', stamp: stampOf('new why\nline two') } } });
    expect((await put({ of: n.of, slot: 'post', text: 'it held', stamp: n.post.stamp })).status).toBe(200);
    const now = await db.getBet(bet.id);
    expect(now).toMatchObject({ preAnalysis: 'new why\nline two', postAnalysis: 'it held' });
    expect(rest(now)).toEqual(rest(bet));
    // the stamp it answered is the one for the next save, and the cards agree
    expect((await given(`bet:${bet.id}`)).pre).toEqual(pre.body.note);
    expect((await put({ of: n.of, slot: 'pre', text: '', stamp: pre.body.note.stamp })).body.note).toEqual({ text: '', stamp: stampOf('') });
  });

  it('saves Pre and Post on a dutch, in the dutch’s own notes', async () => {
    const n = await given('dutch:d1');
    expect((await put({ of: n.of, slot: 'pre', text: 'both sides', stamp: n.pre.stamp })).status).toBe(200);
    expect((await put({ of: n.of, slot: 'post', text: 'one hit', stamp: n.post.stamp })).body.note).toEqual({ text: 'one hit', stamp: stampOf('one hit') });
    expect(await dutchNote()).toMatchObject({ label: 'injury', preAnalysis: 'both sides', liveAnalysis: 'dutch live', postAnalysis: 'one hit' });
    expect((await db.dutchSplits('d1')).map((b) => b.preAnalysis)).toEqual(['', '']);
  });

  it('a stale stamp saves nothing and answers the note as it is now', async () => {
    const n = await given(`bet:${bet.id}`);
    const d = await given('dutch:d1');
    await db.updateBet(bet, { ...bet, preAnalysis: 'typed in bettracker' });
    await db.patchDutchNote('d1', { postAnalysis: 'typed too' });
    const no = await put({ of: n.of, slot: 'pre', text: 'from the board', stamp: n.pre.stamp });
    expect(no.status).toBe(409);
    expect(no.body.note).toEqual({ text: 'typed in bettracker', stamp: stampOf('typed in bettracker') });
    expect((await db.getBet(bet.id))!.preAnalysis).toBe('typed in bettracker');
    const dno = await put({ of: d.of, slot: 'post', text: 'from the board', stamp: d.post.stamp });
    expect([dno.status, dno.body.note.text]).toEqual([409, 'typed too']);
    expect((await dutchNote())!.postAnalysis).toBe('typed too');
    // the other note did not change: it still saves
    expect((await put({ of: n.of, slot: 'post', text: 'fine', stamp: n.post.stamp })).status).toBe(200);
  });

  it('refuses any other field, the Live note, and what is not there', async () => {
    const n = await given(`bet:${bet.id}`);
    const ok = { of: n.of, slot: 'pre', text: 'x', stamp: n.pre.stamp };
    for (const extra of [{ stake: 1 }, { odds: 9 }, { result: 'lost' }, { liveAnalysis: 'x' }, { preAnalysis: 'x' }, { slot: 'live' }, { stamp: undefined }, { stamp: '' }, { text: 5 }, { text: 'x'.repeat(20_001) }, { of: { kind: 'rollover', id: 'ro-1' } }, { of: { ...n.of, money: 'bonus' } }])
      expect((await put({ ...ok, ...extra })).status, JSON.stringify(extra).slice(0, 60)).toBe(400);
    for (const body of [null, [], 'x']) expect((await put(body)).status).toBe(400);
    expect((await put({ ...ok, of: { kind: 'bet', id: 'nope' } })).status).toBe(404);
    expect((await put({ ...ok, of: { kind: 'dutch', id: 'nope' }, stamp: stampOf('') })).status).toBe(404);
    expect(await db.getBet(bet.id)).toEqual(bet);
    expect(await db.listDutchNotes()).toHaveLength(1);
  });

  it('needs the password, like every change', async () => {
    vi.stubEnv('APP_PASSWORD', 'the-app-password');
    vi.stubEnv('RAMBLE_KEY', 'k'.repeat(30));
    const req = (headers: Record<string, string> = {}) => new NextRequest('http://localhost/api/card-notes', { method: 'PUT', headers });
    expect((await proxy(req())).status).toBe(401);
    expect((await proxy(req({ 'x-ramble-key': 'k'.repeat(30) }))).status).toBe(401);
    expect((await proxy(req({ cookie: `${SESSION_COOKIE}=${await sessionToken('the-app-password')}` }))).headers.get('x-middleware-next')).toBe('1');
  });
});
