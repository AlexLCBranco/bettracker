// BT-73: a dutch's own label and notes, apart from its splits'.
import { describe, expect, it } from 'vitest';
import { applyDutchPatch, dutchLabel, dutchTexts, emptyDutchNote, planDutchLabel, planRolloverLabel, readDutchPatch, revertDutchPatch, rolloverLabel } from '@/lib/dutchNotes';
import { buildExport, parseImport } from '@/lib/transfer';
import { dutchBets } from './helpers';

describe('the dutch label', () => {
  it('is its own; a split label is not the dutch label', () => {
    const bets = dutchBets('d', [{ label: 'mine' }, {}]);
    expect(dutchLabel(undefined, bets)).toBe('');
    expect(dutchLabel({ ...emptyDutchNote('d'), label: 'whole thing' }, bets)).toBe('whole thing');
  });
  it('a dutch labelled before BT-73 (every split has the label) still reads it, until the dutch gets its own', () => {
    const old = dutchBets('d', [{ label: 'Lost by one' }, { label: 'lost by one' }]);
    expect(dutchLabel(undefined, old)).toBe('Lost by one');
    // notes written first: the label was never set on the dutch, so the shared one still shows
    expect(dutchLabel({ ...emptyDutchNote('d'), preAnalysis: 'x' }, old)).toBe('Lost by one');
    // cleared on the dutch: it stays cleared
    expect(dutchLabel({ ...emptyDutchNote('d'), label: '' }, old)).toBe('');
  });
  it('saving on the dutch never touches a split label of its own', () => {
    const bets = dutchBets('d', [{ label: 'split one' }, {}]);
    expect(planDutchLabel(undefined, bets, '  bad   read ')).toEqual({ label: 'bad read', clear: [] });
    expect(planDutchLabel({ ...emptyDutchNote('d'), label: 'bad read' }, bets, 'bad read')).toBeNull();
  });
  it('editing an old shared label moves it up to the dutch (the splits hand it over)', () => {
    const old = dutchBets('d', [{ label: 'late scratch' }, { label: 'late scratch' }]);
    expect(planDutchLabel(undefined, old, 'late scratch')).toBeNull();
    expect(planDutchLabel(undefined, old, 'injury')).toEqual({ label: 'injury', clear: old.map((b) => b.id) });
    expect(planDutchLabel(undefined, old, '')).toEqual({ label: '', clear: old.map((b) => b.id) });
  });
});

describe('the rollover label', () => {
  it('is only what was typed on the rollover: a label its bets share is theirs', () => {
    expect(rolloverLabel(undefined)).toBe('');
    expect(rolloverLabel({ ...emptyDutchNote('ro-1'), preAnalysis: 'x' })).toBe('');
    expect(rolloverLabel({ ...emptyDutchNote('ro-1'), label: 'injury' })).toBe('injury');
  });
  it('saving it never touches a bet', () => {
    expect(planRolloverLabel(undefined, '  bad   read ')).toEqual({ label: 'bad read', clear: [] });
    expect(planRolloverLabel({ ...emptyDutchNote('ro-1'), label: 'bad read' }, 'bad read ')).toBeNull();
    expect(planRolloverLabel({ ...emptyDutchNote('ro-1'), label: 'bad read' }, '')).toEqual({ label: '', clear: [] });
    expect(planRolloverLabel(undefined, ' ')).toBeNull();
  });
});

describe('storing and reading', () => {
  it('a patch changes only the fields it names, and undoes back', () => {
    const a = applyDutchPatch(undefined, 'd', { preAnalysis: 'why' });
    expect(a).toEqual({ dutchId: 'd', label: null, name: null, type: null, labelLink: null, labelReasons: null, labelInjury: null, preAnalysis: 'why', liveAnalysis: '', postAnalysis: '' });
    const b = applyDutchPatch(a, 'd', { label: 'x' });
    expect(b.preAnalysis).toBe('why');
    expect(applyDutchPatch(b, 'd', revertDutchPatch(a, 'd', { label: 'x' }))).toEqual(a);
    expect(dutchTexts(undefined)).toEqual({ preAnalysis: '', liveAnalysis: '', postAnalysis: '' });
  });
  it('checks what the browser sends', () => {
    expect(readDutchPatch({ label: 'x' }).ok).toBe(false);
    expect(readDutchPatch({ dutchId: 'd-1', label: '  a   b ', postAnalysis: ' after ' })).toEqual({ ok: true, dutchId: 'd-1', patch: { label: 'a b', postAnalysis: 'after' } });
    expect(readDutchPatch({ dutchId: 'd-1', label: null })).toEqual({ ok: true, dutchId: 'd-1', patch: { label: null } });
  });
  it('export and import carry them; an older file has none', () => {
    const note = { dutchId: 'd', label: 'whole thing', preAnalysis: 'pre', liveAnalysis: '', postAnalysis: 'post' };
    const back = parseImport(JSON.parse(JSON.stringify(buildExport(dutchBets('d', [{}, {}]), '0.109.0', undefined, [], [], [note]))));
    expect(back).toMatchObject({ ok: true, dutchNotes: [note] });
    expect(parseImport({ format: 'bettracker-export', formatVersion: 1, bets: [] })).toMatchObject({ ok: true, dutchNotes: [] });
    expect(parseImport({ format: 'bettracker-export', formatVersion: 1, bets: [], dutchNotes: [note, note] })).toMatchObject({ ok: false });
  });
});
