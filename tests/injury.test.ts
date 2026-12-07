// The injury label: its spellings, the word of comfort, and the tally in the chip's tooltip.
import { describe, expect, it } from 'vitest';
import { INJURY_LINES, injuryLine, injuryTally, injuryTitle, isInjuryLabel } from '@/lib/injury';
import { formatMoney } from '@/lib/money';
import { bet } from './helpers';

describe('isInjuryLabel', () => {
  it('matches the spellings, case and accents ignored', () => {
    for (const l of ['injury', 'Injury', ' INJURED ', 'inj', 'lesão', 'Lesao', 'hurt']) expect(isInjuryLabel(l)).toBe(true);
  });
  it('leaves other labels alone', () => {
    for (const l of ['', 'lost by one', 'injury time goal', 'bad beat']) expect(isInjuryLabel(l)).toBe(false);
  });
});

describe('injuryLine', () => {
  it('is one of the lines, and the same for the same bet', () => {
    expect(INJURY_LINES).toContain(injuryLine('abc'));
    expect(injuryLine('abc')).toBe(injuryLine('abc'));
  });
});

describe('injuryTally', () => {
  const a = bet({ label: 'injury', result: 'lost', stake: 50, placedDate: '2026-11-02' });
  const b = bet({ label: 'Injured', result: 'lost', stake: 30, placedDate: '2026-11-01' });
  // a dutch counts once; its won split offsets its lost one
  const d1 = bet({ label: 'injury', result: 'lost', stake: 40, dutchId: 'd', placedDate: '2026-11-03' });
  const d2 = bet({ label: 'injury', result: 'won', stake: 20, odds: 2, dutchId: 'd', placedDate: '2026-11-03' });
  const hypo = bet({ label: 'injury', result: 'lost', stake: 999, money: 'hypothetical', placedDate: '2026-11-04' });
  const pending = bet({ label: 'injury', stake: 70, placedDate: '2026-11-05' });
  const other = bet({ label: 'bad beat', result: 'lost', stake: 10 });
  const t = injuryTally([a, b, d1, d2, hypo, pending, other]);

  it('rows oldest first, a dutch once', () => {
    expect(t.rows).toEqual([`b:${b.id}`, `b:${a.id}`, 'd:d', `b:${hypo.id}`, `b:${pending.id}`]);
  });
  it('cost is real settled money only', () => {
    expect(t.cost).toBe(-50 - 30 - 40 + 20);
  });
  it('the tooltip says which injury and what they cost', () => {
    const title = injuryTitle([a], t, (n) => formatMoney(n));
    expect(title.split('\n')[0]).toBe(injuryLine(a.id));
    expect(title).toContain('The 2nd bet an injury has taken out (of 5)');
    expect(title).toContain(`injuries have cost you ${formatMoney(100)}`);
    expect(injuryTitle([d2], t, String)).toContain('The 3rd bet');
  });
});

// One injury per row: the label can sit on a bet, on the dutch or on the rollover, and several can say it at once.
describe('injuryTally: an injury is counted once', () => {
  const note = (id: string, label: string) => ({ [id]: { dutchId: id, label, preAnalysis: '', liveAnalysis: '', postAnalysis: '' } });
  const r1 = bet({ rolloverId: 'ro-1', result: 'won', banked: true, stake: 100, odds: 1.5, placedDate: '2026-12-01' });
  const r2 = bet({ rolloverId: 'ro-1', result: 'lost', stake: 150, placedDate: '2026-12-02' });

  it('a label on the rollover covers its bets: one row, the rollover’s net', () => {
    const t = injuryTally([r1, r2], note('ro-1', 'Injury'));
    expect(t.rows).toEqual(['r:ro-1']);
    expect(t.cost).toBe(-100);
    expect(injuryTitle([r1, r2], t, String)).toContain('The 1st bet an injury has taken out (of 1)');
  });
  it('the rollover and a bet in it both labelled: still one row, the money once', () => {
    const t = injuryTally([r1, { ...r2, label: 'injured' }], note('ro-1', 'injury'));
    expect(t.rows).toEqual(['r:ro-1']);
    expect(t.cost).toBe(-100);
  });
  it('two bets of one rollover labelled, the rollover not: one row', () => {
    const t = injuryTally([{ ...r1, label: 'injury' }, { ...r2, label: 'injury' }]);
    expect(t.rows).toEqual(['r:ro-1']);
    expect(t.cost).toBe(-100);
  });
  it('a label on the dutch covers its splits', () => {
    const d1 = bet({ dutchId: 'd', result: 'lost', stake: 40 });
    const d2 = bet({ dutchId: 'd', result: 'won', stake: 20, odds: 2 });
    const t = injuryTally([d1, d2, bet({ result: 'lost', stake: 5 })], note('d', 'injury'));
    expect(t.rows).toEqual(['d:d']);
    expect(t.cost).toBe(-40 + 20);
  });
  it('a dutch and the shot its split started are one row, even with both labelled', () => {
    const s1 = bet({ dutchId: 'd', rolloverId: 'ro-2', result: 'won', banked: true, stake: 60, odds: 2, placedDate: '2026-12-03' });
    const s2 = bet({ dutchId: 'd', result: 'lost', stake: 40, placedDate: '2026-12-03' });
    const next = bet({ rolloverId: 'ro-2', result: 'lost', stake: 120, label: 'injury', placedDate: '2026-12-04' });
    const t = injuryTally([s1, s2, next], { ...note('d', 'injury'), ...note('ro-2', 'injury') });
    expect(t.rows).toEqual(['d:d']);
    expect(t.cost).toBe(60 - 40 - 120);
    expect(new Set([s1, s2, next].map((b) => t.rowOf.get(b.id)))).toEqual(new Set(['d:d']));
  });
});
