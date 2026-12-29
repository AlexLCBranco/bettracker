// BT-306: a mission's system builder: the bets of each system, how the amount is split, and what the mission refuses.
import { describe, expect, it } from 'vitest';
import { readSource } from '@/lib/betSource';
import { readBuild, type BuildDraft, type MissionPick, type PickTier, type System } from '@/lib/missionBuild';
import { buildSystem, combosOf, noSystem, picksMissing, splitAmount, systemBets, systemFigures, systemText, whyNot, withCopiedPicks } from '@/lib/missionSystem';
import { matchesMission, missionProgress, validateMission, type Mission } from '@/lib/missions';
import type { Bet } from '@/lib/types';
import { copyLegs } from '@/lib/copyBet';
import { bet, leg } from './helpers';

const TODAY = '2026-12-05';
const pick = (id: string, tier: PickTier | '', odds: string, over: Partial<MissionPick> = {}): MissionPick => ({ id, tier, sport: 'Football', game: '', market: 'Moneyline', selection: `${id} ml`, odds, ...over });
const picks = (tops: number, majors: number) => [...Array.from({ length: tops }, (_, i) => pick(`top${i + 1}`, 'major-major', '2')), ...Array.from({ length: majors }, (_, i) => pick(`mj${i + 1}`, 'major', '1.7'))];
const mission = (over: Record<string, unknown> = {}): Mission => {
  const v = validateMission({ book: 'Bet365', task: 'bet 50', target: 50, startDate: '2026-12-01', endDate: '2026-12-10', rewardAmount: 20, ...over });
  if (!v.ok) throw new Error(v.error);
  return { ...v.value, id: 'm1', createdAt: '', updatedAt: '' };
};
const draft = (over: Partial<BuildDraft> = {}): BuildDraft => ({ picks: picks(1, 4), system: null, sameStake: false, amount: '', situation: 'pregame', prices: {}, ...over });
const build = (system: System, d: Partial<BuildDraft> = {}, m = mission(), amount = 50) => buildSystem(system, { mission: m, draft: draft(d), amount, today: TODAY, dayOf: () => TODAY });
const names = (system: System, from: MissionPick[]) => combosOf(system, from).map((c) => c.map((p) => p.id).join('+'));
const sum = (ns: number[]) => Math.round(ns.reduce((a, b) => a + b, 0) * 100) / 100;

describe('the bets of each system', () => {
  it('Anchor: each major-major with each major, 1 to 3 of them', () => {
    expect(names('anchor', picks(1, 4))).toEqual(['top1+mj1', 'top1+mj2', 'top1+mj3', 'top1+mj4']);
    expect(names('anchor', picks(2, 4))).toHaveLength(8);
    expect(names('anchor', picks(3, 4))).toHaveLength(12);
    expect(noSystem('anchor', picks(4, 4))).toBe('3 major-majors at most');
    expect(noSystem('anchor', picks(0, 4))).toBe('needs a major-major');
    expect(noSystem('anchor', picks(2, 0))).toBe('needs a major');
  });

  it('a tier is never decided for him: Anchor waits for every one', () => {
    const some = [...picks(1, 1), pick('x', '', '2')];
    expect(noSystem('anchor', some)).toBe("choose every pick's tier");
    expect(names('pairs', some)).toHaveLength(3);
  });

  it('Round robin: every pick with every other, tiers ignored; All in: one bet', () => {
    expect(names('pairs', picks(1, 3))).toEqual(['top1+mj1', 'top1+mj2', 'top1+mj3', 'mj1+mj2', 'mj1+mj3', 'mj2+mj3']);
    expect(names('triples', picks(1, 3))).toEqual(['top1+mj1+mj2', 'top1+mj1+mj3', 'top1+mj2+mj3', 'mj1+mj2+mj3']);
    expect(names('all-in', picks(1, 3))).toEqual(['top1+mj1+mj2+mj3']);
    expect(noSystem('triples', picks(1, 1))).toBe('needs 3 picks');
    expect(noSystem('pairs', picks(1, 10))).toBe('55 bets, 50 at most');
  });

  it('says what a pick still lacks; an empty row is not one', () => {
    expect(picksMissing([pick('a', '', '2'), pick('b', '', '', { selection: '', market: '' })])).toBe('Type two picks or more');
    expect(picksMissing([pick('a', '', '2'), pick('b', '', '')])).toBe('b ml: type its odds');
    expect(picksMissing([pick('a', '', '2'), pick('b', '', '2', { selection: '' })])).toBe('Pick 2: type its selection');
    expect(picksMissing([pick('a', '', '2'), pick('b', '', '-110')])).toBe('');
  });
});

