// BT-334: his record by spot: per pick, whatever bet it was in.
import { describe, expect, it } from 'vitest';
import { pickRecord, spotBehind, spotPicks, spotRows, type SpotFigure } from '@/lib/spotRecord';
import type { Bet, Ladder, Result } from '@/lib/types';
import { bet, leg } from './helpers';

const OUT = 'missing players';
const TODAY = '2026-12-30';
const ALL = { from: '', to: '' };
const names = new Map<string, string>();
const day = (date: string) => ({ gameDate: date, placedDate: date });
const ml = (selection: string, result: Result, odds = 1.2, over = {}) => leg({ market: 'Moneyline', selection, result, odds, spot: OUT, ...over });
const solo = (selection: string, result: Result, over: Partial<Bet> = {}, spot = OUT) => bet({ result, odds: 1.2, legs: [ml(selection, result, 1.2, { spot })], ...day('2026-12-20'), ...over });
const ladder: Ladder = { goalRungs: null, goalAmount: null, taken: false };
const rowsOf = (bets: Bet[], range = ALL) => spotRows(spotPicks(bets), range, TODAY, names);

/** A solo, a leg of a combination, and the leg that killed a ladder. */
const three = () => [
  solo('Nets', 'won'),
  bet({ type: 'combination', result: 'lost', odds: 3, legs: [ml('Hawks', 'won'), leg({ market: 'Points', result: 'lost' })], ...day('2026-12-19') }),
  bet({ rolloverId: 'l', ladder, result: 'won', odds: 1.5, legs: [leg({ result: 'won' })], ...day('2026-12-17') }),
  bet({ rolloverId: 'l', ladder, result: 'lost', stake: 150, odds: 1.4, type: 'combination', legs: [ml('Kings', 'lost', 1.5), leg({ selection: 'Suns', result: 'won' })], ...day('2026-12-18') }),
];

describe('BT-334: a record by spot', () => {
  it('counts each pick by its own result, with money for the solo only', () => {
    const bets = three();
    const [spot, market, ...rest] = rowsOf(bets);
    expect(rest).toEqual([]);
    expect(spot).toMatchObject({ spot: OUT, market: null, pending: 0, ladders: ['l'], record: { won: 2, lost: 1, settled: 3 } });
    expect(market).toMatchObject({ market: 'Moneyline', record: spot!.record });
    expect(spot!.record.odds).toBeCloseTo(1.3);
    expect(spot!.record.needs).toBeCloseTo(1 / 1.3);
    expect(spot!.wholes.map((b) => b.id)).toEqual([bets[0]!.id]);
  });

  it('needs 83% at 1.20', () => {
    const r = pickRecord(spotPicks([solo('a', 'won'), solo('b', 'lost'), solo('c', 'void'), solo('d', 'pending')]));
    expect(r).toMatchObject({ won: 1, lost: 1, winRate: 0.5 });
    expect(r.needs).toBeCloseTo(0.8333, 4);
    expect(pickRecord([])).toEqual({ settled: 0, won: 0, lost: 0, winRate: null, odds: null, needs: null });
  });

  it('a line per market under the spot, which adds them up; spots by their number of picks', () => {
    const bets = [solo('a', 'won', {}, 'rested'), ...three(), bet({ result: 'lost', legs: [leg({ market: 'Points', spot: OUT.toUpperCase(), result: 'lost' })], ...day('2026-12-21') })];
    const rows = rowsOf(bets);
    expect(rows.map((r) => [r.market, r.record.won, r.record.lost])).toEqual([[null, 2, 2], ['Moneyline', 2, 1], ['Points', 0, 1], [null, 1, 0], ['Moneyline', 1, 0]]);
  });

  it('the last 30 days are today and the 29 before it, whatever the period', () => {
    const bets = [solo('in', 'lost', day('2026-12-01')), solo('out', 'lost', day('2026-11-30')), solo('now', 'won', day(TODAY)), solo('open', 'pending', day(TODAY))];
    expect(rowsOf(bets)[0]!.recentRecord).toMatchObject({ won: 1, lost: 1 });
    const [today] = rowsOf(bets, { from: TODAY, to: TODAY });
    expect(today).toMatchObject({ pending: 1, record: { won: 1, lost: 0 }, recentRecord: { won: 1, lost: 1 } });
  });

  it('a leg on every split of a dutch is one pick, and a dutch’s money is no pick’s', () => {
    const split = (own: string, result: Result) => bet({ dutchId: 'd', type: 'combination', result, legs: [ml('Nets', 'won'), leg({ selection: own, result })], ...day('2026-12-20') });
    const [spot] = rowsOf([split('A', 'won'), split('B', 'lost')]);
    expect(spot).toMatchObject({ record: { won: 1, lost: 0 }, wholes: [] });
  });

  it('a dutch rung with one side in has not killed the ladder', () => {
    const rung = (own: string, result: Result) => bet({ rolloverId: 'l', ladder, dutchId: 'd', odds: 3, stake: 50, result, legs: [ml(own, result, 3)], ...day('2026-12-20') });
    expect(rowsOf([rung('A', 'won'), rung('B', 'lost')])[0]).toMatchObject({ record: { won: 1, lost: 1 }, ladders: [] });
    expect(rowsOf([rung('A', 'lost'), rung('B', 'lost')])[0]!.ladders).toEqual(['l']);
  });

  it('the lines behind each number make it', () => {
    const bets = [...three(), solo('Bulls', 'pending', { ...day('2026-12-22') })];
    const [spot] = rowsOf(bets);
    const lines = (f: SpotFigure) => spotBehind(spot!, f, bets, names);
    expect(Object.fromEntries((['picks', 'won', 'lost', 'winRate', 'recent', 'net', 'ladders'] as const).map((f) => [f, lines(f).lines.length]))).toEqual({ picks: 4, won: 2, lost: 1, winRate: 3, recent: 3, net: 1, ladders: 1 });
    expect(lines('winRate')).toMatchObject({ title: `Missing Players · 3 picks`.replace('Missing Players', OUT), all: { wins: 2, losses: 1 } });
    expect(lines('odds').odds).toBeCloseTo(1.3);
    expect(lines('lost').lines[0]).toMatchObject({ key: 'rollover:l', name: 'Kings', odds: 1.5, tone: 'loss', note: 'the ladder died on it', net: [] });
    expect(lines('net').all.money).toMatchObject([{ profit: 20 }]);
    expect(lines('ladders').lines[0]).toMatchObject({ key: 'rollover:l', note: 'died on Kings' });
  });
});
