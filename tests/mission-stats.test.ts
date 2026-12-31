// BT-308: the Missions page's Stats: per system, tier and book, lost by one, the running net, and what a card keeps.
import { describe, expect, it } from 'vitest';
import { comboKey, type LoggedSystem, type MissionPick, type PickTier, type System } from '@/lib/missionBuild';
import { combosOf } from '@/lib/missionSystem';
import { validateMission, type Mission } from '@/lib/missions';
import { bestAndWorst, cardMoney, cardSystems, isFinished, missionBooks, missionLostByOne, missionPoints, missionRuns, missionsBetween, missionTiers, missionTotal, orderRows, systemStats } from '@/lib/missionStats';
import type { Bet, Result } from '@/lib/types';
import { validateBatch, type PPBatch } from '@/lib/pp';
import { bet, leg } from './helpers';

const TODAY = '2026-12-20';
const pick = (id: string, tier: PickTier | '', odds: string): MissionPick => ({ id, tier, sport: 'Football', game: '', market: 'Moneyline', selection: `${id} ml`, odds });
const mission = (id: string, over: Record<string, unknown> = {}, logged: LoggedSystem[] = []): Mission => {
  const v = validateMission({ book: 'Bet365', task: `task ${id}`, target: 40, startDate: '2026-12-01', endDate: '2026-12-10', rewardAmount: 25, build: { draft: null, logged }, ...over });
  if (!v.ok) throw new Error(v.error);
  return { ...v.value, id, createdAt: `2026-12-01T00:00:0${id.length}Z`, updatedAt: '' };
};
const log = (system: System, picks: MissionPick[]): LoggedSystem => ({ system, sameStake: true, picks, at: '2026-12-02T00:00:00Z' });
/** The bets a system makes, R$ 10 each, settled by how the picks went. */
const betsOf = (m: string, system: System, picks: MissionPick[], went: Record<string, Result>, over: Partial<Bet> = {}): Bet[] =>
  combosOf(system, picks).map((combo) => {
    const results = combo.map((p) => went[p.id] ?? 'pending');
    const result = results.includes('lost') ? 'lost' : results.includes('pending') ? 'pending' : 'won';
    return bet({ id: `${m} ${comboKey(combo)}`, type: 'combination', stake: 10, odds: 3, result, placedDate: '2026-12-02', legs: combo.map((p, i) => leg({ sport: 'Football', game: '', market: 'Moneyline', selection: p.selection, odds: Number(p.odds), result: results[i] })), source: { kind: 'mission', mission: m, system }, ...over });
  });

// an Anchor claimed: barca loses and kills three of the four; all of them at 3.00
const anchor = [pick('barca', 'major-major', '2'), pick('real', 'major-major', '1.6'), pick('a', 'major', '1.5'), pick('b', 'major', '1.5')];
const m1 = mission('A', { claimEntryId: 'e1' }, [log('anchor', anchor)]);
const b1 = betsOf('A', 'anchor', anchor, { barca: 'lost', real: 'won', a: 'won', b: 'won' });
// a round robin that ran out: one pick lost out of three
const pairs = [pick('x', 'major', '2'), pick('y', 'major', '2'), pick('z', '', '4')];
const m2 = mission('BB', { book: 'Betano', target: 100, startDate: '2026-12-03' }, [log('pairs', pairs)]);
const b2 = betsOf('BB', 'pairs', pairs, { x: 'lost', y: 'won', z: 'lost' }, { book: 'Betano', placedDate: '2026-12-04' });
// the 25 of bonus m1 paid, played on one PP at 3.00
const batch = (from: string, result: string, over: Record<string, unknown> = {}): PPBatch => {
  const v = validateBatch({ placedDate: '2026-12-12', book: 'Bet365', stake: 25, money: 'bonus', bonusFrom: from, legs: [{ id: 'l', selection: 'x', odds: 3, tier: 'mm', result }], tickets: [{ id: 't', number: 1, legIds: ['l'], placed: true }], ...over });
  if (!v.ok) throw new Error(v.error);
  return { ...v.value, id: `b-${from}-${result}`, createdAt: '2026-12-12T00:00:00Z', updatedAt: '' };
};
const run = (batches: PPBatch[]) => missionRuns([m2, m1], [...b1, ...b2], TODAY, [], [m2, m1], batches);
const both = run([batch('A', 'won')]);

