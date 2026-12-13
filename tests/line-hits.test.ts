// BT-96: missed by 1 / exactly on the line, from the selection's line and the leg's final number.
import { describe, expect, it } from 'vitest';
import { lineMargin, lineOf, lineReport } from '@/lib/lineHits';
import { bet, dutchBets, leg } from './helpers';

const margin = (selection: string, got: number) => lineMargin(lineOf(selection)!, got);

describe('lineOf / lineMargin', () => {
  it('a 30+ line: 29 missed by 1, 30 exactly, 31 neither', () => {
    expect(margin('Wemby 30+ pts', 29)).toBe('missed-by-1');
    expect(margin('Wemby 30+ pts', 30)).toBe('exactly');
    expect(margin('Wemby 30+ pts', 31)).toBeNull();
    // a bare line is a "+" line
    expect(margin('Wemby 30 pts', 29)).toBe('missed-by-1');
    expect(margin('Wemby 30 pts', 30)).toBe('exactly');
  });

  it('over 24.5: 24 missed by 1, 25 exactly', () => {
    expect(margin('over 24.5', 24)).toBe('missed-by-1');
    expect(margin('Over 24,5 pts', 25)).toBe('exactly');
    expect(margin('over 24.5', 23)).toBeNull();
  });

  it('an under mirrors it: under 9.5 with 10 missed by 1, 9 exactly', () => {
    expect(margin('Sabonis under 9.5 reb', 10)).toBe('missed-by-1');
    expect(margin('Sabonis under 9.5 reb', 9)).toBe('exactly');
    expect(margin('Sabonis under 9.5 reb', 8)).toBeNull();
  });

  it('no line, no margin', () => {
    expect(lineOf('Lakers')).toBeNull();
    expect(lineOf('Kings +8,5')).toBeNull();
  });
});

describe('lineReport', () => {
  it('counts settled line legs; a leg with no final number is left out and listed as missing', () => {
    const a = bet({ result: 'lost', legs: [leg({ selection: 'Shai 30+ pts', actual: '29' })] });
    const b = bet({ result: 'won', legs: [leg({ selection: 'over 24.5', actual: '25 pts' })] });
    const c = bet({ result: 'won', legs: [leg({ selection: 'Jokic 10+ ast', actual: '' })] });
    const d = bet({ result: 'pending', legs: [leg({ selection: 'Jokic 10+ ast', actual: '9' })] });
    const e = bet({ result: 'won', legs: [leg({ selection: 'Lakers', actual: '110' })] });
    const r = lineReport([a, b, c, d, e]);
    expect(r.total).toBe(3);
    expect(r.counted).toBe(2);
    expect(r.missedBy1.map((x) => x.bet.id)).toEqual([a.id]);
    expect(r.exactly.map((x) => x.bet.id)).toEqual([b.id]);
    expect(r.missing.map((x) => x.bet.id)).toEqual([c.id]);
  });

  it('combination legs count one by one; a leg a dutch shares counts once', () => {
    const combo = bet({
      type: 'combination',
      result: 'lost',
      legs: [leg({ selection: 'A 20+ pts', actual: '19', result: 'lost' }), leg({ selection: 'B 5+ ast', actual: '5', result: 'won' })],
    });
    const shared = { game: 'G', selection: 'C 8+ reb', actual: '7', result: 'lost' as const };
    const dutch = dutchBets('d1', [
      { type: 'combination', result: 'lost', legs: [leg(shared), leg({ selection: 'X' })] },
      { type: 'combination', result: 'lost', legs: [leg(shared), leg({ selection: 'Y' })] },
    ]);
    const r = lineReport([combo, ...dutch]);
    expect(r.total).toBe(3);
    expect(r.missedBy1).toHaveLength(2);
    expect(r.exactly).toHaveLength(1);
  });
});
