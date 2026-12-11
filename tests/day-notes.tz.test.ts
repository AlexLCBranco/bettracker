// BT-93: a day's note: its day key (the app's day ends at 05:00), how it is cleaned, shown and carried by export.
import { describe, expect, it } from 'vitest';
import { cleanNote, firstLine, noteDay, readDayNote, toDayNotes, withNote } from '@/lib/dayNotes';
import { buildExport, parseImport } from '@/lib/transfer';

describe('day notes', () => {
  it("a note written before 05:00 belongs to the day before (BT-43's day)", () => {
    expect(noteDay(new Date(2026, 11, 11, 4, 59))).toBe('2026-12-10');
    expect(noteDay(new Date(2026, 11, 11, 5, 0))).toBe('2026-12-11');
    expect(noteDay(new Date(2026, 11, 11, 0, 30))).toBe('2026-12-10');
    expect(noteDay(new Date(2026, 11, 11, 23, 59))).toBe('2026-12-11');
    // across a month and a year
    expect(noteDay(new Date(2027, 0, 1, 2, 0))).toBe('2026-12-31');
  });

  it('cleans line ends and blank ends; empty text means no note', () => {
    expect(cleanNote('a\r\nb\r')).toBe('a\nb');
    expect(cleanNote('\n\n  x  \n\n')).toBe('  x');
    expect(cleanNote('   \n ')).toBe('');
  });

  it('shows the first line that has text', () => {
    expect(firstLine('\n  stop at 3 bets \nthen sleep')).toBe('stop at 3 bets');
    expect(firstLine('')).toBe('');
  });

  it('withNote sets, changes and removes a day without touching the others', () => {
    const a = withNote({}, '2026-12-10', 'one');
    expect(a).toEqual({ '2026-12-10': 'one' });
    const b = withNote(a, '2026-12-09', 'two');
    expect(withNote(b, '2026-12-10', '  ')).toEqual({ '2026-12-09': 'two' });
    expect(a).toEqual({ '2026-12-10': 'one' });
    expect(toDayNotes([{ date: '2026-12-10', text: 'x' }, { date: '2026-12-11', text: '' }])).toEqual({ '2026-12-10': 'x' });
  });

  it('reads a note from the outside: a valid date and text only', () => {
    expect(readDayNote({ date: '2026-12-10', text: 'ok' })).toEqual({ ok: true, value: { date: '2026-12-10', text: 'ok' } });
    expect(readDayNote({ date: '10/12/2026', text: 'ok' }).ok).toBe(false);
    expect(readDayNote({ date: '2026-02-30', text: 'ok' }).ok).toBe(false);
    expect(readDayNote({ date: '2026-12-10', text: 3 }).ok).toBe(false);
    expect(readDayNote(null).ok).toBe(false);
  });

  it('the JSON export carries the notes and an import reads them back; older files have none', () => {
    const file = JSON.parse(JSON.stringify(buildExport([], '0.134.0', '2026-12-11T00:00:00.000Z', [], [], [], [], [{ date: '2026-12-10', text: 'a\nb' }])));
    const p = parseImport(file);
    expect(p.ok && p.dayNotes).toEqual([{ date: '2026-12-10', text: 'a\nb' }]);
    const old = parseImport({ ...file, dayNotes: undefined });
    expect(old.ok && old.dayNotes).toEqual([]);
    const twice = parseImport({ ...file, dayNotes: [{ date: '2026-12-10', text: 'a' }, { date: '2026-12-10', text: 'b' }] });
    expect(twice).toEqual({ ok: false, error: 'Day note 2: the day 2026-12-10 appears twice' });
  });
});
