// BT-131. Owner, 2026-12-18 (5 Majors on 9, 9, 8, 7 and 7 of 20 PPs): "mjs should appear always the same amount of
// times". Every Major of a level is on exactly the same number of PPs, or Build says why not and what to change.
import { describe, expect, it } from 'vitest';
import { DEFAULT_TIERS, type PPLeg, type PPTier } from '@/lib/pp';
import { effectiveScheme, evenCheck, fullGameText, gameKeys, generate, nearestCounts, rng, type PPScheme } from '@/lib/ppBuilder';

const leg = (id: string, tier: string, odds: number, game = `${id} game`, parts: string[] = []): PPLeg => ({ id, sport: '', game, market: '', selection: id, odds, tier, result: 'pending', actual: '', note: '', parts: parts.map((g) => ({ sport: '', date: '', game: g, market: '', selection: g, odds: 1.5 })) });
const scheme = (over: Partial<PPScheme> = {}): PPScheme => ({ count: 20, target: 20, bandMin: 8, bandMax: 60, majorsPerPP: [2], shotsPerPP: 1, shotsPerPPAuto: false, plannedShots: null, shotCount: 0, avoidPairs: false, seed: 1, ...over });
const many = (n: number, tier: string, prefix: string, odds = 1.8, game?: (i: number) => string | undefined) => Array.from({ length: n }, (_, i) => leg(`${prefix}${i}`, tier, odds + (i % 4) * 0.1, game?.(i)));
const mm = leg('mm', 'mm', 2);
const SEEDS = Array.from({ length: 30 }, (_, i) => i * 37 + 1);

/** Generates and checks every hard rule from the tickets alone; returns them. */
function draw(legs: PPLeg[], s: PPScheme, tiers: PPTier[] = DEFAULT_TIERS) {
  const eff = effectiveScheme({ legs, tiers }, s);
  const g = generate({ legs, tiers }, eff);
  expect(g).toMatchObject({ noDraw: false, underMin: 0, even: { ok: true } });
  expect(g.tickets).toHaveLength(s.count);
  const byId = new Map(legs.map((l) => [l.id, l]));
  const on = (id: string) => g.tickets.filter((t) => t.legIds.includes(id)).length;
  tiers.slice(1).forEach((t, k) => {
    const mine = legs.filter((l) => l.tier === t.id);
    const per = k === tiers.length - 2 && tiers.length >= 3 ? eff.shotsPerPP : s.majorsPerPP[k]!;
    if (!mine.length) return;
    for (const l of mine) expect([l.id, on(l.id)]).toEqual([l.id, (s.count * per) / mine.length]);
    for (const x of g.tickets) expect(x.legIds.filter((id) => byId.get(id)!.tier === t.id)).toHaveLength(per);
  });
  const pairs = new Map<string, number>();
  for (const t of g.tickets) {
    expect(new Set(t.legIds).size).toBe(t.legIds.length);
    const games = t.legIds.flatMap((id) => gameKeys(byId.get(id)!));
    expect(new Set(games).size).toBe(games.length); // never two legs from one game
    expect(t.legIds.reduce((p, id) => p * byId.get(id)!.odds, 1)).toBeGreaterThanOrEqual(s.bandMin - 1e-9);
    const shots = t.legIds.filter((id) => byId.get(id)!.tier === tiers.at(-1)!.id);
    for (const a of shots) for (const b of shots) if (a < b) pairs.set(`${a}|${b}`, (pairs.get(`${a}|${b}`) ?? 0) + 1);
  }
  const repeats = [...pairs.values()].reduce((x, c) => x + c - 1, 0);
  expect(g.shotRepeats).toBe(repeats);
  return g;
}

