// BT-110: any label can carry a short "why" of its own on one bet; the coaching label is always offered.
import { createClient, type Client } from '@libsql/client';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildIndex, suggest } from '@/lib/autocomplete';
import { planActuals } from '@/lib/actuals';
import { COACHING_LABEL } from '@/lib/labelStarters';
import { toneOf } from '@/lib/labelTone';
import { cleanWhy } from '@/lib/labelWhy';
import { editPatch, formFromBet, formToBet } from '@/lib/form';
import { buildExport, parseImport, toCSV } from '@/lib/transfer';
import { validateBet } from '@/lib/validate';
import { formatBackup, parseBackup, restoreBackup, takeBackup } from '../scripts/backup-lib';
import { bet, leg } from './helpers';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-labelwhy-'));
const fileUrl = (name: string) => `file:${join(dir, name).replace(/\\/g, '/')}`;
process.env.TURSO_DATABASE_URL = fileUrl('w.db');
const db = await import('@/lib/server/db');
const clients: Client[] = [];
afterAll(() => {
  for (const c of clients) c.close();
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const valid = (over: Record<string, unknown>) => {
  const v = validateBet({ ...bet({ label: COACHING_LABEL }), ...over });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};

describe('BT-110: the coaching label', () => {
  it('is offered on every sport and market, in capitals, also when the list is full; red', () => {
    const many = buildIndex(Array.from({ length: 12 }, (_, i) => bet({ label: `label ${i}`, legs: [leg({ sport: 'NBA', market: 'ML' })] })));
    for (const [sport, market] of [['NBA', 'ML'], ['Football', 'ML'], ['NBA', 'pts'], ['', '']]) {
      const out = suggest(many, 'label', '', { sport, market });
      expect(out, `${sport} ${market}`).toContain(COACHING_LABEL);
      expect(out.length).toBeLessThanOrEqual(10); // BT-216: its two labels come on top of the 8
    }
    expect(suggest(many, 'label', 'coaching', {})).toEqual([COACHING_LABEL]);
    expect(suggest(many, 'label', 'label 1', {})).not.toContain(COACHING_LABEL);
    expect(toneOf({}, COACHING_LABEL)).toBe('negative');
  });
});

describe('BT-110: a label why', () => {
  it('is one line, at most 200 characters, and goes with its label', () => {
    expect(cleanWhy('  pulled  the starters\nwith 3 min left ')).toBe('pulled the starters with 3 min left');
    expect(cleanWhy('x'.repeat(300))).toHaveLength(200);
    expect(cleanWhy(5)).toBe('');
    expect(valid({ labelWhy: 'no timeout' }).labelWhy).toBe('no timeout');
    expect(valid({ label: '', labelWhy: 'no timeout' }).labelWhy).toBe('');
  });

  it('the T editor sets, edits and clears it on that bet only; clearing the label clears it', () => {
    const a = bet({ id: 'a', label: 'x', labelWhy: 'old' });
    expect(planActuals([a], { label: 'x', labelWhy: 'new one', labelFor: ['a'] })).toEqual([{ id: 'a', patch: { labelWhy: 'new one' } }]);
    expect(planActuals([a], { label: 'x', labelWhy: '', labelFor: ['a'] })).toEqual([{ id: 'a', patch: { labelWhy: '' } }]);
    expect(planActuals([a], { label: '', labelWhy: 'old', labelFor: ['a'] })).toEqual([{ id: 'a', patch: { label: '', labelWhy: '' } }]);
    expect(planActuals([a], { label: 'x', labelWhy: 'old', labelFor: ['a'] })).toEqual([]);
  });

  it('the bet form keeps it through an edit', () => {
    const b = bet({ label: COACHING_LABEL, labelWhy: 'iso ball at the end' });
    const f = formFromBet(b);
    expect(f.labelWhy).toBe('iso ball at the end');
    const v = formToBet({ ...f, labelWhy: 'changed' });
    if (!v.ok) throw new Error(v.error);
    expect(editPatch(b, v.value).labelWhy).toBe('changed');
  });

  it('is saved, edited and cleared per bet in the database', async () => {
    const one = await db.createBet(valid({ labelWhy: 'benched the hot hand' }));
    const two = await db.createBet(valid({ labelWhy: '' }));
    expect((await db.getBet(one.id))!.labelWhy).toBe('benched the hot hand');
    expect((await db.getBet(two.id))!.labelWhy).toBe('');
    const edited = await db.updateBet(one, valid({ ...one, labelWhy: 'benched him for 8 min' }));
    expect(edited.labelWhy).toBe('benched him for 8 min');
    expect((await db.updateBet(edited, valid({ ...edited, labelWhy: '' }))).labelWhy).toBe('');
    expect((await db.getBet(two.id))!.labelWhy).toBe('');
  });

  it('is kept through export → import and in the CSV', async () => {
    const b = await db.createBet(valid({ labelWhy: 'no timeout, 10-0 run' }));
    const file = JSON.parse(JSON.stringify(buildExport([b], '0.0.0')));
    const back = parseImport(file);
    if (!back.ok) throw new Error(back.error);
    expect(back.bets[0]!.input.labelWhy).toBe('no timeout, 10-0 run');
    const csv = toCSV([b]).split('\r\n');
    expect(csv[0]!.endsWith(',overtime,label_why,tv_game,special,confidence,confidence_at,had,label_reasons,min_in,label_injury,league,spot')).toBe(true);
    expect(csv[1]!.endsWith(',"no timeout, 10-0 run",0,,,,,,,,,')).toBe(true);
  });

  it('is kept through backup → restore', async () => {
    const b = await db.createBet(valid({ labelWhy: 'played the starters up 30' }));
    const src = createClient({ url: fileUrl('w.db') });
    const fresh = createClient({ url: fileUrl('fresh.db') });
    clients.push(src, fresh);
    await restoreBackup(fresh, parseBackup(formatBackup(await takeBackup(src))));
    const row = (await fresh.execute({ sql: 'SELECT label_why FROM bets WHERE id = ?', args: [b.id] })).rows[0]!;
    expect(row.label_why).toBe('played the starters up 30');
  });
});
