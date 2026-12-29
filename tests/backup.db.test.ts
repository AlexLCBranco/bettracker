// BT-70: nightly backup. A throwaway database with every kind of row → backup → restore into a fresh database →
// backup again gives the identical file; restore refuses a non-empty database; a table added later is picked up.
import { readSkipped } from '@/lib/skippedBets';
import { createClient, type Client } from '@libsql/client';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { formatBackup, parseBackup, restoreBackup, takeBackup } from '../scripts/backup-lib';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-backup-'));
const fileUrl = (name: string) => `file:${join(dir, name).replace(/\\/g, '/')}`;
process.env.TURSO_DATABASE_URL = fileUrl('source.db');

const db = await import('@/lib/server/db');
const { validateBet } = await import('@/lib/validate');
const { validateEntry } = await import('@/lib/bankroll');
const { validateBatch } = await import('@/lib/pp');
const { validateMission } = await import('@/lib/missions');

const clients: Client[] = [];
const open = (name: string) => {
  const c = createClient({ url: fileUrl(name) });
  clients.push(c);
  return c;
};

afterAll(() => {
  for (const c of clients) c.close();
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const bet = (over: Record<string, unknown>) => {
  const v = validateBet({ stake: 50, odds: 2, result: 'pending', placedDate: '2026-11-01', gameDate: '2026-11-01', book: 'Bet365', ...over });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};

async function fill() {
  await db.createBet(bet({ betText: 'solo, "quoted", ç', result: 'won', legs: [{ sport: 'Basketball', game: 'LAL x BOS', market: 'Moneyline', selection: 'Lakers' }] }));
  await db.createBet(bet({
    type: 'combination', odds: 3.2, result: 'lost', betText: 'combo',
    legs: [
      { sport: 'Football', game: 'A x B', market: 'ML', selection: 'A', odds: 1.6, result: 'won', actual: '2-0' },
      { sport: 'Football', game: 'C x D', market: 'ML', selection: 'C', odds: 2, result: 'lost', actual: '' },
    ],
  }));
  await db.createBets([bet({ dutchId: 'dutch-1', odds: 3, betText: 'dutch a' }), bet({ dutchId: 'dutch-1', odds: 2.5, betText: 'dutch b' })]);
  await db.createBet(bet({ rolloverId: 'lad-1', ladder: { goalRungs: 3, goalAmount: 400, taken: false }, betText: 'ladder rung' }));
  await db.createBet(bet({ result: 'cash-out', cashout: 72.5, wouldHave: 'won', betText: 'cashed' }));
  await db.createBet(bet({ money: 'bonus', result: 'lost', label: 'injury', betText: 'bonus' }));
  await db.createBet(bet({ money: 'hypothetical', stake: 0.1234567, betText: 'hypo' }));
  const e = validateEntry({ money: 'bonus', direction: 'in', amount: 50, book: 'Bet365', date: '2026-11-01', note: 'welcome', expiry: '2026-12-01' });
  if (!e.ok) throw new Error(e.error);
  await db.createEntry(e.value);
  const pp = validateBatch({
    name: 'Backup batch', placedDate: '2026-11-23', book: 'Bet365', stake: 5, money: 'bonus',
    legs: [
      { id: 'l1', selection: 'Jokic 12+ ast', odds: 2, tier: 'mm' },
      { id: 'l2', selection: 'Celtics ML', odds: 3, tier: 'major', note: 'strong' },
    ],
    tickets: [{ id: 't1', number: 1, legIds: ['l1', 'l2'], placed: true }, { id: 't2', number: 2, legIds: ['l1'], placed: false, oddsOverride: 2.1 }],
  });
  if (!pp.ok) throw new Error(pp.error);
  await db.saveBatch(pp.value);
  await db.saveGameLink({ game: 'lal x bos', date: '2026-11-01', site: 'sofascore', url: 'https://www.sofascore.com/x' });
  await db.saveUnitSettings({ unitSizes: { real: 25, bonus: 10, hypothetical: null }, offered: ['real'] });
  // BT-73: a dutch's own label and notes
  await db.patchDutchNote('dutch-1', { label: 'good read', preAnalysis: 'both sides' });
  // BT-76: a mission
  const mission = validateMission({ book: 'Bet365', task: 'bet R$ 100 on NBA', target: 100, sport: 'Basketball', startDate: '2026-11-01', endDate: '2026-11-10', endTime: '18:00', rewardAmount: 20, added: ['x'] });
  if (!mission.ok) throw new Error(mission.error);
  await db.createMission(mission.value);
  // BT-93: a day's note
  await db.saveDayNote('2026-11-01', 'slow night\nonly NBA');
  // BT-138: a "Ladder ready" line dismissed
  await db.setLadderDismissed('dutch:dutch-1', true);
  await db.saveLadderSeed({ id: 'ro-wait', amount: 150, money: 'real', book: '', source: null, goalRungs: null, goalAmount: null, createdAt: '2026-12-19T10:00:00.000Z' });
  await db.savePlannedBet({ id: 'plan', selection: 'Lakers ML', odds: null, date: '2026-12-21', createdAt: '2026-12-20T10:00:00.000Z' });
  await db.savePlannedBet({ id: 'done', selection: 'Suns ML', odds: null, date: '2026-12-21', createdAt: '2026-12-20T10:00:00.000Z' });
  await db.deletePlannedBet('done', { skip: 'skip' });
  await db.saveSkippedBet(readSkipped({ id: 'skip', why: 'Odds melted', bet: { betText: 'Celtics ML', placedDate: '2026-12-21', legs: [] }, createdAt: '2026-12-21T10:00:00.000Z' })!);
  await db.changeWatched({ '2026-12-21|BOS vs LAL': true, '2026-12-21|MIA vs NYK': false });
  // BT-246: a result that came in by itself
  await (await db.db()).execute({ sql: 'INSERT INTO auto_results (id, data) VALUES (?, ?)', args: ['note', '{"id":"note"}'] });
  await (await db.db()).execute({ sql: 'INSERT INTO box_scores (id, data) VALUES (?, ?)', args: ['0022600010', '{"periods":4,"players":[]}'] });
  expect(await db.listSkippedBets()).toMatchObject([{ id: 'skip', why: 'Odds melted', bet: { stake: null, betText: 'Celtics ML' } }]);
  expect((await db.listBets()).some((b) => b.betText === 'Celtics ML')).toBe(false);
  // BT-111: a picture in a description (a blob: it travels as { $blob })
  const first = (await db.listBets())[0]!;
  await db.addPicture({ betId: first.id, slot: 'pre', data: 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', width: 1, height: 1 });
}

describe('backup and restore', () => {
  it('round trip: every kind of row comes back, and a backup of the restored database is byte-identical', async () => {
    await fill();
    const src = open('source.db');
    const first = formatBackup(await takeBackup(src));
    const names = parseBackup(first).tables.map((t) => t.name);
    expect(names).toEqual(expect.arrayContaining(['bets', 'legs', 'meta', 'money_entries', 'pp_batches', 'pp_legs', 'pp_tickets', 'game_links', 'dutch_notes', 'missions', 'day_notes', 'pictures', 'ladder_dismissed', 'ladder_seeds', 'planned_bets', 'planned_done', 'skipped_bets', 'auto_results', 'box_scores']));
    for (const t of parseBackup(first).tables.filter((x) => x.name !== 'meta')) expect(t.rows.length, t.name).toBeGreaterThan(0);

    // an unchanged database gives an identical file (stable row order), and taking it changed nothing
    expect(formatBackup(await takeBackup(src))).toBe(first);

    const fresh = open('fresh.db');
    const r = await restoreBackup(fresh, parseBackup(first));
    expect(r.rows).toBe(parseBackup(first).tables.reduce((s, t) => s + t.rows.length, 0));
    expect(formatBackup(await takeBackup(fresh))).toBe(first);
    expect((await fresh.execute("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'legs_bet'")).rows).toHaveLength(1);
  });

  it('refuses to restore into a database that has any row, and writes nothing', async () => {
    const b = parseBackup(formatBackup(await takeBackup(open('source.db'))));
    const target = open('busy.db');
    await target.execute('CREATE TABLE notes (id TEXT)');
    await target.execute("INSERT INTO notes VALUES ('keep')");
    await expect(restoreBackup(target, b)).rejects.toThrow(/refusing to restore: table notes/);
    const tables = (await target.execute("SELECT name FROM sqlite_master WHERE type = 'table'")).rows.map((x) => String(x.name));
    expect(tables).toEqual(['notes']);
  });

  it('a table added later is backed up and restored without touching the script, blobs and nulls included', async () => {
    const src = open('source.db');
    await src.execute('CREATE TABLE zz_later (id INTEGER PRIMARY KEY, data BLOB, note TEXT)');
    await src.execute({ sql: 'INSERT INTO zz_later VALUES (?, ?, ?)', args: [2, new Uint8Array([0, 255, 7]), null] });
    await src.execute({ sql: 'INSERT INTO zz_later VALUES (?, ?, ?)', args: [1, null, 'one'] });
    const text = formatBackup(await takeBackup(src));
    const t = parseBackup(text).tables.find((x) => x.name === 'zz_later')!;
    expect(t.rows).toEqual([[1, null, 'one'], [2, { $blob: 'AP8H' }, null]]);
    const fresh = open('fresh2.db');
    await restoreBackup(fresh, parseBackup(text));
    expect(formatBackup(await takeBackup(fresh))).toBe(text);
  });

  it('the command-line scripts back up and restore through TURSO_DATABASE_URL', () => {
    const tsx = join(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs');
    const out = join(dir, 'cli-backup.json');
    const run = (script: string, url: string, args: string[]) =>
      execFileSync(process.execPath, [tsx, `scripts/${script}`, ...args], { env: { ...process.env, TURSO_DATABASE_URL: url }, encoding: 'utf8', stdio: 'pipe' });
    expect(run('backup.ts', fileUrl('source.db'), [out])).toMatch(/backup: .*bets \d+/);
    const text = readFileSync(out, 'utf8');
    expect(run('restore.ts', fileUrl('cli.db'), [out])).toMatch(/restore: \d+ rows/);
    const again = join(dir, 'cli-again.json');
    run('backup.ts', fileUrl('cli.db'), [again]);
    expect(readFileSync(again, 'utf8')).toBe(text);
    // a second restore into the now-full database fails
    expect(() => run('restore.ts', fileUrl('cli.db'), [out])).toThrow();
    // a database file that does not exist is an error, not an empty backup
    expect(() => run('backup.ts', fileUrl('missing.db'), [join(dir, 'x.json')])).toThrow();
    writeFileSync(join(dir, 'bad.json'), '{"format":99}');
    expect(() => run('restore.ts', fileUrl('cli2.db'), [join(dir, 'bad.json')])).toThrow();
  }, 60_000);
});