describe('every Major on the same number of PPs', () => {
  it('20 PPs × 2 over 5 Majors: 8 each, whatever the seed', () => {
    const legs = [mm, ...many(5, 'major', 'm'), ...many(10, 'shot', 's', 2.5)];
    for (const seed of SEEDS) draw(legs, scheme({ seed }));
  });
  it('one game nearly full (19 of 20 places), then exactly full, then two full games', () => {
    // Majors 8 each, shots 3 each (20 shots × 3 = 20 PPs × 3)
    const K = ['m0', 'm1', 's0'];
    const nearly = [mm, ...many(5, 'major', 'm', 1.3, (i) => (K.includes(`m${i}`) ? 'K' : undefined)), ...many(20, 'shot', 's', 1.7, (i) => (K.includes(`s${i}`) ? 'K' : undefined))];
    for (const seed of SEEDS) expect(draw(nearly, scheme({ seed, shotsPerPP: 3, bandMax: 999 })).shotRepeats).toBe(0);
    // Majors 8 each, shots 2 each: 8 + 8 + 2 + 2
    const full = (i: number, p: string) => (i < 2 ? 'K' : i < 4 ? 'L' : `${p}${i}`);
    const two = [mm, ...many(5, 'major', 'm', 1.8, (i) => full(i, 'm')), ...many(10, 'shot', 's', 2.5, (i) => full(i, 's'))];
    for (const seed of SEEDS) draw(two, scheme({ seed }));
  });
  it('two Major levels, each with its own number; 0 per PP leaves a level out', () => {
    const tiers: PPTier[] = [...DEFAULT_TIERS.slice(0, 2), { id: 'm2', name: 'Major 2' }, DEFAULT_TIERS[2]!];
    const legs = [mm, ...many(5, 'major', 'm', 1.5), ...many(4, 'm2', 'n', 1.6), ...many(10, 'shot', 's', 2.5)];
    for (const seed of SEEDS) draw(legs, scheme({ seed, majorsPerPP: [2, 1] }), tiers);
    draw(legs, scheme({ majorsPerPP: [2, 0] }), tiers);
    // 3 of the second level do not split over 20: only that level is named; left out, it does not matter
    const three = legs.filter((l) => l.id !== 'n3');
    expect(evenCheck({ legs: three, tiers }, effectiveScheme({ legs: three, tiers }, scheme({ majorsPerPP: [2, 1] }))).majors.map((x) => x.major.tier.name)).toEqual(['Major 2']);
    draw(three, scheme({ majorsPerPP: [2, 0] }), tiers);
  });
  it('combos, in either tier, count in every part’s game', () => {
    const legs = [mm, ...many(3, 'major', 'm', 1.8, (i) => `G${i}`), leg('mc', 'major', 2.2, 'G0 / X', ['G0', 'X']), leg('m4', 'major', 1.9), ...many(8, 'shot', 's', 2.5), leg('c1', 'shot', 3, 'G0 / G1', ['G0', 'G1']), leg('c2', 'shot', 3, 'X / G2', ['X', 'G2'])];
    for (const seed of SEEDS) draw(legs, scheme({ seed }));
  });
  it('the minimum holds with the even counts: the long Majors go with the short shots', () => {
    // 2.5-shots are on 6 PPs and need a Major of 1.9 or more (m3, m4: 8 places)
    const legs = [mm, ...[1.7, 1.8, 1.85, 1.95, 2.1].map((o, i) => leg(`m${i}`, 'major', o)), ...many(10, 'shot', 's', 2.5).map((l, i) => ({ ...l, odds: [2.5, 3, 3.5, 4][i % 4]! }))];
    for (const seed of SEEDS) draw(legs, scheme({ seed, majorsPerPP: [1], bandMin: 9.5 }));
  });
  it('shot pairs: none repeats where that is possible, the fewest there can be where it is not', () => {
    const legs = (n: number) => [mm, ...many(5, 'major', 'm', 1.3), ...many(n, 'shot', 's', 2.5)];
    for (const seed of SEEDS) {
      expect(draw(legs(10), scheme({ seed, shotsPerPP: 2 })).shotPairs).toBe('ok'); // 20 pairings, 45 pairs
      expect(draw(legs(4), scheme({ seed, shotsPerPP: 2 }))).toMatchObject({ shotPairs: 'unavoidable', shotRepeats: 14 }); // 20 pairings, 6 pairs
    }
  });
  it('pools cut tight on purpose (legs put in one game whenever a known even draw keeps them apart) always come out', () => {
    const r = rng(5);
    for (let k = 1; k <= 40; k++) {
      const loose = [mm, ...many(8, 'major', 'm', 1.4), ...many(10, 'shot', 's', 2)];
      const s = scheme({ seed: k, shotsPerPP: 2, bandMin: 1 });
      const known = draw(loose, s);
      const used: Set<number>[] = [];
      const tight = [...loose].sort(() => r() - 0.5).map((l) => {
        const at = known.tickets.filter((t) => t.legIds.includes(l.id)).map((t) => t.number);
        let g = used.findIndex((u) => at.every((n) => !u.has(n)));
        if (g < 0) g = used.push(new Set()) - 1;
        for (const n of at) used[g]!.add(n);
        return { ...l, game: `G${g}` };
      });
      draw(tight, { ...s, seed: k + 100 });
    }
  });
  it('the same seed gives the same PPs, another seed others', () => {
    const b = { legs: [mm, ...many(5, 'major', 'm'), ...many(10, 'shot', 's', 2.5)], tiers: DEFAULT_TIERS };
    const of = (seed: number) => generate(b, effectiveScheme(b, scheme({ seed }))).tickets.map((t) => t.legIds.join());
    expect(of(5)).toEqual(of(5));
    expect(of(5)).not.toEqual(of(6));
  });
});

