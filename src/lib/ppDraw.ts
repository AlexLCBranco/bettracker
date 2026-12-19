// BT-131: the draw of a PP batch: which Majors and PP shots go on which PP. Plain search, no AI, no imports: the rules
// (who is in, how many PPs each, what shares a game) are worked out in ppBuilder.ts and handed over as numbers.
//
// Every leg's number of PPs, and every PP's number of legs per group, hold from the first step to the last: the draw
// starts from a random deal with the right counts and only ever SWAPS two legs of one group between two PPs. The swaps
// then clear, most important first: two legs from one game on a PP (hard), a PP under the minimum odds (hard), two shots
// together on more than one PP, two PPs the same; last, where asked, repeated pairs of any legs, and the target.
// Majors and shots move in the same search, so a game with many legs gets its room whatever tier they are in.

/** A tier's legs on the PPs: each on exactly `each` PPs, `per` on every PP (legs × each = PPs × per). */
export interface DrawGroup {
  shots: boolean;
  per: number;
  each: number;
  legs: { id: string; odds: number; games: string[] }[];
}

export interface DrawInput {
  /** What is on each PP already (its Major-majors): their ids, games and odds multiplied. */
  fixed: { ids: string[]; games: string[]; odds: number }[];
  groups: DrawGroup[];
  min: number;
  target: number;
  avoidPairs: boolean;
  rand: () => number;
}

export interface Draw {
  /** Per PP, the group legs' ids (the fixed ones not included). */
  pps: string[][];
  /** Legs on a PP with another from their game: 0, or the draw is no good. */
  clashes: number;
  underMin: number;
  /** Shot pairings beyond the first of each pair. */
  shotRepeats: number;
  /** PPs the same as an earlier one. */
  repeats: number;
}

// one step of a higher rule outweighs any swap's worth of the lower ones
const CLASH = 1e7;
const UNDER = 1e5;
const SHOTS = 1e3;
const SAME = 20;
const PAIR = 1;
const TARGET = 0.3;

/** Swaps without getting better before giving up, by the worst rule still broken, and fresh deals when a game still clashes. */
const PATIENCE = { clash: 600, under: 300, shots: 600, same: 60 };
const DEALS = 4;
/** Random swaps tried per PP at the end, for the target. */
const POLISH = 60;

/** The lowest possible sum of c × (c - 1) ÷ 2 when `n` pairings fall on `pairs` different pairs. */
const fewest = (n: number, pairs: number) => {
  if (!pairs) return 0;
  const q = Math.floor(n / pairs);
  const r = n - q * pairs;
  return (r * (q + 1) * q + (pairs - r) * q * (q - 1)) / 2;
};

