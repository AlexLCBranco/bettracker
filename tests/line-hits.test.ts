// BT-96: missed by 1 / exactly on the line, from the selection's line and the leg's final number.
import { describe, expect, it } from 'vitest';
import { DISTANCES, distanceOf, lineMargin, lineOf, lineReport, type DistanceRow } from '@/lib/lineHits';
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

describe('BT-220: round numbers against the rest', () => {
  const solo = (selection: string, actual: string, result: 'won' | 'lost' = 'lost') => bet({ result, legs: [leg({ selection, actual })] });
  const row = (r: ReturnType<typeof lineReport>, k: DistanceRow) => DISTANCES.map((d) => r.distances[k][d].length);

  it('the line keeps the form it was written in', () => {
    expect(lineOf('Morant 20+ pts')).toEqual({ side: 'over', needed: 20, form: 'round' });
    expect(lineOf('Morant 20 pts')).toEqual({ side: 'over', needed: 20, form: 'round' });
    expect(lineOf('over 20.5')).toEqual({ side: 'over', needed: 21, form: 'half' });
    expect(lineOf('over 24')).toEqual({ side: 'over', needed: 25, form: 'half' });
    expect(lineOf('under 9.5')).toEqual({ side: 'under', needed: 9, form: 'half' });
    expect(lineOf('20.5+ pts')).toEqual({ side: 'over', needed: 21, form: 'half' });
  });

  it('how far from the line a final number is', () => {
    expect([17, 18, 19, 20, 21, 22, 23].map((n) => distanceOf(20, n))).toEqual(['further', 'short2', 'short1', 'exact', 'over1', 'over2', 'further']);
  });

  it('overs are in the row of the number they needed, and in All; unders in none', () => {
    const r = lineReport([
      solo('A 20+ pts', '18'),
      solo('A 25 pts', '24'),
      solo('over 29.5', '30', 'won'),
      solo('A 20+ pts', '21', 'won'),
      solo('A 20+ pts', '40', 'won'),
      solo('over 20.5', '20'),
      solo('A 23+ pts', '25', 'won'),
      solo('A 8+ ast', '2'),
      solo('under 9.5', '10'),
    ]);
    expect(row(r, 'round')).toEqual([1, 1, 1, 1, 0, 1]);
    expect(row(r, 'other')).toEqual([0, 1, 0, 0, 1, 1]);
    expect(row(r, 'all')).toEqual([1, 2, 1, 1, 1, 2]);
    // the two counts still have the under
    expect(r.missedBy1).toHaveLength(3);
  });

  it('the hook: a lost half-point over that ended on the round number under it', () => {
    const hit = solo('over 20.5', '20');
    const inCombo = bet({ type: 'combination', result: 'lost', legs: [leg({ selection: 'B over 25.5 pts', actual: '25', result: 'lost' }), leg({ selection: 'X', result: 'won' })] });
    const r = lineReport([hit, inCombo, solo('over 21.5', '21'), solo('20+ pts', '19'), solo('21+ pts', '20'), solo('over 20.5', '19'), solo('under 20.5', '21'), solo('over 0.5', '0')]);
    expect(r.hook.map((x) => x.bet.id)).toEqual([hit.id, inCombo.id]);
  });

  it('a leg the splits of a dutch share counts once', () => {
    const shared = { game: 'G', selection: 'C over 20.5 pts', actual: '20', result: 'lost' as const };
    const r = lineReport(dutchBets('d1', ['X', 'Y'].map((selection) => ({ type: 'combination' as const, result: 'lost' as const, legs: [leg(shared), leg({ selection })] }))));
    expect(row(r, 'all')).toEqual([0, 1, 0, 0, 0, 0]);
    expect(r.hook).toHaveLength(1);
  });

  it('on part of a game the number is the part’s', () => {
    const r = lineReport([bet({ result: 'lost', legs: [leg({ selection: 'A 5 4q pts', part: '4q', had: 26, actual: '30 total' })] })]);
    expect(row(r, 'round')).toEqual([0, 1, 0, 0, 0, 0]);
  });
});
