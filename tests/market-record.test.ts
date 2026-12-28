// BT-178: his record on the open bet's market, and on the player or team it names.
import { describe, expect, it } from 'vitest';
import { teamIndex } from '@/lib/boxScore';
import { marketRecords, subjectOf } from '@/lib/marketRecord';
import { recordBehind } from '@/lib/who';
import type { Bet } from '@/lib/types';
import { bet, leg } from './helpers';

const index = teamIndex();
const nba = (market: string, selection = 'Someone 5', over = {}) => leg({ sport: 'NBA', market, selection, ...over });
let day = 0;
/** Each one a day newer than the one before. */
const on = (market: string, over: Partial<Bet> = {}, selection?: string) => {
  const date = `2026-11-${String((day++ % 28) + 1).padStart(2, '0')}`;
  return bet({ legs: [nba(market, selection)], gameDate: date, placedDate: date, unitSize: 100, ...over });
};
const read = (open: Bet, others: Bet[], shown = others) => marketRecords({ kind: 'bet', bet: open }, [open, ...shown], [open, ...others], index);

describe('BT-178: the record on a market', () => {
  it('wins, losses, a void and a cash-out: counted as everywhere, newest first, five squares at most', () => {
    day = 0;
    const past = [
      on('MORE ASS', { result: 'lost' }),
      on('MORE ASS', { result: 'won', odds: 1.9 }),
      on('more ass', { result: 'won', odds: 2 }),
      on('MORE ASS', { result: 'lost' }),
      on('MORE ASS', { result: 'void' }),
      on('MORE ASS', { result: 'cash-out', cashout: 150 }),
    ];
    const other = [on('ML', { result: 'won' }), on('MORE ASS'), bet({ result: 'won', legs: [leg({ sport: 'WNBA', market: 'MORE ASS', selection: 'x' })] })];
    const [r, ...rest] = read(on('MORE ASS', {}, 'Jenkins 6'), [...past, ...other]);
    expect(rest).toEqual([]);
    // -1 +0.9 +1 -1 0 +0.5
    expect(r).toMatchObject({ label: 'MORE ASS · NBA', bets: 6, wins: 2, losses: 2, winRate: 0.5, net: [{ money: 'real', profit: 40, units: 0.4 }] });
    expect(r!.last.map((b) => b.tone)).toEqual(['win', 'neutral', 'loss', 'win', 'win']);
    expect(r!.last[0]!.key).toBe(`bet:${past[5]!.id}`);
  });

  it('BT-275: the bets behind a line are the ones it counts, and add up to it; a square says its odds', () => {
    const past = [
      on('PTS', { result: 'won', odds: 3, dutchId: 'p', gameDate: '2026-11-02' }),
      on('PTS', { result: 'lost', odds: 3, dutchId: 'p', gameDate: '2026-11-02' }),
      on('PTS', { result: 'lost', gameDate: '2026-11-03' }),
      on('PTS', { result: 'won', odds: 1.8, gameDate: '2026-11-04' }),
      on('PTS', { gameDate: '2026-11-05' }),
      on('PTS', { result: 'lost', gameDate: '2026-11-01', rolloverId: 'l', ladder: { goalRungs: null, goalAmount: null, taken: false } }),
    ];
    const [r] = read(on('PTS'), past);
    const b = recordBehind(r!, new Map());
    expect(r!.bets).toBe(3);
    expect(b.title).toBe('pts · NBA · 3 bets + 1 ladder');
    expect(b.lines.map((l) => l.key)).toEqual([`bet:${past[3]!.id}`, `bet:${past[2]!.id}`, 'dutch:p', 'rollover:l']);
    expect(b.all).toMatchObject({ bets: 3, wins: r!.wins, losses: r!.losses });
    expect(b.all.money.map((m) => m.profit)).toEqual(r!.net.map((n) => n.profit));
    expect(r!.last.map((x) => x.odds)).toEqual([1.8, 2, 1.5]);
  });

  it('the open bet never counts, settled or not, nor the rest of its dutch', () => {
    const open = on('ML', { result: 'won', dutchId: 'd' });
    expect(read(open, [on('ML', { result: 'lost', dutchId: 'd' })])).toMatchObject([{ bets: 0, first: true }]);
  });

  it('a dutch with two markets has a line for each; a past dutch is one bet', () => {
    const row = { kind: 'dutch' as const, dutchId: 'o', bets: [on('PTS', { dutchId: 'o' }), on('AST', { dutchId: 'o' })] };
    const past = [on('PTS', { result: 'won', odds: 3, dutchId: 'p' }), on('PTS', { result: 'lost', dutchId: 'p' }), on('AST', { result: 'lost' })];
    const all = [...row.bets, ...past];
    const lines = marketRecords(row, all, all, index).filter((r) => r.kind === 'market');
    expect(lines.map((r) => [r.label, r.bets, r.wins, r.losses])).toEqual([['pts · NBA', 1, 1, 0], ['ast · NBA', 1, 0, 1]]);
    expect(lines[0]!.last).toMatchObject([{ key: 'dutch:p', tone: 'win' }]);
    expect(lines[0]!.net).toMatchObject([{ units: 1 }]);
  });

  it('a rollover is one bet, opened by its own row; one still open is not settled', () => {
    const chain = (id: string, last: Partial<Bet>) => [on('ML', { rolloverId: id, banked: true, result: 'won', odds: 1.5 }), on('ML', { rolloverId: id, stake: 150, createdAt: '2026-11-21T12:00:00.000Z', ...last })];
    expect(read(on('ML'), [...chain('a', { result: 'won' }), ...chain('b', {})])[0]).toMatchObject({ bets: 1, wins: 1, net: [{ profit: 200 }], last: [{ key: 'rollover:a', tone: 'win' }] });
  });

  it('kinds of money are apart; a bet with no unit size gives money', () => {
    const past = [on('ML', { result: 'won' }), on('ML', { result: 'lost', money: 'hypothetical', unitSize: null })];
    expect(read(on('ML'), past)[0]!.net).toEqual([{ money: 'real', paid: 'real', profit: 100, units: 1 }, { money: 'hypothetical', paid: 'hypothetical', profit: -100, units: null }]);
  });

  it('"first" only when there is no other at all: not with one pending, in a combination, or hidden by the money switch', () => {
    expect(read(on('ML'), [on('PTS', { result: 'won' })])[0]).toMatchObject({ bets: 0, first: true });
    expect(read(on('ML'), [on('ML')])[0]).toMatchObject({ bets: 0, first: false });
    expect(read(on('ML'), [on('ML', { type: 'combination', result: 'won', legs: [nba('ML'), nba('PTS')] })])[0]).toMatchObject({ bets: 0, first: false });
    expect(read(on('ML'), [on('ML', { result: 'won', money: 'hypothetical' })], [])[0]).toMatchObject({ bets: 0, first: false });
  });
});

