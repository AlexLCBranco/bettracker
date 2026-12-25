// BT-223: one mark per game and day, and what a bet counts as by its games.
import { describe, expect, it } from 'vitest';
import { breakdown } from '@/lib/analytics';
import { applyGroups } from '@/lib/groupFilter';
import { buildExport, parseImport } from '@/lib/transfer';
import { readWatchedChanges, watchGames, watchKey, watchState, type Watched } from '@/lib/watched';
import { bet, leg } from './helpers';

const on = (...games: string[]) => ({ legs: games.map((game) => leg({ sport: 'NBA', game })), type: games.length > 1 ? ('combination' as const) : ('solo' as const), gameDate: '2026-12-25' });
const A = watchKey('Spurs @ Knicks', 'NBA', '2026-12-25');
const B = watchKey('Lakers @ Celtics', 'NBA', '2026-12-25');

describe('the key of a game', () => {
  it('is one for a game and day, however it is typed', () => {
    expect(A).toBe('2026-12-25|NYK vs SAS');
    expect([watchKey('knicks vs San Antonio', '', '2026-12-25'), watchKey('SAS x NYK', 'Basketball', '2026-12-25')]).toEqual([A, A]);
    expect(watchKey('Spurs @ Knicks', 'NBA', '2026-12-26')).not.toBe(A);
    expect(watchKey('Arsenal x Chelsea', 'Football', '2026-12-25')).toBe('2026-12-25|arsenal vs chelsea');
    expect(watchKey(' ', 'NBA', '2026-12-25')).toBe('');
  });
  it('two games typed in one box are two', () => {
    expect(watchGames([bet(on('Spurs @ Knicks / Lakers @ Celtics', 'Spurs @ Knicks'))]).map((g) => g.key)).toEqual([A, B]);
  });
});

describe('what a bet counts as', () => {
  const state = (watched: Watched, ...games: string[]) => watchState([bet(on(...games))], watched);
  it('with one game: its mark, and not answered with none', () => {
    expect([state({ [A]: true }, 'Spurs @ Knicks'), state({ [A]: false }, 'Spurs @ Knicks'), state({}, 'Spurs @ Knicks'), state({ [A]: true }, '')]).toEqual(['watched', 'not', 'none', 'none']);
  });
  it('with two: watched when both are, not answered while one is not', () => {
    const two = ['Spurs @ Knicks', 'Lakers @ Celtics'] as const;
    expect([state({ [A]: true, [B]: true }, ...two), state({ [A]: true, [B]: false }, ...two), state({ [A]: false }, ...two), state({ [A]: true }, ...two)]).toEqual(['watched', 'not', 'none', 'none']);
  });
});

describe('the Analytics rows', () => {
  const dutch = [bet({ ...on('Spurs @ Knicks'), dutchId: 'd', result: 'won', odds: 3 }), bet({ ...on('Lakers @ Celtics'), dutchId: 'd', result: 'lost' })];
  const bets = [bet({ ...on('Spurs @ Knicks'), result: 'won' }), bet({ ...on('Lakers @ Celtics'), result: 'lost' }), bet({ ...on('Suns @ Heat'), result: 'lost' }), ...dutch];
  const marks = { [A]: true, [B]: false };
  it('come in order, a dutch once, by all its games', () => {
    expect(breakdown(bets, 'watched', {}, marks).map((r) => [r.label, r.bets, r.wins, r.losses, r.profit])).toEqual([
      ['Watched', 1, 1, 0, 100],
      ['Not watched', 2, 1, 1, 0],
      ['Not answered', 1, 0, 1, -100],
    ]);
  });
  it('each opens exactly its bets', () => {
    const open = (key: string) => applyGroups(bets, [{ kind: 'watched', key }], {}, marks).map((b) => b.id);
    expect(open('watched')).toEqual([bets[0]!.id]);
    expect(open('not')).toEqual([bets[1]!.id, dutch[0]!.id, dutch[1]!.id]);
    expect(open('none')).toEqual([bets[2]!.id]);
  });
});

it('only a day and a game with true, false or null is taken', () => {
  expect(readWatchedChanges({ [A]: true, [B]: null })).toEqual({ [A]: true, [B]: null });
  for (const bad of [null, [], {}, { [A]: 'yes' }, { 'NYK vs SAS': true }, { '2026-13-45|x': true }, { '2026-12-25|': true }]) expect(readWatchedChanges(bad)).toBeNull();
});

it('is in the JSON backup, and comes back from it', () => {
  const file = buildExport([bet()], '1.0.0', undefined, [], [], [], [], [], [], {}, undefined, [], [], [], { [A]: true, [B]: false });
  expect(parseImport(JSON.parse(JSON.stringify(file)))).toMatchObject({ ok: true, watched: { [A]: true, [B]: false } });
  expect(parseImport(JSON.parse(JSON.stringify(buildExport([bet()], '1.0.0'))))).toMatchObject({ ok: true, watched: {} });
});
