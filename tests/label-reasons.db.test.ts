// BT-216: UNDENIABLE BULLSHIT with its reasons (a list saved with the label), and "Blowout".
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { planActuals } from '@/lib/actuals';
import { buildIndex, suggest } from '@/lib/autocomplete';
import { toDutchNotes } from '@/lib/dutchNotes';
import { editPatch, formFromBet, formToBet } from '@/lib/form';
import { cleanReasons, isBlowoutLabel, isBullshitLabel, reasonChoices, whyText } from '@/lib/labelReasons';
import { BLOWOUT_LABEL, BULLSHIT_LABEL } from '@/lib/labelStarters';
import { toneOf } from '@/lib/labelTone';
import { buildExport, parseImport, toCSV } from '@/lib/transfer';
import { validateBet } from '@/lib/validate';
import { bet, leg } from './helpers';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-reasons-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'r.db').replace(/\\/g, '/')}`;
const db = await import('@/lib/server/db');
afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const BUILT_IN = ['Shockingly bad field goal percentage', 'Foul trouble', 'Unexpected blowout'];
const valid = (over: Record<string, unknown>) => {
  const v = validateBet({ ...bet({ label: BULLSHIT_LABEL }), ...over });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};

describe('the two labels', () => {
  it('are offered on every sport and market, red, also when the list is full, and push no other label out', () => {
    const many = buildIndex(Array.from({ length: 12 }, (_, i) => bet({ label: `label ${i}`, legs: [leg({ sport: 'NBA', market: 'ML' })] })));
    for (const [sport, market] of [['NBA', 'ML'], ['Football', 'pts'], ['', '']]) {
      const out = suggest(many, 'label', '', { sport, market });
      expect(out).toEqual(expect.arrayContaining([BULLSHIT_LABEL, BLOWOUT_LABEL]));
      expect(out.filter((l) => l.startsWith('label')).length).toBeLessThanOrEqual(7);
    }
    expect(suggest(many, 'label', '', { sport: 'NBA', market: 'ML' }).filter((l) => l.startsWith('label'))).toHaveLength(7);
    expect([toneOf({}, BULLSHIT_LABEL), toneOf({}, BLOWOUT_LABEL)]).toEqual(['negative', 'negative']);
  });

  it('a "blowout" typed by hand before reads as the label, in any case', () => {
    for (const l of ['blowout', 'BLOWOUT', ' Blow-out ', 'blówout']) expect(isBlowoutLabel(l), l).toBe(true);
    expect(isBlowoutLabel('Unexpected blowout')).toBe(false);
    expect(isBullshitLabel('undeniable  bullshit')).toBe(true);
    const old = buildIndex([bet({ label: 'blowout' })]);
    expect(suggest(old, 'label', 'blow', {})).toEqual([BLOWOUT_LABEL]);
  });
});

describe('the reasons', () => {
  it('are a clean list: each once, ready-made ones in their own spelling', () => {
    expect(cleanReasons(['foul  TROUBLE', 'Foul trouble', ' refs\nasleep ', '', 4])).toEqual(['Foul trouble', 'refs asleep']);
    expect(cleanReasons('["Foul trouble"]')).toEqual(['Foul trouble']);
    expect([cleanReasons('x'), cleanReasons(null)]).toEqual([[], []]);
  });

  it('a typed one is offered from then on, whether it was on a bet or on a dutch as a whole', () => {
    expect(reasonChoices([])).toEqual(BUILT_IN);
    const bets = [bet({ label: BULLSHIT_LABEL, labelReasons: ['Foul trouble', 'refs asleep'] })];
    const notes = toDutchNotes([{ dutchId: 'd', label: BULLSHIT_LABEL, labelReasons: ['Refs asleep', 'rim was tilted'], preAnalysis: '', liveAnalysis: '', postAnalysis: '' }]);
    expect(reasonChoices(bets, notes)).toEqual([...BUILT_IN, 'refs asleep', 'rim was tilted']);
  });

  it('show on hover with the free words, only under their label', () => {
    expect(whyText(BULLSHIT_LABEL, ['Foul trouble', 'refs asleep'], 'out in 9 min')).toBe('Foul trouble · refs asleep · out in 9 min');
    expect(whyText('lost by one', ['Foul trouble'], 'so close')).toBe('so close');
  });

  it('go with their label: another label has none', () => {
    expect(valid({ labelReasons: ['Foul trouble'] }).labelReasons).toEqual(['Foul trouble']);
    expect(valid({ label: 'lost by one', labelReasons: ['Foul trouble'] }).labelReasons).toEqual([]);
    const a = bet({ id: 'a', label: BULLSHIT_LABEL, labelReasons: ['Foul trouble'] });
    expect(planActuals([a], { label: BULLSHIT_LABEL, labelReasons: ['Foul trouble', 'x'], labelFor: ['a'] })).toEqual([{ id: 'a', patch: { labelReasons: ['Foul trouble', 'x'] } }]);
    expect(planActuals([a], { label: 'x', labelReasons: ['Foul trouble'], labelFor: ['a'] })).toEqual([{ id: 'a', patch: { label: 'x', labelReasons: [] } }]);
  });

  it('are saved, edited and cleared on a bet, through the form, a file and the CSV', async () => {
    const one = await db.createBet(valid({ labelReasons: ['Foul trouble', 'refs asleep'] }));
    expect((await db.getBet(one.id))!.labelReasons).toEqual(['Foul trouble', 'refs asleep']);
    const v = formToBet({ ...formFromBet(one), labelReasons: ['Unexpected blowout'] });
    if (!v.ok) throw new Error(v.error);
    const edited = await db.updateBet(one, editPatch(one, v.value));
    expect(edited.labelReasons).toEqual(['Unexpected blowout']);
    const back = parseImport(JSON.parse(JSON.stringify(buildExport([edited], '0.0.0'))));
    if (!back.ok) throw new Error(back.error);
    expect(back.bets[0]!.input.labelReasons).toEqual(['Unexpected blowout']);
    expect(toCSV([edited]).split('\r\n')[1]!.endsWith(',Unexpected blowout,,,,')).toBe(true);
    expect((await db.updateBet(edited, valid({ ...edited, labelReasons: [] }))).labelReasons).toEqual([]);
  });

  it('are saved on a dutch as a whole, and go when its label changes', async () => {
    await db.patchDutchNote('d1', { label: BULLSHIT_LABEL, labelReasons: ['Foul trouble'] });
    expect((await db.listDutchNotes())[0]).toMatchObject({ label: BULLSHIT_LABEL, labelReasons: ['Foul trouble'] });
    await db.patchDutchNote('d1', { label: BLOWOUT_LABEL });
    expect((await db.listDutchNotes())[0]).toMatchObject({ label: BLOWOUT_LABEL, labelReasons: null });
  });
});
