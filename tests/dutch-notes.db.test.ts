// BT-73: the dutch_notes table: saved by patch, imported without overwriting, and in the nightly backup.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-dutchnotes-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'd.db').replace(/\\/g, '/')}`;
const db = await import('@/lib/server/db');
const { takeBackup } = await import('../scripts/backup-lib');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

describe('dutch notes in the database', () => {
  it('stores a label and notes field by field, and reads them back', async () => {
    expect(await db.listDutchNotes()).toEqual([]);
    await db.patchDutchNote('d1', { preAnalysis: 'both sides of Franz' });
    expect(await db.listDutchNotes()).toEqual([{ dutchId: 'd1', label: null, name: null, type: null, labelLink: null, labelReasons: null, labelInjury: null, preAnalysis: 'both sides of Franz', liveAnalysis: '', postAnalysis: '' }]);
    await db.patchDutchNote('d1', { label: 'good read' });
    expect((await db.listDutchNotes())[0]).toMatchObject({ label: 'good read', preAnalysis: 'both sides of Franz' });
  });
  it('import adds only the dutches with no note here', async () => {
    const r = await db.importDutchNotes([
      { dutchId: 'd1', label: 'other', preAnalysis: '', liveAnalysis: '', postAnalysis: '' },
      { dutchId: 'd2', label: 'new', preAnalysis: '', liveAnalysis: 'l', postAnalysis: '' },
    ]);
    expect(r).toEqual({ added: 1, skipped: 1 });
    expect((await db.listDutchNotes()).map((n) => n.label)).toEqual(['good read', 'new']);
  });
  it('the nightly backup has the table', async () => {
    const t = (await takeBackup(await db.db())).tables.find((x) => x.name === 'dutch_notes');
    expect(t?.rows.length).toBe(2);
    expect(await db.deleteDutchNote('d2')).toBe(true);
  });
});
