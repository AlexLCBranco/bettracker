// BT-357: the lines under a bet on a mission's card.
import { describe, expect, it } from 'vitest';
import { detailLines, lacksActual } from '@/lib/happened';
import { bet, leg } from './helpers';

const solo = (over: Record<string, unknown>, of: Record<string, unknown> = {}) => bet({ type: 'solo', result: 'won', ...of, legs: [leg({ sport: 'Basketball', game: '76ers vs Suns', selection: 'Maxey 3 ass', actual: '', ...over })] });

describe('detailLines', () => {
  it('the game, then the number or the score; a part left empty is left out', () => {
    expect(detailLines(solo({ actual: '4' }))).toEqual(['76ers @ Suns · had 4']);
    expect(detailLines(solo({ actual: '24 pts' }))).toEqual(['76ers @ Suns · had 24 pts']);
    expect(detailLines(solo({ actual: '111-112' }))).toEqual(['76ers @ Suns · 111-112']);
    expect(detailLines(solo({ actual: '15', game: '' }))).toEqual(['had 15']);
    expect(detailLines(solo({}))).toEqual(['76ers @ Suns']);
    expect(detailLines(solo({ game: '' }))).toEqual([]);
  });

  it('on part of a game: his number there, with the count coming in when it is known', () => {
    expect(detailLines(solo({ actual: '4', selection: 'Maxey 3 2h ass' }, { part: '2h' }))).toEqual(['76ers @ Suns · had 4']);
    expect(detailLines(solo({ actual: '4', selection: 'Maxey 3 2h ass' }, { part: '2h', had: 5 }))).toEqual(['76ers @ Suns · got 4 ass · 5 → 9']);
  });

  it('a combination: a line per leg that has something, each with its pick', () => {
    const b = bet({ type: 'combination', result: 'lost', legs: [leg({ sport: 'Basketball', game: 'Hawks vs Nets', selection: 'Jenkins 20 pts', actual: '15' }), leg({ sport: 'Basketball', game: '', selection: 'Hart 8 ass', actual: '' }), leg({ sport: 'Football', game: 'Flamengo vs Palmeiras', selection: 'Flamengo ml', actual: '2-1' })] });
    expect(detailLines(b)).toEqual(['Jenkins 20 pts: Hawks @ Nets · had 15', 'Flamengo ml: Flamengo x Palmeiras · 2-1']);
    expect(lacksActual(b)).toBe(false);
  });

  it('"+ result" is for a settled bet with nothing typed', () => {
    expect(lacksActual(solo({}))).toBe(true);
    expect(lacksActual(solo({ actual: '4' }))).toBe(false);
    expect(lacksActual(solo({}, { result: 'pending' }))).toBe(false);
  });
});