describe('picks copied from a bet', () => {
  const empty = (id: string, tier: PickTier | '' = '') => pick(id, tier, '', { selection: '', market: '' });
  let n = 0;
  const copied = (rows: MissionPick[], b: Bet) => withCopiedPicks(rows, copyLegs({ kind: 'pending', bet: b }), () => `new${++n}`);
  const solo = bet({ odds: 1.9, betText: 'Jokic 10 reb', legs: [leg({ sport: 'NBA', game: 'Nuggets vs Suns', market: 'Rebounds', selection: 'Jokic 10 reb', league: 'NBA Cup' })] });
  const combo = bet({ type: 'combination', odds: 4.2, legs: [leg({ selection: 'Zion 20 pts', odds: 2 }), leg({ selection: 'Trae 8 ast', odds: 2.1 })] });

  it('fills the first empty row, which keeps its tier, and changes no other', () => {
    const rows = [pick('mine', 'major', '1.7'), empty('b', 'major-major'), empty('c')];
    const got = copied(rows, solo)!;
    expect(got).toEqual([rows[0], { id: 'b', tier: 'major-major', sport: 'NBA', league: 'NBA Cup', game: 'Nuggets vs Suns', market: 'Rebounds', selection: 'Jokic 10 reb', odds: '1.90' }, rows[2]]);
  });
  it('a combination is a row per leg, new ones when the empty ones run out', () => {
    const got = copied([pick('mine', 'major', '1.7'), empty('b')], combo)!;
    expect(got.map((p) => [p.selection, p.odds, p.tier])).toEqual([['mine ml', '1.7', 'major'], ['Zion 20 pts', '2.00', ''], ['Trae 8 ast', '2.10', '']]);
    expect(new Set(got.map((p) => p.id)).size).toBe(3);
  });
  it('30 picks at most: past that nothing is copied', () => {
    expect(copied(Array.from({ length: 29 }, (_, i) => pick(`p${i}`, '', '2')), combo)).toBeNull();
  });
});

describe('the stakes', () => {
  const three = [pick('top', 'major-major', '2'), pick('a', 'major', '1.7'), pick('b', 'major', '1.6'), pick('c', 'major', '2')];

  it('same payout: in proportion to 1 / odds, adding up to the cent', () => {
    const b = build('anchor', { picks: three });
    expect(b.bets.map((x) => x.odds)).toEqual([3.4, 3.2, 4]);
    expect(b.bets.map((x) => x.stake)).toEqual([17.17, 18.24, 14.59]);
    const pays = b.bets.map((x) => x.pays);
    // a cent of stake is all that keeps them apart
    expect(Math.max(...pays) - Math.min(...pays)).toBeLessThan(0.04);
  });

  it('the cent left over goes on the largest stake, whatever the way it is split', () => {
    expect(splitAmount(10, [1, 1, 1])).toEqual([3.34, 3.33, 3.33]);
    expect(splitAmount(50, [1, 1, 1])).toEqual([16.66, 16.67, 16.67]);
    for (const n of [2, 3, 7, 12, 37]) for (const amount of [50, 99.99, 100.01, 33.33]) expect(sum(splitAmount(amount, Array.from({ length: n }, (_, i) => 1 / (1.5 + i * 0.37))))).toBe(amount);
    expect(build('pairs', { sameStake: true }).bets.map((x) => x.stake)).toEqual(Array(10).fill(5));
  });

  it("a price typed over an estimate is the bet's, in every system that has that bet", () => {
    const prices = { 'a+top': '3.5' };
    const [first, second] = build('anchor', { picks: three, prices }).bets;
    expect(first).toMatchObject({ odds: 3.5, estimated: false, estimate: 3.4, input: { odds: 3.5 } });
    expect(second!.estimated).toBe(true);
    expect(build('pairs', { picks: three, prices }).bets[0]).toMatchObject({ odds: 3.5 });
    expect(whyNot(build('anchor', { picks: three, prices: { 'a+top': 'x' } }))).toBe('1 of 3 odds cannot be read');
  });

  it('on bonus money a win pays without the stake, and those are what is made equal', () => {
    const b = build('anchor', { picks: three }, mission({ counts: 'bonus' }));
    expect(sum(b.bets.map((x) => x.stake))).toBe(50);
    expect(b.bets[0]!.input!.money).toBe('bonus');
    const pays = b.bets.map((x) => x.pays);
    expect(Math.max(...pays) - Math.min(...pays)).toBeLessThan(0.04);
  });
});

