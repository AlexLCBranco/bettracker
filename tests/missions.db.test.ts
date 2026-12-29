// BT-76: the missions table: saved and read back, claimed once (reward into the bankroll), unclaimed, imported without
// overwriting, and in the nightly backup.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-missions-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'm.db').replace(/\\/g, '/')}`;
const db = await import('@/lib/server/db');
const { claimEntry, validateMission } = await import('@/lib/missions');
const { buildExport, parseImport } = await import('@/lib/transfer');
const { takeBackup } = await import('../scripts/backup-lib');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const input = (over: Record<string, unknown> = {}) => {
  const v = validateMission({ book: 'Bet365', task: 'bet R$ 100 on NBA', target: 100, sport: 'Basketball', minOdds: 1.5, betType: 'solo', startDate: '2026-12-01', endDate: '2026-12-10', rewardAmount: 20, added: ['bet-a'], removed: ['bet-b'], ...over });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};

describe('missions in the database', () => {
  it('stores every field and reads it back; an edit keeps the id and the creation time', async () => {
    expect(await db.listMissions()).toEqual([]);
    const m = await db.createMission(input());
    expect(await db.getMission(m.id)).toEqual(m);
    expect(m).toMatchObject({ sport: 'Basketball', minOdds: 1.5, betType: 'solo', rewardMoney: 'bonus', added: ['bet-a'], removed: ['bet-b'], claimEntryId: null });
    const edited = await db.updateMission(m, input({ target: 150, added: [] }));
    expect(edited).toMatchObject({ id: m.id, createdAt: m.createdAt, target: 150, added: [] });
  });

  it('a claim inserts the reward into the bankroll once; a second claim writes nothing', async () => {
    const m = (await db.listMissions())[0]!;
    const first = await db.claimMission(m.id, claimEntry(m, '2026-12-07'));
    expect(first?.mission.claimEntryId).toBe(first?.entry.id);
    expect(first?.entry).toMatchObject({ money: 'bonus', direction: 'in', amount: 20, book: 'Bet365', date: '2026-12-07', note: 'Mission: bet R$ 100 on NBA' });
    expect(await db.claimMission(m.id, claimEntry(m, '2026-12-07'))).toBeNull();
    expect(await db.listEntries()).toHaveLength(1);
    // an edit never touches the claim
    expect((await db.updateMission(first!.mission, input({ task: 'renamed' }))).claimEntryId).toBe(first!.entry.id);
  });

  it('undoing the claim takes the reward out again and the mission can be claimed again', async () => {
    const m = (await db.listMissions())[0]!;
    expect(await db.unclaimMission(m)).toBe(m.claimEntryId);
    expect(await db.listEntries()).toEqual([]);
    expect((await db.getMission(m.id))?.claimEntryId).toBeNull();
    expect(await db.unclaimMission((await db.getMission(m.id))!)).toBeNull();
    expect(await db.claimMission(m.id, claimEntry(m, '2026-12-08'))).not.toBeNull();
    expect(await db.listEntries()).toHaveLength(1);
  });

  it('BT-296: "cash-outs do not count" is saved, edited, exported and imported', async () => {
    const m = await db.createMission(input({ noCashOut: true }));
    expect(await db.getMission(m.id)).toMatchObject({ noCashOut: true });
    const parsed = parseImport(JSON.parse(JSON.stringify(buildExport([], '0.0.0', undefined, [], [], [], [{ ...m, id: 'm-strict' }]))));
    if (!parsed.ok) throw new Error(parsed.error);
    await db.importMissions(parsed.missions);
    expect(await db.getMission('m-strict')).toMatchObject({ noCashOut: true });
    expect(await db.updateMission(m, input())).toMatchObject({ noCashOut: false });
    for (const id of [m.id, 'm-strict']) await db.deleteMission(id);
  });

  it('BT-310: the start and due hours are saved, edited, exported and imported', async () => {
    const hours = { startTime: '10:00', endTime: '18:00' };
    const m = await db.createMission(input(hours));
    expect(await db.getMission(m.id)).toMatchObject(hours);
    const parsed = parseImport(JSON.parse(JSON.stringify(buildExport([], '0.0.0', undefined, [], [], [], [{ ...m, id: 'm-hours' }]))));
    if (!parsed.ok) throw new Error(parsed.error);
    await db.importMissions(parsed.missions);
    expect(await db.getMission('m-hours')).toMatchObject(hours);
    expect(await db.updateMission(m, input())).toMatchObject({ startTime: null, endTime: null });
    for (const id of [m.id, 'm-hours']) await db.deleteMission(id);
  });

  it('BT-311: a bonus for one game: saved, claimed with the mission on its entry, exported and imported', async () => {
    const only = { game: 'Brazil x Chile', date: '2026-12-15', situation: 'live' };
    const before = (await db.listEntries()).length;
    const m = await db.createMission(input({ only, bonusBets: ['b1'] }));
    expect(await db.getMission(m.id)).toMatchObject({ only, bonusBets: ['b1'] });
    const { entry, mission } = (await db.claimMission(m.id, claimEntry(m, '2026-12-12')))!;
    expect(await db.getEntry(entry.id)).toMatchObject({ mission: m.id, expiry: '2026-12-15' });
    // an entry edited by hand still knows its mission
    expect(await db.updateEntry(entry, { ...entry, note: 'renamed' })).toMatchObject({ mission: m.id });
    const parsed = parseImport(JSON.parse(JSON.stringify(buildExport([], '0.0.0', undefined, [{ ...entry, id: 'e-in' }], [], [], [{ ...mission, id: 'm-only' }]))));
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.entries[0]).toMatchObject({ mission: m.id });
    await db.importMissions(parsed.missions);
    expect(await db.getMission('m-only')).toMatchObject({ only, bonusBets: ['b1'] });
    await db.unclaimMission(mission);
    expect(await db.listEntries()).toHaveLength(before);
    expect(await db.updateMission(m, input())).toMatchObject({ only: null, bonusBets: [] });
    for (const id of [m.id, 'm-only']) await db.deleteMission(id);
  });

  it('BT-297 to BT-300: every other condition is saved, edited, exported and imported', async () => {
    const conditions = { counts: 'both', minStake: 10, minLegs: 3, minLegOdds: 1.4, situation: 'live', market: 'Points', game: 'Lakers vs Celtics', gameDate: '2026-12-04' };
    const none = { counts: 'real', minStake: null, minLegs: null, minLegOdds: null, situation: '', market: '', game: '', gameDate: '' };
    const m = await db.createMission(input(conditions));
    expect(await db.getMission(m.id)).toMatchObject(conditions);
    const parsed = parseImport(JSON.parse(JSON.stringify(buildExport([], '0.0.0', undefined, [], [], [], [{ ...m, id: 'm-all' }]))));
    if (!parsed.ok) throw new Error(parsed.error);
    await db.importMissions(parsed.missions);
    expect(await db.getMission('m-all')).toMatchObject(conditions);
    expect(await db.updateMission(m, input())).toMatchObject(none);
    expect(await db.updateMission(m, input(conditions))).toMatchObject(conditions);
    for (const id of [m.id, 'm-all']) await db.deleteMission(id);
  });

  it('BT-296 to BT-300: a table from before gets the columns, off on every mission in it', async () => {
    const { createClient } = await import('@libsql/client');
    const c = createClient({ url: `file:${join(dir, 'old.db').replace(/\\/g, '/')}` });
    await db.migrate(c);
    for (const col of ['no_cash_out', 'min_stake', 'min_legs', 'min_leg_odds', 'situation', 'market', 'game', 'game_date', 'counts', 'only_on', 'bonus_bets']) await c.execute(`ALTER TABLE missions DROP COLUMN ${col}`);
    await c.execute('ALTER TABLE money_entries DROP COLUMN mission');
    await c.execute("INSERT INTO missions (id, book, task, target_kind, target, start_date, end_date, reward_amount, created_at, updated_at) VALUES ('old', 'B', 't', 'stake', 10, '2026-12-01', '2026-12-10', 5, '', '')");
    await db.migrate(c);
    expect((await c.execute('SELECT * FROM missions')).rows[0]).toMatchObject({ no_cash_out: 0, min_stake: null, min_legs: null, min_leg_odds: null, situation: '', market: '', game: '', game_date: '', counts: 'real', only_on: null, bonus_bets: '[]' });
    expect((await c.execute('PRAGMA table_info(money_entries)')).rows.map((r) => r.name)).toContain('mission');
    c.close();
  });

  it('export → import: missions come along, the ones already here are left as they are', async () => {
    const here = await db.listMissions();
    const file = JSON.parse(JSON.stringify(buildExport([], '0.0.0', undefined, await db.listEntries(), [], [], [...here, { ...here[0]!, id: 'm-new', task: 'second', claimEntryId: null }])));
    file.missions[0].task = 'changed in the file';
    const parsed = parseImport(file);
    if (!parsed.ok) throw new Error(parsed.error);
    expect(await db.importMissions(parsed.missions)).toEqual({ added: 1, skipped: 1 });
    expect((await db.listMissions()).map((m) => m.task).sort()).toEqual(['renamed', 'second']);
    // a file from before BT-76 has no missions list
    const old = parseImport({ ...file, missions: undefined });
    expect(old.ok && old.missions).toEqual([]);
    expect(parseImport({ ...file, missions: [{ book: '' }] })).toEqual({ ok: false, error: 'Mission 1: A mission needs a book' });
  });

  it('BT-305: a loss-back keeps the amount it was claimed at, and an undone claim forgets it', async () => {
    const m = await db.createMission(input({ targetKind: 'loss-back', backPct: 10, backUpTo: 50, added: [], removed: [] }));
    expect(await db.getMission(m.id)).toMatchObject({ targetKind: 'loss-back', target: 0, rewardAmount: 0, backPct: 10, backUpTo: 50 });
    const claimed = (await db.claimMission(m.id, claimEntry({ ...m, rewardAmount: 12.5 }, '2026-12-11')))!;
    expect([claimed.entry.amount, claimed.mission.rewardAmount]).toEqual([12.5, 12.5]);
    const v = validateMission({ ...claimed.mission, task: 'renamed' });
    expect(v.ok && (await db.updateMission(claimed.mission, v.value))).toMatchObject({ task: 'renamed', rewardAmount: 12.5, claimEntryId: claimed.entry.id });
    await db.unclaimMission(claimed.mission);
    expect(await db.getMission(m.id)).toMatchObject({ rewardAmount: 0, claimEntryId: null });
    await db.deleteMission(m.id);
  });

  it('the nightly backup has the table; deleting a claimed mission leaves its reward in the bankroll', async () => {
    const t = (await takeBackup(await db.db())).tables.find((x) => x.name === 'missions');
    expect(t?.rows.length).toBe(2);
    for (const m of await db.listMissions()) expect(await db.deleteMission(m.id)).toBe(true);
    expect(await db.deleteMission('nope')).toBe(false);
    expect(await db.listEntries()).toHaveLength(1);
  });
});

describe('BT-306: the system builder on a mission', () => {
  it('its picks and the systems logged are saved, kept by an edit, exported and imported', async () => {
    const pick = { id: 'p1', tier: 'major' as const, sport: 'Football', game: '', market: '', selection: 'barca ml', odds: '1.7' };
    const build = { draft: { picks: [pick], system: 'anchor' as const, sameStake: false, amount: '', situation: 'pregame' as const, prices: { 'p1+p2': '3.5' } }, logged: [{ system: 'anchor' as const, sameStake: false, picks: [pick], at: '2026-12-05T10:00:00.000Z' }] };
    const m = await db.createMission(input({ build }));
    expect((await db.getMission(m.id))!.build).toEqual(build);
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = m;
    void [_id, _c, _u];
    expect((await db.updateMission(m, input({ ...rest, task: 'renamed' }))).build).toEqual(build);
    const file = parseImport(JSON.parse(JSON.stringify(buildExport([], '1.0.0', undefined, [], [], [], [(await db.getMission(m.id))!]))));
    expect(file.ok && file.missions[0]!.build).toEqual(build);
    await db.deleteMission(m.id);
  });
});
