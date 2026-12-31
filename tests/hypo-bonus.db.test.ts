// BT-354: hypothetical bonus kept in the database: on the mission, its claim and a bet; moved by Undo claim, edit, Claim; in the JSON backup.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { bet } from './helpers';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-hypo-bonus-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'm.db').replace(/\\/g, '/')}`;
const db = await import('@/lib/server/db');
const { editBet } = await import('@/lib/server/editBet');
const { claimEntry, validateMission } = await import('@/lib/missions');
const { buildExport, parseImport } = await import('@/lib/transfer');
const { validateBet } = await import('@/lib/validate');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const input = (over: Record<string, unknown> = {}) => {
  const v = validateMission({ book: 'Old Book', counts: 'hypothetical', task: 'bet H$ 2000', target: 2000, startDate: '2026-12-29', endDate: '2027-01-05', rewardAmount: 1000, rewardMoney: 'hypothetical', ...over });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};

it('a mission claimed in H$ is moved by Undo claim, edit, Claim', async () => {
  const m = await db.createMission(input());
  expect((await db.claimMission(m.id, claimEntry(m, '2026-12-31')))!.entry).not.toHaveProperty('hypoBonus');
  await db.unclaimMission((await db.getMission(m.id))!);
  const edited = await db.updateMission((await db.getMission(m.id))!, input({ hypoBonus: true }));
  expect(edited.hypoBonus).toBe(true);
  await db.claimMission(m.id, claimEntry(edited, '2026-12-31'));
  expect(await db.listEntries()).toMatchObject([{ money: 'hypothetical', hypoBonus: true, amount: 1000, mission: m.id }]);
});

it('a bet keeps the mark, and an edit takes it off', async () => {
  const v = validateBet({ ...bet({ money: 'hypothetical', stake: 10, odds: 3 }), hypoBonus: true });
  if (!v.ok) throw new Error(v.error);
  const b = await db.createBet(v.value);
  expect((await db.getBet(b.id))?.hypoBonus).toBe(true);
  // an edit of something else keeps it; the server's own null (an undo) takes it off
  expect(await editBet((await db.getBet(b.id))!, { stake: 12 })).toMatchObject({ ok: true, bet: { stake: 12, hypoBonus: true } });
  await editBet((await db.getBet(b.id))!, { hypoBonus: null });
  expect(await db.getBet(b.id)).not.toHaveProperty('hypoBonus');
  await editBet((await db.getBet(b.id))!, { hypoBonus: true });
});

it('the JSON backup carries it both ways', async () => {
  const file = JSON.parse(JSON.stringify(buildExport(await db.listBets(), '1.0.0', undefined, await db.listEntries(), [], [], await db.listMissions())));
  const back = parseImport(file);
  if (!back.ok) throw new Error('not read');
  expect(back.bets).toMatchObject([{ input: { hypoBonus: true } }]);
  expect(JSON.stringify(back)).toContain('"money":"hypothetical","direction":"in"');
  expect(JSON.stringify(back).match(/"hypoBonus":true/g)).toHaveLength(3);
});