describe('when it cannot hold', () => {
  it('a game too full: 22 of 20 places, named with its legs and counts', () => {
    const legs = [
      mm,
      leg('Acuff 26 pts', 'major', 1.9, 'Kings @ Pelicans'),
      leg('Acuff 8 ass', 'major', 2, 'kings @  pelicans'),
      ...many(3, 'major', 'm'),
      leg('Zion 24 pts', 'shot', 2.5, 'Kings @ Pelicans'),
      leg('Zion 4 ass', 'shot', 2.6, 'Kings @ Pelicans'),
      ...many(18, 'shot', 's', 2.5),
    ];
    const b = { legs, tiers: DEFAULT_TIERS };
    const g = generate(b, effectiveScheme(b, scheme({ shotsPerPP: 3 })));
    expect(g).toMatchObject({ tickets: [], noDraw: false });
    expect(g.even).toMatchObject({ ok: false, shots: false, majors: [] });
    expect(g.even.full.map((x) => fullGameText(x, 20))).toEqual(['Kings @ Pelicans needs 22 of 20 PPs: Acuff 26 pts 8, Acuff 8 ass 8, Zion 24 pts 3, Zion 4 ass 3. Take one out or use another game.']);
  });
  it('a combo fills each of its parts’ games', () => {
    const legs = [mm, leg('a', 'major', 2, 'A'), leg('a2', 'major', 2.1, 'A'), leg('b', 'major', 2, 'B'), leg('m', 'major', 2), ...many(10, 'shot', 's', 2.5, (i) => (i === 0 ? 'A' : undefined)).map((l, i) => (i === 1 ? leg('s1', 'shot', 3, 'A / B', ['A', 'B']) : l))];
    const b = { legs, tiers: DEFAULT_TIERS };
    // Majors on 5 each; s0 and the combo on 4 each: A 18, B 9 of 20
    draw(legs, scheme({ majorsPerPP: [1], shotsPerPP: 2 }));
    const four = effectiveScheme(b, scheme({ majorsPerPP: [1], shotsPerPP: 3 })); // shots on 6: A 22, B 11
    expect(evenCheck(b, four).full.map((g) => [g.game, g.need])).toEqual([['A', 22]]);
  });
  it('13 PPs × 2 over 5 Majors: refused, and every suggestion really works, for the shots too', () => {
    const b = { legs: [mm, ...many(5, 'major', 'm', 1.6).map((l) => ({ ...l, odds: 1.6 })), ...many(13, 'shot', 's', 3)], tiers: DEFAULT_TIERS };
    const s = scheme({ count: 13, bandMin: 5 });
    const g = generate(b, effectiveScheme(b, s));
    expect(g).toMatchObject({ tickets: [], even: { ok: false, shots: false, full: [] } });
    const fix = g.even.majors[0]!;
    expect(fix.major).toMatchObject({ per: 2, split: { places: 26, shots: 5, each: null } });
    expect(fix.fewer).toEqual({ majors: 2, each: 13 });
    expect(fix.more).toEqual({ majors: 13, each: 2 });
    // 13 shots and 5 Majors: only a multiple of 65 splits both, so no number of PPs near is offered
    expect(fix.counts).toEqual([]);
    draw([mm, ...many(2, 'major', 'm'), ...many(13, 'shot', 's', 3)], s);
    draw([mm, ...many(13, 'major', 'm'), ...many(13, 'shot', 's', 3)], s);
  });
  it('a suggested number of PPs splits the shots evenly too', () => {
    // 5 shots: 10 and 15 split both; 10 shots: 15 would not, so 10 and 20
    for (const [shots, counts] of [[5, [10, 15]], [10, [10, 20]]] as const) {
      const legs = [mm, ...many(5, 'major', 'm'), ...many(shots, 'shot', 's', 2.5)];
      const b = { legs, tiers: DEFAULT_TIERS };
      const fix = evenCheck(b, effectiveScheme(b, scheme({ count: 13 }))).majors[0]!;
      expect(fix.counts.map((x) => x.count)).toEqual(counts);
      for (const x of fix.counts) {
        expect(x.each).toBe((x.count * 2) / 5);
        draw(legs, scheme({ count: x.count }));
      }
    }
  });
  it('a suggested number per PP keeps the shots even and the average PP in its band', () => {
    // 12 PPs over 8 Majors: 2 and 4 per PP split, 1 and 3 do not
    const legs = [mm, ...many(8, 'major', 'm', 1.2), ...many(6, 'shot', 's', 2.5)];
    const b = { legs, tiers: DEFAULT_TIERS };
    const at = (over: Partial<PPScheme>) => evenCheck(b, effectiveScheme(b, scheme({ count: 12, bandMin: 1, bandMax: 999, ...over }))).majors[0]!.per;
    expect(at({ majorsPerPP: [3] })).toEqual([{ per: 2, each: 3 }, { per: 4, each: 6 }]);
    for (const per of [2, 4]) draw(legs, scheme({ count: 12, bandMin: 1, bandMax: 999, majorsPerPP: [per] }));
    // 4 per PP would take the average PP (about 17) over the band
    expect(at({ majorsPerPP: [3], bandMax: 12 })).toEqual([{ per: 2, each: 3 }]);
  });
  it('more per PP than there are Majors is refused', () => {
    const b = { legs: [mm, leg('m', 'major', 2), ...many(10, 'shot', 's', 2.5)], tiers: DEFAULT_TIERS };
    const e = evenCheck(b, effectiveScheme(b, scheme({ bandMin: 1 })));
    expect(e.majors[0]).toMatchObject({ fewer: null, more: { majors: 2, each: 20 }, per: [{ per: 1, each: 20 }], counts: [] });
  });
  it('it adds up but no draw exists: nothing is generated, never an uneven one', () => {
    // three combos that pairwise share a game, each on 5 of 10 PPs: no game is over 10, yet they cannot all fit
    const legs = [mm, leg('a', 'major', 2, '', ['A', 'B']), leg('b', 'major', 2), leg('c', 'shot', 2.5, '', ['B', 'C']), leg('d', 'shot', 2.5, '', ['A', 'C'])];
    const b = { legs, tiers: DEFAULT_TIERS };
    const g = generate(b, effectiveScheme(b, scheme({ count: 10, majorsPerPP: [1] })));
    expect(g.even.ok).toBe(true);
    expect(g).toMatchObject({ noDraw: true, tickets: [] });
  });
  it('the nearest numbers of PPs for several tiers at once; none when none is near', () => {
    expect(nearestCounts(13, [{ legs: 5, per: 2 }, { legs: 10, per: 1 }])).toEqual({ fewer: 10, more: 20 });
    expect(nearestCounts(20, [{ legs: 4, per: 1 }, { legs: 7, per: 2 }])).toEqual({ fewer: null, more: 28 });
    expect(nearestCounts(20, [{ legs: 7, per: 1 }, { legs: 9, per: 1 }])).toEqual({ fewer: null, more: null });
    expect(nearestCounts(20, [{ legs: 3, per: 0 }, { legs: 0, per: 1 }])).toEqual({ fewer: 19, more: 21 });
    expect(nearestCounts(20, [{ legs: 1, per: 2 }])).toEqual({ fewer: null, more: null });
  });
});

it('quick enough to run on every key typed: 100 PPs, 60 shots, and a pool that cannot be drawn', () => {
  const legs = [mm, ...many(10, 'major', 'm', 1.3), ...many(60, 'shot', 's', 2)];
  const t0 = performance.now();
  draw(legs, scheme({ count: 100, shotsPerPP: 3, bandMax: 999 }));
  expect(performance.now() - t0).toBeLessThan(1000);
});