describe('the money', () => {
  it('the total is the bets and what the PP batch paid for the bonus claimed', () => {
    // 2 won at 3.00 (+40), 2 lost (-20); three lost (-30)
    expect(missionTotal(both)).toMatchObject({ missions: 2, claimed: 1, expired: 1, bets: 7, won: 2, pending: 0, staked: { real: 70 }, net: { real: -10 }, bonus: { bonus: 25 }, paid: { real: 50, hypothetical: 0 }, unplayed: 0, plus: { real: 40, hypothetical: 0 } });
  });

  it('BT-309: a bonus on no batch, or on one still running, is apart and in no sum; one that lost paid 0', () => {
    const apart = { bonus: { real: 0, bonus: 25 }, paid: null, unplayed: 25, plus: { real: -10 } };
    expect(missionTotal(run([]))).toMatchObject(apart);
    expect(missionTotal(run([batch('A', 'pending')]))).toMatchObject(apart);
    expect(missionTotal(run([batch('A', 'lost')]))).toMatchObject({ paid: { real: 0 }, unplayed: 0, plus: { real: -10 } });
    // nothing settled and nothing paid: "-", not 25
    expect(missionTotal(missionRuns([m1], [], TODAY))).toMatchObject({ unplayed: 25, plus: null });
    // a reward in real money is itself
    expect(missionTotal(missionRuns([mission('A', { claimEntryId: 'e', rewardMoney: 'real' })], [], TODAY))).toMatchObject({ paid: { real: 25 }, unplayed: 0, plus: { real: 25 } });
  });

  it("BT-356: a card's own plus/minus is the Stats' line of that mission alone", () => {
    const hypo = (over: Record<string, unknown> = {}) => mission('H', { counts: 'hypothetical', rewardMoney: 'hypothetical', rewardAmount: 1000, ...over });
    // his six bets on the "Old Book" card
    const six = ([['won', 434.29], ['lost', 225.13], ['lost', 151.97], ['lost', 348.03], ['won', 415], ['won', 490]] as const).map(([result, x], i) =>
      bet({ id: `h${i}`, money: 'hypothetical', stake: x, odds: 2, result, placedDate: '2026-12-02', source: { kind: 'mission', mission: 'H' } }),
    );
    const said = (m: Mission, bets: Bet[], batches: PPBatch[] = []) => cardMoney(missionRuns([m], bets, TODAY, [], [m], batches)[0]!);
    const net = [{ money: 'hypothetical', amount: 614.16 }];
    expect(said(hypo(), six)).toEqual({ net, plus: null });
    expect(said(hypo({ claimEntryId: 'e' }), six)).toEqual({ net, plus: [{ money: 'hypothetical', amount: 1614.16 }] });
    // a bonus counts once it is played
    expect(said(hypo({ claimEntryId: 'e', hypoBonus: true }), six)).toEqual({ net, plus: null });
    expect(said(m1, b1)).toEqual({ net: [{ money: 'real', amount: 20 }], plus: null });
    expect(said(m1, b1, [batch('A', 'won')])).toEqual({ net: [{ money: 'real', amount: 20 }], plus: [{ money: 'real', amount: 70 }] });
    // open bets say nothing yet; even is 0 in the mission's own money
    expect(said(hypo(), six.map((b) => ({ ...b, result: 'pending' as const })))).toEqual({ net: null, plus: null });
    expect(said(hypo(), [six[4]!, { ...six[4]!, id: 'x', result: 'lost' }])).toEqual({ net: [{ money: 'hypothetical', amount: 0 }], plus: null });
  });

  it('per system, best plus/minus first; a heading orders by it', () => {
    const rows = systemStats(both);
    expect(rows.map((r) => [r.label, r.missions, r.claimed, r.expired, r.bets, r.won, r.staked.real, r.net!.real, r.bonus.bonus, r.plus!.real])).toEqual([
      ['Anchor', 1, 1, 0, 4, 2, 40, 20, 25, 70],
      ['Round robin pairs', 1, 0, 1, 3, 0, 30, -30, 0, -30],
    ]);
    expect(bestAndWorst(rows)).toEqual({ best: 'anchor', worst: 'pairs' });
    expect(orderRows(rows, 'expired', true).map((r) => r.key)).toEqual(['pairs', 'anchor']);
    expect(orderRows(rows, 'staked', false).map((r) => r.key)).toEqual(['pairs', 'anchor']);
  });

  it('nothing is best or worst until two systems have settled bets, and "No system" is not one', () => {
    const typed = mission('CCC', { book: 'Superbet' });
    const plain = bet({ book: 'Superbet', stake: 40, odds: 2, result: 'lost', placedDate: '2026-12-02' });
    const rows = systemStats(missionRuns([m1, typed], [...b1, plain], TODAY));
    expect(rows.map((r) => [r.label, r.plus!.real])).toEqual([['Anchor', 20], ['No system', -40]]);
    expect(bestAndWorst(rows)).toBeNull();
  });

  it('a mission with two systems shares its bonus by the stakes: the lines add up to the total', () => {
    const m = mission('D', { claimEntryId: 'e' }, [log('anchor', anchor), log('all-in', anchor)]);
    const runs = missionRuns([m], [...betsOf('D', 'anchor', anchor, { barca: 'won', real: 'won', a: 'won', b: 'won' }), ...betsOf('D', 'all-in', anchor, { barca: 'won', real: 'won', a: 'won', b: 'won' })], TODAY, [], [m], [batch('D', 'won')]);
    const rows = systemStats(runs);
    expect(rows.map((r) => [r.key, r.bonus.bonus, r.paid!.real])).toEqual([['anchor', 20, 40], ['all-in', 5, 10]]);
    expect(rows.reduce((s, r) => s + r.plus!.real, 0)).toBe(missionTotal(runs).plus!.real);
  });

  it('a bet that counts for two missions is added once, on the one it was built for', () => {
    const other = mission('E', { startDate: '2026-11-20' });
    const runs = missionRuns([other, m1], b1, TODAY);
    expect(runs.map((r) => [r.mission.id, r.bets.length])).toEqual([['E', 0], ['A', 4]]);
    expect(missionTotal(runs).staked.real).toBe(40);
  });

  it('nothing settled is "-", never 0; H$ is never added to real money', () => {
    const open = missionRuns([mission('A', {}, [log('anchor', anchor)])], betsOf('A', 'anchor', anchor, {}), '2026-12-05');
    expect(systemStats(open)[0]).toMatchObject({ pending: 4, net: null, plus: null });
    expect(missionTiers(open, betsOf('A', 'anchor', anchor, {}))[0]).toMatchObject({ pending: 2, hitRate: null, implied: null });
    const play = betsOf('A', 'anchor', anchor, { barca: 'won', a: 'won' }, { money: 'hypothetical' });
    expect(missionTotal(missionRuns([m1], play, TODAY))).toMatchObject({ net: { real: 0, hypothetical: 20 }, plus: { real: 0, hypothetical: 20 } });
  });

  it('per book, and by the day it started', () => {
    expect(missionBooks(both).map((r) => [r.label, r.missions, r.claimed, r.plus!.real])).toEqual([['Bet365', 1, 1, 70], ['Betano', 1, 0, -30]]);
    expect(missionsBetween([m1, m2], '2026-12-02', '').map((m) => m.id)).toEqual(['BB']);
    expect(missionsBetween([m1, m2], '', '2026-12-02').map((m) => m.id)).toEqual(['A']);
  });

  it('a mission still to start is not one run', () => {
    expect(missionRuns([m1], [], '2026-11-30')).toEqual([]);
  });
});

