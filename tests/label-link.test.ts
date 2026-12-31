// BT-86: a label can carry a link, typed or pasted after the #label.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { cleanLink, joinLabelLink, splitLabelLink } from '@/lib/labelLink';
import { parseSoloLine, planActuals, soloLine } from '@/lib/actuals';
import { readDutchPatch } from '@/lib/dutchNotes';
import { validateBet } from '@/lib/validate';
import { toCSV } from '@/lib/transfer';
import { bet, leg } from './helpers';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-labellink-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'l.db').replace(/\\/g, '/')}`;
const db = await import('@/lib/server/db');
afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

describe('reading "#label https://…"', () => {
  it('takes the web address out of the label as its link', () => {
    expect(splitLabelLink('lost by one https://www.sofascore.com/x?a=1')).toEqual({ label: 'lost by one', link: 'https://www.sofascore.com/x?a=1' });
    expect(splitLabelLink('https://a.com/1 lost by one')).toEqual({ label: 'lost by one', link: 'https://a.com/1' });
    expect(splitLabelLink('lost www.flashscore.com/m')).toEqual({ label: 'lost', link: 'https://www.flashscore.com/m' });
  });
  it('a label without a link is exactly as before', () => {
    expect(splitLabelLink('lost by one')).toEqual({ label: 'lost by one', link: '' });
    expect(splitLabelLink('  ')).toEqual({ label: '', link: '' });
  });
  it('a link typed alone gets its site as the label', () => {
    expect(splitLabelLink('https://www.sofascore.com/game')).toEqual({ label: 'sofascore.com', link: 'https://www.sofascore.com/game' });
  });
  it('from the solo line: what happened, #label, link', () => {
    const p = parseSoloLine('24 pts #lost by one https://a.com/g');
    expect(p.actual).toBe('24 pts');
    expect(splitLabelLink(p.label)).toEqual({ label: 'lost by one', link: 'https://a.com/g' });
    expect(soloLine(bet({ label: 'lost by one', labelLink: 'https://a.com/g', legs: [leg({ actual: '24 pts' })] }))).toBe('24 pts #lost by one https://a.com/g');
    expect(joinLabelLink('x', '')).toBe('x');
  });
  it('only http(s) addresses are kept', () => {
    expect(cleanLink('javascript:alert(1)')).toBe('');
    expect(cleanLink('ftp://a.com/x')).toBe('');
    expect(cleanLink('https://localhost')).toBe('');
    expect(cleanLink('http://a.com')).toBe('http://a.com');
  });
});

describe('saving', () => {
  it('the bet keeps its link; a link with no label is dropped', () => {
    const b = bet({ label: 'x' });
    const ok = validateBet({ ...b, labelLink: 'https://a.com/1' });
    expect(ok.ok && ok.value.labelLink).toBe('https://a.com/1');
    const none = validateBet({ ...b, label: '', labelLink: 'https://a.com/1' });
    expect(none.ok && none.value.labelLink).toBe('');
    const bad = validateBet({ ...b, labelLink: 'javascript:x' });
    expect(bad.ok && bad.value.labelLink).toBe('');
  });
  it('the editor patches only the bet it was typed on', () => {
    const b = bet({ id: 'a', label: 'x' });
    expect(planActuals([b], { label: 'x', labelLink: 'https://a.com', labelFor: ['a'] })).toEqual([{ id: 'a', patch: { labelLink: 'https://a.com' } }]);
    expect(planActuals([{ ...b, labelLink: 'https://a.com' }], { label: '', labelLink: 'https://a.com', labelFor: ['a'] })).toEqual([{ id: 'a', patch: { label: '', labelLink: '' } }]);
    expect(planActuals([b], { label: 'x', labelFor: ['a'] })).toEqual([]);
  });
  it('a dutch note takes a link (http(s) only)', () => {
    const p = readDutchPatch({ dutchId: 'd1', labelLink: 'https://a.com' });
    expect(p.ok && p.patch).toEqual({ labelLink: 'https://a.com' });
    const q = readDutchPatch({ dutchId: 'd1', labelLink: 'nope' });
    expect(q.ok && q.patch).toEqual({ labelLink: null });
  });
  it('CSV export has the link', () => {
    const csv = toCSV([bet({ label: 'x', labelLink: 'https://a.com' })]).split('\r\n');
    expect(csv[0]!.endsWith(',label_link,part,time_left,overtime,label_why,tv_game,special,confidence,confidence_at,had,label_reasons,min_in,label_injury,league,spot')).toBe(true);
    expect(csv[1]!.endsWith(',https://a.com,full,,,,0,,,,,,,,,')).toBe(true);
  });
});

describe('in the database', () => {
  it('stores a bet link and a dutch link, and changes / removes them', async () => {
    const v = validateBet({ ...bet({ label: 'x' }), labelLink: 'https://a.com/1' });
    if (!v.ok) throw new Error(v.error);
    const created = await db.createBet(v.value);
    expect((await db.getBet(created.id))!.labelLink).toBe('https://a.com/1');
    const v2 = validateBet({ ...created, labelLink: 'https://b.com/2' });
    if (!v2.ok) throw new Error(v2.error);
    expect((await db.updateBet(created, v2.value)).labelLink).toBe('https://b.com/2');
    await db.patchDutchNote('d9', { label: 'good', labelLink: 'https://c.com' });
    expect((await db.listDutchNotes()).find((n) => n.dutchId === 'd9')).toMatchObject({ label: 'good', labelLink: 'https://c.com' });
    await db.patchDutchNote('d9', { labelLink: null });
    expect((await db.listDutchNotes()).find((n) => n.dutchId === 'd9')!.labelLink).toBeNull();
  });
});

describe('editing a bet elsewhere keeps its link', () => {
  it('the full form (which has no link field) keeps it while the label stays; clearing the label drops it', async () => {
    const { editPatch, formFromBet, formToBet } = await import('@/lib/form');
    const b = bet({ label: 'x', labelLink: 'https://a.com' });
    const v = formToBet(formFromBet(b));
    if (!v.ok) throw new Error(v.error);
    expect(editPatch(b, v.value).labelLink).toBe('https://a.com');
    const cleared = formToBet({ ...formFromBet(b), label: '' });
    if (!cleared.ok) throw new Error(cleared.error);
    expect(editPatch(b, cleared.value).labelLink).toBe('');
  });
  it('editing a dutch keeps each split its link', async () => {
    const { editDutchDraft, planDutchEdit } = await import('@/lib/dutch');
    const { dutchBets } = await import('./helpers');
    const b = dutchBets('d1', [
      { odds: 2, stake: 50, label: 'x', labelLink: 'https://a.com', legs: [leg({ selection: 'Home', game: 'A vs B', market: '1X2' })] },
      { odds: 2, stake: 50, legs: [leg({ selection: 'Away', game: 'A vs B', market: '1X2' })] },
    ]);
    const v = planDutchEdit(editDutchDraft(b), b, '', 'd1', '2026-11-22');
    if (!v.ok) throw new Error(v.error);
    expect(v.plan.updates.find((u) => u.id === b[0]!.id)!.patch.labelLink).toBe('https://a.com');
  });
});
