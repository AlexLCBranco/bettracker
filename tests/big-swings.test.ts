// BT-208: "Biggest swings". The worked example is the owner's night of 23 Dec 2026 (Mavericks @ Kings): Acuff needed 30, finished with 28.
import { describe, expect, it } from 'vitest';
import { teamIndex } from '@/lib/boxScore';
import { biggestSwings, filterSwings, marginText, nightMoney, swingsBySport, type SwingNight } from '@/lib/bigSwings';
import type { Bet, Leg } from '@/lib/types';
import { formatUnits } from '@/lib/units';
import { asUnitBets } from '@/lib/units';
import { bet, leg } from './helpers';

const teams = teamIndex();
const on = { sport: 'NBA', game: 'Mavericks vs Kings', market: 'Points' };
const H = { money: 'hypothetical', unitSize: 1000, gameDate: '2026-12-23', placedDate: '2026-12-23' } as const;
const one = (selection: string, over: Partial<Bet>, l: Partial<Leg> = {}) => bet({ ...H, betText: '', ...over, legs: [leg({ ...on, selection, odds: over.odds ?? 2, result: over.result ?? 'pending', part: over.part, had: over.had, ...l })] });
const at = (n: number) => `2026-12-23T20:00:0${n}.000Z`;

const dutch = (id: string, stake: number, over: Partial<Bet> = {}) => [
  one('Acuff 30 pts', { dutchId: id, stake, odds: 3.85, result: 'lost', ...over }, { actual: '28' }),
  one('Acuff 10 ass', { dutchId: id, stake: Math.round(stake * 110) / 100, odds: 3.5, result: 'won', ...over }, { market: 'Assists', actual: '11' }),
];
const ladder = { goalRungs: null, goalAmount: null, taken: false };
const rollover = (id: string, first: number, stake: number) => [
  one('Kings ML', { rolloverId: id, stake: first, odds: Math.round((stake / first) * 100) / 100, result: 'won', banked: true, createdAt: at(1) }),
  one('Acuff 4 4q pts', { rolloverId: id, stake, odds: 1.37, result: 'lost', part: '4q', had: 26, createdAt: at(2) }, { actual: '2' }),
];
const night = [
  ...dutch('d1', 476.19),
  ...dutch('d2', 476.19),
  ...dutch('d3', 1664.31, { rolloverId: 'lad', ladder }),
  ...rollover('r1', 1000, 1550),
  ...rollover('r2', 1000, 1580),
];
const swings = (bets: Bet[], all = bets): SwingNight[] => {
  const u = asUnitBets(bets)!;
  return biggestSwings(u.bets, all, teams);
};
const u = (n: number) => formatUnits(n / 1000);
const pickOf = (n: SwingNight, label: string) => n.picks.find((p) => p.label === label)!;

describe('the worked example', () => {
  const [acuff, ...rest] = swings(night);
  it('is one night: 14,36u on two points', () => {
    expect(rest).toEqual([]);
    expect(acuff).toMatchObject({ player: 'Acuff', game: 'Mavericks vs Kings', sport: 'NBA', date: '2026-12-23' });
    expect(acuff!.cost).toBeCloseTo(-14362.35, 2);
    expect(u(nightMoney(acuff!).main)).toBe('-14,36u');
  });
  it('the 30 points are one pick in three kinds of bet, the 4Q bets with it', () => {
    const p = pickOf(acuff!, '30 pts');
    expect(p.groups.map((g) => [g.kind, g.bets.length, u(g.money)])).toEqual([['dutch', 2, '-3,67u'], ['ladder', 1, '-6,41u'], ['rollover', 2, '-4,29u']]);
    expect(p.groups[0]!.bets.map((b) => b.money)).toEqual([-1833.33, -1833.33]);
    expect(p.groups[1]!.bets[0]).toMatchObject({ money: -6407.59, riding: true, rung: 1, cameTo: null });
    expect(p.groups[2]!.bets.map((b) => [b.money, b.had, b.riding, b.cameTo, b.rung])).toEqual([[-2164.6, 26, false, null, 2], [-2123.5, 26, false, null, 2]]);
    expect(marginText(p)).toBe('needed 30 · had 28 · missed by 2');
  });
  it('his assists are another number: beside it, never netted with it', () => {
    const p = pickOf(acuff!, '10 ass');
    expect(p).toMatchObject({ won: true, got: 11 });
    expect(acuff!.paid).toBeGreaterThan(0);
    expect(nightMoney(acuff!)).toEqual({ main: acuff!.cost, other: acuff!.paid });
  });
  it('the switches: "Near misses only" keeps it, "Paid me" is the assists', () => {
    const near = filterSwings([acuff!], 'all', true);
    expect(near[0]!.picks.map((p) => p.label)).toEqual(['30 pts']);
    expect(u(nightMoney(near[0]!).main)).toBe('-14,36u');
    expect(filterSwings([acuff!], 'cost', false)[0]!.picks.map((p) => p.label)).toEqual(['30 pts']);
    expect(filterSwings([acuff!], 'paid', false)[0]!).toMatchObject({ cost: 0, picks: [{ label: '10 ass' }] });
    expect(filterSwings([acuff!], 'paid', true)).toEqual([]);
  });
});

