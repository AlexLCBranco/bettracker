// BT-23: the bet table's day groups, result sub-lines and game text.
import { describe, expect, it } from 'vitest';
import { groupRows } from '@/lib/dutch';
import { betResultLine, betsText, dayGroups, displayGame, dutchResultLine, legGames } from '@/lib/table';
import { bet, dutchBets, leg } from './helpers';

describe('day groups', () => {
  it('a header per day, a dutch counted once, net per money scope (pending left out)', () => {
    const bets = [
      bet({ gameDate: '2026-11-22', result: 'won', stake: 100, odds: 2 }),
      bet({ gameDate: '2026-11-22', result: 'lost', stake: 30, money: 'hypothetical' }),
      bet({ gameDate: '2026-11-22', result: 'pending', stake: 500 }),
      ...dutchBets('d1', [
        { gameDate: '2026-11-22', result: 'won', stake: 50, odds: 3 },
        { gameDate: '2026-11-22', result: 'lost', stake: 50, odds: 3 },
      ]),
      bet({ gameDate: '2026-11-21', result: 'pending' }),
    ];
    const days = dayGroups(groupRows(bets));
    expect(days.map((d) => [d.date, d.count])).toEqual([
      ['2026-11-22', 4],
      ['2026-11-21', 1],
    ]);
    // 100 + (100 - 50) real; -30 H$
    expect(days[0]!.nets).toEqual([
      { money: 'real', value: 150, units: null },
      { money: 'hypothetical', value: -30, units: null },
    ]);
    expect(days[1]!.nets).toEqual([]);
  });
  it('"1 bet", "5 bets"', () => {
    expect(betsText(1)).toBe('1 bet');
    expect(betsText(5)).toBe('5 bets');
  });
});

describe('result sub-line', () => {
  const combo = (result: string, legs: string[], extra = {}) =>
    bet({ type: 'combination', result: result as never, legs: legs.map((r, i) => leg({ selection: ['Celtics', 'Lakers', 'Nets'][i], market: i === 0 ? 'ML' : '', result: r as never })), ...extra });

  it('BT-27: a lost combination has no "lost by" text (its losing legs get their own line)', () => {
    expect(betResultLine(combo('lost', ['lost', 'won']))).toBeNull();
  });
  it('won or pending combination: legs hit, once one is settled', () => {
    expect(betResultLine(combo('won', ['won', 'won']))).toBe('2 of 2 legs hit');
    expect(betResultLine(combo('pending', ['won', 'pending', 'pending']))).toBe('1 of 3 legs hit');
    expect(betResultLine(combo('pending', ['pending', 'pending']))).toBeNull();
  });
  it('nothing for a solo', () => {
    expect(betResultLine(bet({ result: 'lost' }))).toBeNull();
  });
  it('dutch: "1 of 2 splits hit"', () => {
    expect(dutchResultLine(dutchBets('d', [{ result: 'won' }, { result: 'lost' }]))).toBe('1 of 2 splits hit');
    expect(dutchResultLine(dutchBets('d', [{ result: 'won' }, { result: 'pending' }]))).toBe('1 of 2 splits hit');
    expect(dutchResultLine(dutchBets('d', [{ result: 'lost' }, { result: 'lost' }]))).toBe('0 of 2 splits hit');
    expect(dutchResultLine(dutchBets('d', [{ result: 'pending' }, { result: 'pending' }]))).toBeNull();
  });
});

describe('games', () => {
  it('"Away @ Home" with spaces, whatever way it was typed', () => {
    expect(displayGame('Celtics vs Warriors')).toBe('Celtics @ Warriors');
    expect(displayGame('Celtics@Warriors')).toBe('Celtics @ Warriors');
    expect(displayGame('Flamengo x Palmeiras')).toBe('Flamengo @ Palmeiras');
    expect(legGames([leg({ game: 'A vs B' }), leg({ game: 'A @ B' }), leg({ game: 'C vs D' }), leg({ game: '' })])).toEqual(['A @ B', 'C @ D']);
  });

  it('BT-78: football reads "Home x Away", everything else "Away @ Home"; the teams are never swapped', () => {
    for (const typed of ['Flamengo vs Palmeiras', 'Flamengo @ Palmeiras', 'Flamengo x Palmeiras', 'Flamengo v Palmeiras', 'Flamengo@Palmeiras']) {
      for (const sport of ['Football', 'soccer', 'Futebol', ' football ']) expect(displayGame(typed, sport)).toBe('Flamengo x Palmeiras');
      for (const sport of ['NBA', 'Basketball', 'Tennis', '']) expect(displayGame(typed, sport)).toBe('Flamengo @ Palmeiras');
    }
    expect(displayGame('Celtics x Warriors', 'NBA')).toBe('Celtics @ Warriors');
    expect(displayGame('', 'Football')).toBe('');
    expect(displayGame('Final', 'Football')).toBe('Final');
    expect(displayGame('mccain fc vs santos', 'Football', new Map([['mccain', 'McCain']]))).toBe('McCain fc x santos');
    // each game with its own sport; a game is listed once, with the first sport its legs give
    expect(legGames([leg({ game: 'Fla vs Pal', sport: '' }), leg({ game: 'Fla @ Pal', sport: 'Football' }), leg({ game: 'CLE vs BOS', sport: 'NBA' }), leg({ game: 'X vs Y' })])).toEqual(['Fla x Pal', 'CLE @ BOS', 'X @ Y']);
  });
});
