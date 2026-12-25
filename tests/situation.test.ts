// BT-204: pregame or live for a bet as a whole, on Analytics' switch, its rows and the Bets page opened from them.
import { describe, expect, it } from 'vitest';
import { breakdown } from '@/lib/analytics';
import { dutchSituationRows, dutchStats, onlyDutchType } from '@/lib/dutchStats';
import { applyGroups } from '@/lib/groupFilter';
import { onlyDutchSituation, onlySituation } from '@/lib/situation';
import { summarize } from '@/lib/stats';
import type { Bet } from '@/lib/types';
import { bet, dutchBets, leg } from './helpers';

const solo = (selection: string, over: Partial<Bet>): Partial<Bet> => ({ legs: [leg({ selection })], ...over });
const live = { situation: 'live' as const };

// single player, pregame: +100; single, live: -100; multi, one split live: +50; multi, pregame: pending
const preSingle = dutchBets('ps', [solo('Jenkins 30 pts', { stake: 100, odds: 3, result: 'won' }), solo('Jenkins 6 ast', { stake: 100, odds: 3, result: 'lost' })]);
const liveSingle = dutchBets('ls', [solo('Franz 30 pts', { stake: 50, odds: 3, result: 'lost', ...live }), solo('Franz 6 ast', { stake: 50, odds: 3, result: 'lost', ...live })]);
const mixed = dutchBets('mx', [solo('Franz 30 pts', { stake: 50, odds: 3, result: 'won' }), solo('Mobley 9 reb', { stake: 50, odds: 3, result: 'lost', ...live })]);
const preMulti = dutchBets('pm', [solo('Franz 30 pts', { stake: 10 }), solo('Mobley 9 reb', { stake: 10 })]);
const dutches = [...preSingle, ...liveSingle, ...mixed, ...preMulti];

const at = (n: number) => `2026-11-21T10:00:0${n}.000Z`;
const ids = (bets: Bet[]) => bets.map((b) => b.id).sort();

describe('a dutch is live when any of its splits is', () => {
  it('the By situation rows', () => {
    const [pre, liv] = dutchSituationRows(dutches);
    expect(pre).toMatchObject({ label: 'Pregame', bets: 2, pending: 1, wagered: 220, profit: 100, roi: 0.5, winRate: 1, splitHits: 1, splitMisses: 1 });
    expect(liv).toMatchObject({ label: 'Live', bets: 2, pending: 0, wagered: 200, profit: -50, roi: -0.25, wins: 1, losses: 1, winRate: 0.5, splitHits: 1, splitMisses: 3 });
    expect(liv!.needs).toBeCloseTo(2 / 3);
  });
  it('with the type chips: single and multi, pregame and live', () => {
    const net = (type: 'single' | 'multi', view: 'pregame' | 'live') => dutchStats(onlyDutchType(onlyDutchSituation(dutches, view), type));
    expect([net('single', 'pregame').profit, net('single', 'live').profit, net('multi', 'live').profit]).toEqual([100, -100, 50]);
    expect(net('multi', 'pregame')).toMatchObject({ settled: 0, pending: 1 });
  });
  it('the whole mixed dutch is in Live, on the page and in the breakdown, and none of it in Pregame', () => {
    expect(ids(onlySituation(dutches, 'live'))).toEqual(ids([...liveSingle, ...mixed]));
    expect(ids(onlySituation(dutches, 'pregame'))).toEqual(ids([...preSingle, ...preMulti]));
    expect(breakdown(dutches, 'situation').map((r) => [r.key, r.bets, r.profit]).sort()).toEqual([['live', 2, -50], ['pregame', 2, 100]]);
    expect(onlySituation(dutches, 'all')).toBe(dutches);
  });
});

describe('a rollover or ladder goes by its first bet', () => {
  const shot = [
    bet({ rolloverId: 'r', stake: 100, odds: 1.5, result: 'won', createdAt: at(1) }),
    bet({ rolloverId: 'r', stake: 150, odds: 1.5, result: 'won', createdAt: at(2), ...live }),
  ];
  it('whole, wherever its later bets were placed', () => {
    expect(onlySituation(shot, 'pregame')).toEqual(shot);
    expect(onlySituation(shot, 'live')).toEqual([]);
    expect(summarize(onlySituation(shot, 'pregame')).netProfit).toBe(125);
  });
  it('one started from a dutch split stays with its dutch', () => {
    const d = dutchBets('d', [{ stake: 50, odds: 3, result: 'won', rolloverId: 's' }, { stake: 50, odds: 3, result: 'lost', ...live }]);
    const all = [...d, bet({ rolloverId: 's', stake: 150, odds: 1.2, result: 'won', createdAt: at(3) })];
    expect(onlySituation(all, 'live')).toEqual(all);
    expect(onlySituation(all, 'pregame')).toEqual([]);
  });
  it("a ladder's live dutch rung is a live dutch, in a ladder started pregame", () => {
    const ladder = { goalRungs: null, goalAmount: null, taken: false };
    const rung = dutchBets('rung', [{ stake: 100, odds: 3, result: 'won', ...live }, { stake: 100, odds: 3, result: 'lost', ...live }]).map((b, i) => ({ ...b, rolloverId: 'l', ladder, createdAt: at(5 + i) }));
    const all = [bet({ rolloverId: 'l', ladder, stake: 100, odds: 2, result: 'won', createdAt: at(4) }), ...rung];
    expect(onlySituation(all, 'pregame')).toEqual(all);
    expect(dutchStats(onlyDutchSituation(all, 'live')).settled).toBe(1);
    expect(dutchStats(onlyDutchSituation(all, 'pregame')).settled).toBe(0);
  });
  it('a dutch leg of a rollover is not taken out of it: the money of the dutch that started it stays right', () => {
    const start = dutchBets('st', [{ stake: 50, odds: 3, result: 'won', rolloverId: 'x' }, { stake: 50, odds: 3, result: 'lost' }]);
    const second = dutchBets('leg', [{ stake: 75, odds: 3, result: 'won', ...live }, { stake: 75, odds: 3, result: 'lost', ...live }]).map((b, i) => ({ ...b, rolloverId: 'x', createdAt: at(6 + i) }));
    const all = [...start, ...second];
    expect(dutchStats(onlyDutchSituation(all, 'pregame')).profit).toBe(dutchStats(all).profit);
  });
});

it('the Bets page opened from a row has exactly its bets', () => {
  const all = [...dutches, bet({ ...live, result: 'won' }), bet({ result: 'lost' })];
  expect(ids(applyGroups(all, [{ kind: 'situation', key: 'live' }]))).toEqual(ids(onlySituation(all, 'live')));
  expect(ids(applyGroups(all, [{ kind: 'dutchSituation', key: 'live' }]))).toEqual(ids([...liveSingle, ...mixed]));
  expect(ids(applyGroups(all, [{ kind: 'dutchSituation', key: 'live' }, { kind: 'dutchType', key: 'multi' }]))).toEqual(ids(mixed));
});