describe('a ladder that is over', () => {
  const rung2 = (result: 'won' | 'lost') => one('Kings ML', { rolloverId: 'lad', ladder: { ...ladder, taken: true }, stake: 6407.59, odds: 1.5, result, gameDate: '2026-12-24', createdAt: '2026-12-24T20:00:00.000Z' });
  const line = (result: 'won' | 'lost') => pickOf(swings([...night, rung2(result)])[0]!, '30 pts').groups.find((g) => g.kind === 'ladder')!.bets[0]!;
  it('says what the money at the rung came to: times the later odds, or nothing', () => {
    expect(line('won')).toMatchObject({ money: -6407.59, riding: false, cameTo: -9611.39 });
    expect(line('lost')).toMatchObject({ money: -6407.59, riding: false });
    expect(line('lost').cameTo).toBeCloseTo(0);
  });
});

describe('what a pick was worth in a bet', () => {
  const combo = (results: Leg['result'][], result: Bet['result']) =>
    bet({ ...H, type: 'combination', betText: '', stake: 1000, odds: 4, result, legs: [leg({ ...on, selection: 'Acuff 30 pts', result: results[0] }), leg({ ...on, selection: 'Kings ML', result: results[1] })] });
  it('a combination: only when its other legs won', () => {
    expect(swings([combo(['lost', 'lost'], 'lost')])).toEqual([]);
    expect(swings([combo(['lost', 'won'], 'lost')])[0]!.cost).toBe(-4000);
    expect(swings([combo(['won', 'won'], 'won')])[0]!.paid).toBe(4000);
    // it won, the other leg lost the bet: his number moved nothing
    expect(swings([combo(['won', 'lost'], 'lost')])).toEqual([]);
  });
  it('void, pending and cashed-out bets have none; a bonus bet by its winnings only', () => {
    for (const over of [{ result: 'void' }, { result: 'pending' }, { result: 'cash-out', cashout: 1500, wouldHave: 'won' }] as Partial<Bet>[]) expect(swings([one('Acuff 30 pts', { stake: 1000, ...over })])).toEqual([]);
    expect(swings([one('Acuff 30 pts', { money: 'bonus', stake: 1000, odds: 3, result: 'lost' })])[0]!.cost).toBe(-2000);
  });
  it('a part bet without "Had coming in" is its own pick, under the same player', () => {
    const [n] = swings([one('Acuff 30 pts', { stake: 1000, result: 'lost' }, { actual: '28' }), one('Acuff 4 4q pts', { stake: 1000, result: 'lost', part: '4q' }, { actual: '2' })]);
    expect(n!.picks.map((p) => p.label).sort()).toEqual(['30 pts', '4 4q pts']);
    expect(marginText(pickOf(n!, '4 4q pts'))).toBe('needed 4 · had 2 · missed by 2');
    expect(n!.cost).toBe(-4000);
  });
  it('no final number: only won or lost, and never a near miss', () => {
    const list = swings([one('Acuff under 30.5 pts', { stake: 1000, result: 'won' })]);
    expect(list[0]!.picks[0]).toMatchObject({ label: '30 or fewer pts', margin: null });
    expect(marginText(list[0]!.picks[0]!)).toBe('won');
    expect(filterSwings(list, 'all', true)).toEqual([]);
  });
});

describe('the list', () => {
  it('a quick bet with only a text joins the night; another day, or a team, does not', () => {
    const quick = bet({ ...H, betText: 'Acuff 30 pts', stake: 1000, result: 'lost', legs: [leg({ sport: '', game: '', market: '', selection: '', result: 'lost' })] });
    const list = swings([one('Acuff 30 pts', { stake: 1000, result: 'lost' }), quick, one('Acuff 30 pts', { stake: 500, result: 'won', gameDate: '2026-12-20' }), one('Kings over 110.5', { stake: 9000, result: 'lost' })]);
    expect(list.map((n) => [n.date, n.cost, n.paid])).toEqual([['2026-12-23', -4000, 0], ['2026-12-20', 0, 1000]]);
  });
  it('is ranked by size, won and lost alike, in blocks by sport', () => {
    const list = swings([one('Acuff 30 pts', { stake: 100, result: 'lost' }), one('Jokic 10 reb', { stake: 900, result: 'won' }), one('Haaland 2 goals', { stake: 500, result: 'won' }, { sport: 'Football', game: 'City vs Arsenal' })]);
    expect(list.map((n) => n.player)).toEqual(['Jokic', 'Haaland', 'Acuff']);
    expect(swingsBySport(list).map((s) => [s.label, s.nights.length])).toEqual([['NBA', 2], ['Football', 1]]);
  });
});