describe('the picks', () => {
  it("a tier's hit rate against the chance its odds implied, each pick once", () => {
    const [top, major, none] = missionTiers(both, [...b1, ...b2]);
    expect(top).toMatchObject({ label: 'Major-major', won: 1, lost: 1, hitRate: 0.5 });
    expect(top!.implied).toBeCloseTo((1 / 2 + 1 / 1.6) / 2);
    expect(major).toMatchObject({ label: 'Major', won: 3, lost: 1, hitRate: 0.75 });
    expect(major!.implied).toBeCloseTo((2 / 1.5 + 2 / 2) / 4);
    expect(none).toMatchObject({ label: 'No tier', lost: 1 });
  });

  it('a bet marked won as a whole says it of its legs; a pick with no bet left counts nowhere', () => {
    const bets = betsOf('A', 'anchor', anchor, {}).slice(0, 1).map((b) => ({ ...b, result: 'won' as const }));
    expect(cardSystems(m1, bets)[0]!.picks.map((p) => [p.pick.id, p.result])).toEqual([['barca', 'won'], ['real', null], ['a', 'won'], ['b', null]]);
    expect(missionTiers(missionRuns([m1], bets, TODAY), bets).map((r) => r.won + r.lost + r.pending)).toEqual([1, 1]);
  });

  it('lost by one: only a combination otherwise complete, most first', () => {
    // x+z lost both: neither killed it
    expect(missionLostByOne(both, [...b1, ...b2]).map((x) => [x.mission.id, x.name, x.count])).toEqual([['A', 'barca ml', 2], ['BB', 'x ml', 1], ['BB', 'z ml', 1]]);
  });

  it("a card keeps its system and picks when the bets are gone", () => {
    expect(cardSystems(m1, [])).toMatchObject([{ system: 'anchor', bets: [], picks: [{ result: null, odds: 2 }, {}, {}, {}] }]);
    expect(['claimed', 'nothing', 'expired', 'done', 'waiting', 'active'].map((s) => isFinished(s as 'done'))).toEqual([true, true, true, false, false, false]);
  });
});

it('the graph: a point per mission, oldest first, with the net so far', () => {
  expect(missionPoints(both, [...b1, ...b2])).toMatchObject([
    { id: 'A', name: 'Bet365: task A', date: '2026-12-01', rates: { 'major-major': 0.5, major: 1 }, running: { real: 70 } },
    { id: 'BB', name: 'Betano: task BB', rates: { 'major-major': null, major: 0.5 }, running: { real: 40 } },
  ]);
});
