// BT-93: the day_notes table: save, change, remove (empty text), import without overwriting, backup and restore.
import { createClient } from '@libsql/client';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-daynotes-'));
const url = (name: string) => `file:${join(dir, name).replace(/\\/g, '/')}`;
process.env.TURSO_DATABASE_URL = url('d.db');
const db = await import('@/lib/server/db');
const { formatBackup, parseBackup, restoreBackup, takeBackup } = await import('../scripts/backup-lib');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

describe('day notes in the database', () => {
  it('saves, changes and removes a day note (empty text removes it)', async () => {
    expect(await db.listDayNotes()).toEqual([]);
    expect(await db.saveDayNote('2026-12-10', '  tilted after the 2nd half\r\nstop at 3 bets  \n\n')).toEqual({ date: '2026-12-10', text: '  tilted after the 2nd half\nstop at 3 bets' });
    expect(await db.listDayNotes()).toEqual([{ date: '2026-12-10', text: '  tilted after the 2nd half\nstop at 3 bets' }]);
    await db.saveDayNote('2026-12-10', 'changed');
    await db.saveDayNote('2026-12-09', 'other day');
    expect(await db.listDayNotes()).toEqual([
      { date: '2026-12-09', text: 'other day' },
      { date: '2026-12-10', text: 'changed' },
    ]);
    await db.saveDayNote('2026-12-09', '   \n ');
    expect(await db.listDayNotes()).toEqual([{ date: '2026-12-10', text: 'changed' }]);
  });

  it('import adds only the days with no note here, never overwriting', async () => {
    const r = await db.importDayNotes([
      { date: '2026-12-10', text: 'from the file' },
      { date: '2026-12-01', text: 'new day' },
    ]);
    expect(r).toEqual({ added: 1, skipped: 1 });
    expect(await db.listDayNotes()).toEqual([
      { date: '2026-12-01', text: 'new day' },
      { date: '2026-12-10', text: 'changed' },
    ]);
  });

  it('the nightly backup carries the notes and a restore brings them back', async () => {
    const src = createClient({ url: url('d.db') });
    const backup = parseBackup(formatBackup(await takeBackup(src)));
    const t = backup.tables.find((x) => x.name === 'day_notes')!;
    expect(t.rows.map((r) => r.slice(0, 2))).toEqual([
      ['2026-12-01', 'new day'],
      ['2026-12-10', 'changed'],
    ]);
    const fresh = createClient({ url: url('fresh.db') });
    await restoreBackup(fresh, backup);
    const back = await fresh.execute('SELECT date, text FROM day_notes ORDER BY date');
    expect(back.rows.map((r) => [r.date, r.text])).toEqual([
      ['2026-12-01', 'new day'],
      ['2026-12-10', 'changed'],
    ]);
    src.close();
    fresh.close();
  });
});
