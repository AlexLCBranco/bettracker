// BT-85: dutch types (Single player / Multi player), and the Dutches block by type.
import { describe, expect, it } from 'vitest';
import { autoDutchType, dutchType, dutchTypes } from '@/lib/dutchName';
import { emptyDutchNote, readDutchPatch } from '@/lib/dutchNotes';
import { dutchStats, dutchTypeRows, onlyDutchType } from '@/lib/dutchStats';
import { applyGroups } from '@/lib/groupFilter';
import { bet, dutchBets, leg } from './helpers';

const solo = (selection: string, over: Record<string, unknown> = {}) => ({ legs: [leg({ selection })], ...over });

describe('the type rule', () => {
  it('single player: every split about the same player', () => {
    expect(autoDutchType(dutchBets('d', [solo('Jenkins 30 pts'), solo('Jenkins 6 ast')]))).toBe('single');
    expect(autoDutchType(dutchBets('d', [solo('Jenkins 30 pts'), solo('jenkins 6 ast'), solo('Jenkins 10 reb')]))).toBe('single');
  });
  it('multi player: anything else', () => {
    expect(autoDutchType(dutchBets('d', [solo('Jenkins 30 pts'), solo('Cunningham 8 ast')]))).toBe('multi');
    expect(autoDutchType(dutchBets('d', [solo('Celtics W'), solo('Draw')]))).toBe('multi');
  });
  it('a type set by hand wins, and never goes away on its own', () => {
    const bets = dutchBets('d', [solo('Jenkins 30 pts'), solo('Jenkins 6 ast')]);
    expect(dutchType({ ...emptyDutchNote('d'), type: 'multi' }, bets)).toBe('multi');
    expect(dutchType({ ...emptyDutchNote('d'), type: null }, bets)).toBe('single');
    // an old dutch with no note at all still has a type
    expect(dutchType(undefined, bets)).toBe('single');
  });
  it('the API takes only the two types', () => {
    expect(readDutchPatch({ dutchId: 'd', type: 'single' })).toEqual({ ok: true, dutchId: 'd', patch: { type: 'single' } });
    expect(readDutchPatch({ dutchId: 'd', type: 'team' })).toEqual({ ok: true, dutchId: 'd', patch: { type: null } });
  });
});

describe('the Dutches block by type', () => {
  // single: won 1 of 2 (R$ 100 at 2 and 4: +100 net); multi: lost both, R$ 50 each at 3; a pending single
  const a = dutchBets('a', [solo('Jenkins 30 pts', { odds: 2, stake: 100, result: 'won' }), solo('Jenkins 6 ast', { odds: 4, stake: 100, result: 'lost' })]);
  const b = dutchBets('b', [solo('Jenkins 30 pts', { odds: 3, stake: 50, result: 'lost' }), solo('Cunningham 8 ast', { odds: 3, stake: 50, result: 'lost' })]);
  const c = dutchBets('c', [solo('Franz 20 pts', { odds: 2, stake: 10 }), solo('Franz 5 ast', { odds: 2, stake: 10 })]);
  const plain = bet({ result: 'won', stake: 30 });
  const all = [...a, ...b, ...c, plain];

  it('one row per type, with the breakdown columns, average combined odds and splits hit', () => {
    const rows = dutchTypeRows(all);
    expect(rows.map((r) => r.label)).toEqual(['Single player', 'Multi player']);
    expect(rows[0]).toMatchObject({ key: 'single', bets: 2, pending: 1, wagered: 220, settledStake: 200, profit: 0, wins: 0, losses: 0, splitHits: 1, splitMisses: 1 });
    expect(rows[0]!.averageOdds).toBeCloseTo(4 / 3, 10);
    expect(rows[1]).toMatchObject({ key: 'multi', bets: 1, pending: 0, wagered: 100, profit: -100, roi: -1, wins: 0, losses: 1, winRate: 0, splitHits: 0, splitMisses: 2 });
    expect(rows[1]!.averageOdds).toBeCloseTo(1.5, 10);
  });
  it('a type changed by hand moves the dutch to the other row', () => {
    const rows = dutchTypeRows(all, { b: { ...emptyDutchNote('b'), type: 'single' } });
    expect(rows.map((r) => [r.key, r.bets])).toEqual([['single', 3]]);
  });
  it('the tiles for one type count only its dutches; other bets stay', () => {
    expect(dutchStats(onlyDutchType(all, 'multi')).losses).toBe(1);
    expect(dutchStats(onlyDutchType(all, 'multi')).settled).toBe(1);
    expect(onlyDutchType(all, 'single')).toContain(plain);
    expect(onlyDutchType(all, null)).toBe(all);
  });
  it('a By type row opens the Bets page on exactly its dutches', () => {
    expect(applyGroups(all, [{ kind: 'dutchType', key: 'multi' }]).map((x) => x.id)).toEqual(b.map((x) => x.id));
    expect(new Set(dutchTypes(all).values())).toEqual(new Set(['single', 'multi']));
  });
});