export function drawPPs({ fixed, groups, min, target, avoidPairs, rand }: DrawInput): Draw {
  const N = fixed.length;
  const legs = groups.flatMap((g, group) => g.legs.map((l) => ({ ...l, group, shot: g.shots })));
  const M = legs.length;
  // the slots of every PP: slotGroup[p] = the group whose legs sit in slot p
  const slotGroup = groups.flatMap((g, i) => Array.from({ length: g.per }, () => i));
  const Q = slotGroup.length;
  const lnOdds = legs.map((l) => Math.log(l.odds));
  const lnMin = Math.log(min > 0 ? min : 1e-9) - 1e-9;
  const lnTarget = Math.log(target > 0 ? target : 1);
  // 1 = never on one PP (the same leg twice included)
  const clash = new Uint8Array(M * M);
  const together = new Float64Array(M * M); // what a repeated pair weighs
  legs.forEach((a, i) => legs.forEach((b, j) => {
    if (i === j || a.games.some((k) => b.games.includes(k))) clash[i * M + j] = 1;
    together[i * M + j] = a.shot && b.shot ? SHOTS : avoidPairs ? PAIR : 0;
  }));
  const taken = new Uint8Array(N * M);
  fixed.forEach((f, n) => legs.forEach((l, i) => {
    if (l.games.some((k) => f.games.includes(k))) taken[n * M + i] = 1;
  }));
  // a number per leg: PPs with the same sum are the same PP
  const mark = legs.map(() => Math.floor(rand() * 2 ** 40));
  const fixedMark = new Map<string, number>();
  for (const f of fixed) for (const id of f.ids) if (!fixedMark.has(id)) fixedMark.set(id, Math.floor(rand() * 2 ** 40));

  // the fewest repeated shot pairs there can be: nothing to look for under it
  const shotLegs = legs.flatMap((l, i) => (l.shot ? [i] : []));
  let shotPairs = 0;
  for (const a of shotLegs) for (const b of shotLegs) if (a < b && !clash[a * M + b]) shotPairs++;
  const shotsPer = groups.reduce((x, g) => x + (g.shots ? g.per : 0), 0);
  const shotFloor = fewest((N * shotsPer * (shotsPer - 1)) / 2, shotPairs);

  const at = new Int32Array(N * Q); // the leg in slot p of PP n
  const sum = new Float64Array(N); // ln odds
  const sig = new Float64Array(N);
  const sigs = new Map<number, number>();
  const count = new Int32Array(M * M); // PPs each pair is on
  const bump = (m: Map<number, number>, k: number, d: number) => m.set(k, (m.get(k) ?? 0) + d);
  const pairOn = (a: number, b: number, d: number) => {
    count[a * M + b]! += d;
    if (a !== b) count[b * M + a]! += d;
  };

  /** Works out every sum from what sits in the slots. */
  const load = () => {
    sigs.clear();
    count.fill(0);
    for (let n = 0; n < N; n++) {
      sum[n] = Math.log(fixed[n]!.odds);
      sig[n] = fixed[n]!.ids.reduce((a, id) => a + fixedMark.get(id)!, 0);
      for (let p = 0; p < Q; p++) {
        const a = at[n * Q + p]!;
        sum[n]! += lnOdds[a]!;
        sig[n]! += mark[a]!;
        for (let q = p + 1; q < Q; q++) pairOn(a, at[n * Q + q]!, 1);
      }
      bump(sigs, sig[n]!, 1);
    }
  };

  /** A random deal with the right counts. */
  const deal = () => {
    let slot = 0;
    groups.forEach((g, gi) => {
      const first = legs.findIndex((l) => l.group === gi);
      const bag = g.legs.flatMap((_, i) => Array.from({ length: g.each }, () => first + i));
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [bag[i], bag[j]] = [bag[j]!, bag[i]!];
      }
      for (let n = 0; n < N; n++) for (let p = 0; p < g.per; p++) at[n * Q + slot + p] = bag[n * g.per + p]!;
      slot += g.per;
    });
    load();
  };

  const under = (x: number) => (x < lnMin ? UNDER * (1 + lnMin - x) : 0);
  const off = (x: number) => TARGET * Math.abs(x - lnTarget);

  /** What PP n breaks, and the worst of it. */
  const tally = () => {
    const t = { cost: 0, clashes: 0, underMin: 0, shots: 0, same: 0, bad: { clash: [] as number[], under: [] as number[], shots: [] as number[], same: [] as number[] } };
    for (let n = 0; n < N; n++) {
      let c = 0;
      let s = 0;
      for (let p = 0; p < Q; p++) {
        const a = at[n * Q + p]!;
        c += taken[n * M + a]!;
        for (let q = p + 1; q < Q; q++) {
          const k = a * M + at[n * Q + q]!;
          c += clash[k]!;
          // c × (c - 1) ÷ 2 per pair, shared out over the PPs it is on
          t.cost += (together[k]! * (count[k]! - 1)) / 2;
          if (together[k] === SHOTS) s += (count[k]! - 1) / 2;
        }
      }
      if (c) t.bad.clash.push(n);
      if (sum[n]! < lnMin) {
        t.underMin++;
        t.bad.under.push(n);
      }
      if (s) t.bad.shots.push(n);
      if (sigs.get(sig[n]!)! > 1) t.bad.same.push(n);
      t.clashes += c;
      t.shots += s;
      t.cost += CLASH * c + under(sum[n]!) + off(sum[n]!);
    }
    for (const c of sigs.values()) if (c > 1) t.same += c - 1;
    t.cost += SAME * t.same;
    return t;
  };

  /** What swapping slot p of PP i with slot q of PP j adds to the cost (less than 0: better). */
  const gain = (i: number, p: number, j: number, q: number): number => {
    const a = at[i * Q + p]!;
    const b = at[j * Q + q]!;
    let clashes = taken[i * M + b]! - taken[i * M + a]! + taken[j * M + a]! - taken[j * M + b]!;
    let pairs = 0;
    for (let r = 0; r < Q; r++) {
      if (r !== p) {
        const x = at[i * Q + r]!;
        clashes += clash[b * M + x]! - clash[a * M + x]!;
        if (together[a * M + x]) {
          // a leg on both PPs keeps its pairs: they only change places
          let both = false;
          for (let y = 0; y < Q; y++) if (y !== q && at[j * Q + y] === x) both = true;
          if (!both) pairs += together[a * M + x]! * (count[b * M + x]! - count[a * M + x]! + 1);
        }
      }
      if (r !== q) {
        const x = at[j * Q + r]!;
        clashes += clash[a * M + x]! - clash[b * M + x]!;
        if (together[b * M + x]) {
          let both = false;
          for (let y = 0; y < Q; y++) if (y !== p && at[i * Q + y] === x) both = true;
          if (!both) pairs += together[b * M + x]! * (count[a * M + x]! - count[b * M + x]! + 1);
        }
      }
    }
    const d = lnOdds[b]! - lnOdds[a]!;
    const si = sum[i]!;
    const sj = sum[j]!;
    const m = mark[b]! - mark[a]!;
    const [oi, oj, ni, nj] = [sig[i]!, sig[j]!, sig[i]! + m, sig[j]! - m];
    let same = 0;
    if (ni !== oj) {
      // (ni = oj: the two PPs only trade places)
      if (oi === oj) same -= Math.min(2, sigs.get(oi)! - 1);
      else same -= Number(sigs.get(oi)! > 1) + Number(sigs.get(oj)! > 1);
      if (ni === nj) same += (sigs.get(ni) ?? 0) > 0 ? 2 : 1;
      else same += Number((sigs.get(ni) ?? 0) > 0) + Number((sigs.get(nj) ?? 0) > 0);
    }
    return CLASH * clashes + pairs + SAME * same + under(si + d) - under(si) + under(sj - d) - under(sj) + off(si + d) - off(si) + off(sj - d) - off(sj);
  };

  const swap = (i: number, p: number, j: number, q: number) => {
    const a = at[i * Q + p]!;
    const b = at[j * Q + q]!;
    const move = (n: number, slot: number, from: number, to: number) => {
      for (let r = 0; r < Q; r++) if (r !== slot) {
        pairOn(from, at[n * Q + r]!, -1);
        pairOn(to, at[n * Q + r]!, 1);
      }
      at[n * Q + slot] = to;
      sum[n]! += lnOdds[to]! - lnOdds[from]!;
      const left = sigs.get(sig[n]!)! - 1;
      if (left) sigs.set(sig[n]!, left);
      else sigs.delete(sig[n]!);
      sig[n]! += mark[to]! - mark[from]!;
      bump(sigs, sig[n]!, 1);
    };
    move(i, p, a, b);
    move(j, q, b, a);
  };

  let best: { at: Int32Array; t: ReturnType<typeof tally> } | null = null;
  const search = () => {
    deal();
    let t = tally();
    let mine = { at: at.slice(), t };
    const barred = new Map<number, number>(); // PP × leg: not back before this step
    let idle = 0;
    for (let step = 1; ; step++) {
      const b = t.bad;
      const todo = b.clash.length ? b.clash : b.under.length ? b.under : t.shots > shotFloor + 1e-9 ? b.shots : b.same;
      if (!todo.length) break;
      const m = mine.t.bad;
      if (idle > (m.clash.length ? PATIENCE.clash : m.under.length ? PATIENCE.under : mine.t.shots > shotFloor + 1e-9 ? PATIENCE.shots : PATIENCE.same)) break;
      const i = todo[Math.floor(rand() * todo.length)]!;
      let low = Infinity;
      let pick: [number, number, number] | null = null;
      let ties = 0;
      for (let p = 0; p < Q; p++) {
        const a = at[i * Q + p]!;
        for (let j = 0; j < N; j++) {
          if (j === i) continue;
          for (let q = 0; q < Q; q++) {
            if (slotGroup[q] !== slotGroup[p]) continue;
            const x = at[j * Q + q]!;
            if (x === a) continue;
            const g = gain(i, p, j, q);
            if (g > low) continue;
            if (((barred.get(j * M + a) ?? 0) > step || (barred.get(i * M + x) ?? 0) > step) && t.cost + g >= mine.t.cost - 1e-6) continue;
            ties = g < low ? 1 : ties + 1;
            if (g < low || rand() * ties < 1) pick = [p, j, q];
            low = g;
          }
        }
      }
      idle++;
      if (!pick) continue;
      const [p, j, q] = pick;
      const wait = step + 5 + Math.floor(rand() * 10);
      barred.set(i * M + at[i * Q + p]!, wait);
      barred.set(j * M + at[j * Q + q]!, wait);
      swap(i, p, j, q);
      t = tally();
      if (t.cost < mine.t.cost - 1e-6) {
        // the target alone getting better is not worth searching on for
        if (mine.t.cost - t.cost > SAME / 2) idle = 0;
        mine = { at: at.slice(), t };
      }
    }
    if (!best || mine.t.cost < best.t.cost) best = mine;
  };
  for (let i = 0; i < DEALS && N > 0 && Q > 0 && (!best || (best as { t: { clashes: number } }).t.clashes > 0); i++) search();
  const found = best as { at: Int32Array; t: ReturnType<typeof tally> } | null;
  if (!found) {
    deal();
    const t = tally();
    return { pps: fixed.map(() => []), clashes: 0, underMin: t.underMin, shotRepeats: 0, repeats: t.same };
  }

  // the target (and the pairs to avoid): swaps that only make it better
  if (!found.t.clashes) {
    at.set(found.at);
    load();
    for (let k = 0; k < N * POLISH && N > 1; k++) {
      const i = Math.floor(rand() * N);
      const j = (i + 1 + Math.floor(rand() * (N - 1))) % N;
      const p = Math.floor(rand() * Q);
      const q = Math.floor(rand() * Q);
      if (slotGroup[p] !== slotGroup[q] || at[i * Q + p] === at[j * Q + q]) continue;
      if (gain(i, p, j, q) < -1e-9) swap(i, p, j, q);
    }
    found.at = at.slice();
    found.t = tally();
  }
  let shotRepeats = 0;
  for (const a of shotLegs) for (const b of shotLegs) if (a < b && count[a * M + b]! > 1) shotRepeats += count[a * M + b]! - 1;
  return {
    pps: fixed.map((_, n) => Array.from(found.at.subarray(n * Q, (n + 1) * Q), (i) => legs[i]!.id)),
    clashes: found.t.clashes,
    underMin: found.t.underMin,
    shotRepeats,
    repeats: found.t.same,
  };
}
