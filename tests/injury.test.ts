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