describe('what the mission refuses', () => {
  it('a combination under the minimum odds, with its reason', () => {
    const three = [pick('top', 'major-major', '2'), pick('a', 'major', '1.4'), pick('b', 'major', '1.6')];
    const b = build('anchor', { picks: three }, mission({ minOdds: 3 }));
    expect(b.bets.map((x) => x.misses)).toEqual([['under odds 3.00'], []]);
    expect(whyNot(b)).toBe('1 of 2 under odds 3.00');
    expect(whyNot(build('anchor', { picks: three, prices: { 'a+top': '3' } }, mission({ minOdds: 3 })))).toBe('');
  });

  it('every other condition too, and always the same as the rule', () => {
    const why = (over: Record<string, unknown>, d: Partial<BuildDraft> = {}) => whyNot(build('anchor', d, mission(over)));
    expect(why({})).toBe('');
    expect(why({ betType: 'solo' })).toBe('not solo');
    expect(why({ sport: 'Basketball' })).toBe('not all Basketball');
    expect(why({ minStake: 13 })).toMatch(/^stakes under R\$\s13,00$/);
    expect(why({ minLegs: 3 })).toBe('under 3 selections');
    expect(why({ minLegOdds: 1.8 })).toBe('selections under 1.80');
    expect(why({ situation: 'live' })).toBe('not live');
    expect(why({ situation: 'live' }, { situation: 'live' })).toBe('');
    expect(why({ market: 'Corners' })).toBe('not all on Corners');
    expect(why({ league: 'La Liga' })).toBe('not all in La Liga');
    expect(why({ league: 'La Liga' }, { picks: picks(1, 2).map((p) => ({ ...p, league: 'la liga' })) })).toBe('');
    expect(why({ startDate: '2026-12-06' })).toBe('placed before it starts');
    for (const over of [{}, { minOdds: 5 }, { market: 'Corners' }]) for (const b of build('pairs', {}, mission(over)).bets) expect(matchesMission(mission(over), b.input as Bet)).toBe(!b.misses.length);
  });

  it('a pick on a later part of the game makes a live bet', () => {
    const two = [pick('top', 'major-major', '2'), pick('a', 'major', '1.7', { selection: 'a ml @2h' })];
    expect(build('anchor', { picks: two }).bets[0]!.input).toMatchObject({ situation: 'live', type: 'combination', legs: [{ part: 'full' }, { selection: 'a ml', part: '2h' }] });
  });
});

describe('BT-307: the systems side by side', () => {
  const four = [pick('top', 'major-major', '2'), pick('a', 'major', '1.5'), pick('b', 'major', '1.6'), pick('c', 'major', '1.4'), pick('d', 'major', '2')];
  const line = (system: System, m = mission({ minOdds: 3 }), d: Partial<BuildDraft> = {}) => {
    const b = build(system, { picks: four, ...d }, m);
    return { b, why: whyNot(b), x: systemFigures(b)! };
  };

  it('1 major-major and 4 majors on a mission with minimum odds 3: what fits, and why the others do not', () => {
    expect(line('anchor').why).toBe('1 of 4 under odds 3.00');
    // 2 × 1.4, and four of the six pairs of majors
    expect(line('pairs').why).toBe('5 of 10 under odds 3.00');
    expect(line('triples').b.bets).toHaveLength(10);
    expect(line('all-in').why).toBe('');
    expect(line('anchor', mission()).why).toBe('');
    // a price typed greys it, or lets it be taken
    expect(line('anchor', undefined, { prices: { 'c+top': '3' } }).why).toBe('');
    expect(line('all-in', undefined, { prices: { 'a+b+c+d+top': '2.9' } }).why).toBe('under odds 3.00');
  });

  it('each line: the stakes, what a win pays, every pick winning, and the worst single loss', () => {
    const { x } = line('anchor', mission(), { sameStake: true });
    expect(x.stakes).toEqual([12.5, 12.5]);
    expect(x.pays).toEqual([35, 50]);
    expect(x.all).toBe(162.5);
    // the major-major is in every bet
    expect([x.oneLost, x.worst.id]).toEqual([0, 'top']);
    const pairs = line('pairs', mission(), { sameStake: true }).x;
    // the bets without the first pick at 2: 1.5×1.6, 1.5×1.4, 1.5×2, 1.6×1.4, 1.6×2, 1.4×2, at 5 each
    expect([pairs.oneLost, pairs.worst.id]).toEqual([78.7, 'top']);
    expect(line('all-in', mission()).x).toMatchObject({ stakes: [50, 50], oneLost: 0 });
    expect(systemFigures(build('triples', { picks: four.slice(0, 2) }))).toBeNull();
  });
});

describe('once logged', () => {
  const source = { kind: 'mission' as const, mission: 'm1', system: 'anchor' as const };
  it('the bets fill the mission, and its card finds them by their source', () => {
    const made = build('anchor').bets.map((b, i) => bet({ ...b.input!, id: `b${i}`, legs: [], source }));
    expect(missionProgress(mission(), made, TODAY)).toMatchObject({ state: 'done', value: 50 });
    expect(systemBets({ id: 'm1' }, [...made, bet()]).map((x) => systemText(x.system, x.bets))).toEqual(['Anchor · 4 bets']);
    expect(systemBets({ id: 'other' }, made)).toEqual([]);
  });

  it('the source and the picks read back as they were; what does not read is left out', () => {
    expect(readSource(JSON.stringify(source))).toEqual(source);
    expect(readSource({ ...source, system: 'lucky' })).toBeNull();
    const kept = { draft: draft({ system: 'anchor', prices: { 'mj1+top1': '3.5' } }), logged: [{ system: 'anchor' as const, sameStake: true, picks: picks(1, 2), at: '2026-12-05T10:00:00.000Z' }] };
    expect(readBuild(JSON.stringify(kept))).toEqual(kept);
    expect(mission({ build: kept }).build).toEqual(kept);
    expect(readBuild('nonsense')).toBeNull();
    expect(readBuild({ draft: null, logged: [{ system: 'lucky', at: '' }] })).toBeNull();
  });
});