describe('BT-178: the player or team', () => {
  it('a line of its own once he was bet on before, on any market', () => {
    const open = on('MORE ASS', {}, 'Jenkins 6 ass');
    expect(read(open, [on('ML', { result: 'won' }, 'Celtics ML')]).map((r) => r.kind)).toEqual(['market']);
    expect(read(open, [on('PTS', { result: 'won' }, 'jenkins 20+ pts'), on('PTS', {}, 'Jenkins 30 pts')])[1]).toMatchObject({ kind: 'subject', label: 'Jenkins · NBA', bets: 1, wins: 1 });
  });

  it.each([
    ['Jenkins 6 ass', 'Lakers vs Celtics', 'jenkins'],
    ['Jenkins more ass 6', '', 'jenkins'],
    ['Celtics', 'Lakers vs Celtics', 'BOS'],
    ['celtics W', '', 'BOS'],
    ['BOS -4.5', '', 'BOS'],
    ['over 220.5', 'Lakers vs Celtics', undefined],
    ['Total over 220.5', '', undefined],
    ['no brainer 5', '', 'no brainer'],
    ['', '', undefined],
  ])('%s', (selection, game, key) => expect(subjectOf({ selection, game, sport: 'NBA' }, index)?.key).toBe(key));

  it('a football side is itself, never an NBA city', () => {
    expect(subjectOf({ selection: 'Flamengo ML', game: 'Flamengo vs Santos', sport: 'Football' }, index)?.key).toBe('flamengo');
    expect(subjectOf({ selection: 'Atlanta', game: '', sport: 'Football' }, index)).toBeNull();
  });
});
