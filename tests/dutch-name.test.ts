// BT-84: a dutch's name, written from its splits unless one was typed for it.
import { describe, expect, it } from 'vitest';
import { autoDutchName, dutchName, playerOf, typedDutchName } from '@/lib/dutchName';
import { emptyDutchNote, readDutchPatch } from '@/lib/dutchNotes';
import { dutchBets, leg } from './helpers';

const solo = (selection: string) => ({ legs: [leg({ selection })] });
const combo = (...selections: string[]) => ({ type: 'combination' as const, legs: selections.map((selection) => leg({ selection })) });

describe('the player in a split', () => {
  it('is the name before the line', () => {
    expect(playerOf('Jenkins 30 pts')).toEqual({ player: 'Jenkins', rest: '30 pts' });
    expect(playerOf('Jaren Jackson Jr. 20+ pts')).toEqual({ player: 'Jaren Jackson Jr.', rest: '20+ pts' });
    expect(playerOf('Jenkins over 29.5 pts')).toEqual({ player: 'Jenkins', rest: 'over 29.5 pts' });
    expect(playerOf('Jenkins o29.5 pts')).toEqual({ player: 'Jenkins', rest: 'o29.5 pts' });
  });
  it('is none when the text has no name then line', () => {
    expect(playerOf('Celtics W')).toBeNull();
    expect(playerOf('30 pts Jenkins')).toBeNull();
    expect(playerOf('Jenkins (inj) 30 pts')).toBeNull();
  });
});

describe('the automatic name', () => {
  it('one player: his name once, the parts joined by "or"', () => {
    expect(autoDutchName(dutchBets('d', [solo('Jenkins 30 pts'), solo('Jenkins 6 ast')]))).toBe('Jenkins 30 pts or 6 ast');
  });
  it('three splits of one player', () => {
    expect(autoDutchName(dutchBets('d', [solo('Jenkins 30 pts'), solo('jenkins 6 AST'), solo('Jenkins 10 reb')]))).toBe('Jenkins 30 pts or 6 ast or 10 reb');
  });
  it('different players: each split in full, joined by " / "', () => {
    expect(autoDutchName(dutchBets('d', [solo('Jenkins 30 pts'), solo('Cunningham 8 ast')]))).toBe('Jenkins 30 pts / Cunningham 8 ast');
  });
  it('a leg every split shares is said once at the end', () => {
    const bets = dutchBets('d', [combo('Jenkins 30 pts', 'Celtics W'), combo('Jenkins 6 ast', 'Celtics W')]);
    expect(autoDutchName(bets)).toBe('Jenkins 30 pts or 6 ast + Celtics W');
    const text = dutchBets('d', [{ legs: [], type: 'combination', betText: 'Jenkins 30 pts + Celtics W' }, { legs: [], type: 'combination', betText: 'Cunningham 8 ast + celtics w' }]);
    expect(autoDutchName(text)).toBe('Jenkins 30 pts / Cunningham 8 ast + Celtics W');
  });
  it('odd text falls back to the splits joined', () => {
    expect(autoDutchName(dutchBets('d', [solo('Celtics W'), solo('Draw')]))).toBe('Celtics W / Draw');
    expect(autoDutchName(dutchBets('d', [solo('Jenkins 30 pts'), solo('Over 220.5')]))).toBe('Jenkins 30 pts / Over 220.5');
  });
  it('a split that is only the shared leg: nothing is taken out', () => {
    expect(autoDutchName(dutchBets('d', [combo('A W', 'B W'), combo('A W', 'B W', 'C W')]))).toBe('A W + B W / A W + B W + C W');
  });
});

describe('a typed name', () => {
  const bets = dutchBets('d', [solo('Jenkins 30 pts'), solo('Jenkins 6 ast')]);
  it('wins over the automatic one; an emptied name goes back to it', () => {
    expect(dutchName({ ...emptyDutchNote('d'), name: 'Jenkins big night' }, bets)).toBe('Jenkins big night');
    expect(dutchName({ ...emptyDutchNote('d'), name: null }, bets)).toBe('Jenkins 30 pts or 6 ast');
    expect(dutchName(undefined, bets)).toBe('Jenkins 30 pts or 6 ast');
  });
  it('typing nothing or the automatic name saves no name of its own', () => {
    expect(typedDutchName('  ', bets)).toBeNull();
    expect(typedDutchName('Jenkins 30 pts or 6 ast', bets)).toBeNull();
    expect(typedDutchName('  Jenkins   big night ', bets)).toBe('Jenkins big night');
  });
  it('the API reads it; empty means back to automatic', () => {
    expect(readDutchPatch({ dutchId: 'd', name: ' x ' })).toEqual({ ok: true, dutchId: 'd', patch: { name: 'x' } });
    expect(readDutchPatch({ dutchId: 'd', name: '' })).toEqual({ ok: true, dutchId: 'd', patch: { name: null } });
  });
});
