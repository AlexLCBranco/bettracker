// BT-312: the server's answers (day cards, ladders, planned picks) leave a hypothetical mission's bets out; the app's list and the backup keep them.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NextRequest } from 'next/server';
import { afterAll, expect, it } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-missionlog-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'm.db').replace(/\\/g, '/')}`;
process.env.NBA_SCHEDULE_FILE = 'tests/fixtures/nba-schedule.json';
const db = await import('@/lib/server/db');
const { validateMission } = await import('@/lib/missions');
const { validateBet } = await import('@/lib/validate');
const { GET } = await import('@/app/api/cards/route');
const claim = await import('@/app/api/missions/[id]/claim/route');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const D = '2026-11-20';
const add = (over: Record<string, unknown> = {}) => {
  const v = validateBet({ stake: 100, odds: 2, result: 'pending', placedDate: D, gameDate: D, book: 'Betano', betText: 'lakers ml', money: 'hypothetical', legs: [{ sport: 'Basketball', game: 'Lakers vs Celtics', selection: 'Lakers' }], ...over });
  if (!v.ok) throw new Error(v.error);
  return db.createBet(v.value);
};

it('BT-312: a day, its cards and the ladders have the log only; the claim is H$ and moves nothing else', async () => {
  const v = validateMission({ book: 'Betano', task: 'bet H$ 100', counts: 'hypothetical', target: 100, startDate: '2026-11-01', endDate: '2099-12-31', rewardAmount: 50 });
  if (!v.ok) throw new Error(v.error);
  const m = await db.createMission(v.value);
  expect(await db.getMission(m.id)).toMatchObject({ counts: 'hypothetical', rewardMoney: 'hypothetical' });
  const source = { kind: 'mission', mission: m.id };
  const plain = await add();
  const real = await add({ money: 'real', source });
  const off = await add({ source });
  expect(off.source).toEqual(source);
  const ladder = await add({ source, rolloverId: 'L', ladder: { goalRungs: null, goalAmount: null, taken: false } });

  const ids = (bets: { id: string }[]) => bets.map((b) => b.id).sort();
  expect(ids((await db.readDay(D)).bets)).toEqual(ids([plain, real]));
  expect((await db.readLadders()).bets).toEqual([]);
  expect(ids(await db.listBets())).toEqual(ids([plain, real, off, ladder]));
  const body = JSON.stringify(await (await GET(new Request(`http://x/api/cards?date=${D}&money=both`))).json());
  expect(body).toContain(plain.id);
  expect(body).not.toContain(off.id);

  const res = await claim.POST(new NextRequest('http://x', { method: 'POST', body: JSON.stringify({ date: '2026-12-01' }) }), { params: Promise.resolve({ id: m.id }) });
  expect(res.status).toBeLessThan(300);
  expect(await db.listEntries()).toMatchObject([{ money: 'hypothetical', direction: 'in', amount: 50 }]);

  // the mission gone, its bets are the log's again
  await db.deleteMission(m.id);
  expect(ids((await db.readDay(D)).bets)).toEqual(ids([plain, real, off, ladder]));
});
