// BT-212: a no brainer logged twice with one save. The two bets (or dutches) are ordinary bets, each in every count, total
// and record; `Bet.pair` only ties each one to its twin. They are two rows in the table (BT-252)
// and one card; while the two are the same in everything an edit of one is an edit of both, and any difference ends that by itself. Never `splitFrom`: they were
// never one bet.

import type { DutchNotes } from './dutchNotes';
import { alike, noteText } from './splitShot';
import type { Bet, BetInput } from './types';

/** The bets of one form (one bet, or a dutch's splits) made twice: the first ones, then the same ones again as a bet or dutch of their own. */
export function pairInputs(inputs: BetInput[]): BetInput[] {
  const again = new Map<string, string>();
  const other = (id: string | null) => {
    if (!id) return null;
    if (!again.has(id)) again.set(id, crypto.randomUUID());
    return again.get(id)!;
  };
  const ties = inputs.map(() => crypto.randomUUID());
  return [
    ...inputs.map((b, i): BetInput => ({ ...b, pair: { id: ties[i]!, n: 1 } })),
    ...inputs.map((b, i): BetInput => ({ ...b, legs: b.legs.map((l) => ({ ...l })), dutchId: other(b.dutchId), rolloverId: other(b.rolloverId), pair: { id: ties[i]!, n: 2 } })),
  ];
}

type Index = Record<'pair' | 'dutch' | 'chain', Map<string, Bet[]>>;
const kept = new WeakMap<Bet[], Index>();
function indexOf(all: Bet[]): Index {
  const had = kept.get(all);
  if (had) return had;
  const by = (key: (b: Bet) => string | null | undefined) => {
    const out = new Map<string, Bet[]>();
    for (const b of all) {
      const k = key(b);
      if (!k) continue;
      const list = out.get(k);
      if (list) list.push(b);
      else out.set(k, [b]);
    }
    return out;
  };
  const made: Index = { pair: by((b) => b.pair?.id), dutch: by((b) => b.dutchId), chain: by((b) => b.rolloverId) };
  kept.set(all, made);
  return made;
}

/** The bet with everything it is tied to: its dutch, its shots and ladders, and theirs. */
function wholeOf(b: Bet, ix: Index): Bet[] {
  const seen = new Set<Bet>([b]);
  for (const x of seen) {
    if (x.dutchId) for (const y of ix.dutch.get(x.dutchId) ?? []) seen.add(y);
    if (x.rolloverId) for (const y of ix.chain.get(x.rolloverId) ?? []) seen.add(y);
  }
  return [...seen];
}

/** What must be equal: all of the bet but whose it is and when it was saved. What a ladder took from or added to it counts too. */
const saysOf = (b: Bet) =>
  alike({ ...b, ladder: b.ladder && { ...b.ladder, from: undefined } }, '') +
  JSON.stringify([!!b.hypoBonus, b.stake, b.cashout ?? null, !!b.bankOnWin, b.source?.kind ?? null, b.angle ?? null, b.toLadder?.amount ?? null, b.fromWin ?? null, b.waits ?? null, b.cancelled?.length ?? 0]);
const hasPictures = (bets: Bet[]) => bets.some((b) => b.pictures && Object.values(b.pictures).some((n) => n > 0));

/** Bets side by side: each group id of one stands for one of the other's, and their labels and notes are the same. */
function groupsMatch(sides: [Bet, Bet][], notes: DutchNotes): boolean {
  const to = new Map<string, string>();
  const from = new Map<string, string>();
  for (const [a, z] of sides)
    for (const k of ['dutchId', 'rolloverId'] as const) {
      const [x, y] = [a[k], z[k]];
      if (!x && !y) continue;
      if (!x || !y || (to.get(x) ?? y) !== y || (from.get(y) ?? x) !== x) return false;
      to.set(x, y);
      from.set(y, x);
    }
  return [...to].every(([x, y]) => x !== y && noteText(notes[x]) === noteText(notes[y]));
}

/**
 * The twin of this bet and of every bet tied to it (its dutch, its shot), by id, while the two are the same in
 * everything; null once anything differs, or for a bet by itself.
 */
export function twinsOf(b: Bet | undefined, all: Bet[], notes: DutchNotes = {}): Map<string, Bet> | null {
  if (!b?.pair) return null;
  const ix = indexOf(all);
  const twin = (x: Bet) => {
    const two = x.pair ? (ix.pair.get(x.pair.id) ?? []) : [];
    return two.length === 2 && two[0]!.pair!.n !== two[1]!.pair!.n ? two.find((y) => y.id !== x.id) : undefined;
  };
  const other = twin(b);
  if (!other) return null;
  // `b` may be a copy (a page's own scale): the index has the bet itself
  const self = ix.pair.get(b.pair.id)!.find((x) => x.id === b.id);
  if (!self) return null;
  const [mine, theirs] = [wholeOf(self, ix), wholeOf(other, ix)];
  if (mine.length !== theirs.length || mine.includes(other)) return null;
  const sides: [Bet, Bet][] = [];
  for (const m of mine) {
    const t = twin(m);
    if (!t || !theirs.includes(t) || m.splitFrom || t.splitFrom || saysOf(m) !== saysOf(t)) return null;
    sides.push([m, t]);
  }
  if (!groupsMatch(sides, notes)) return null;
  return new Map(sides.map(([m, t]) => [m.id, t]));
}

/** Of a row and its twin's, the one that stands for both: always one of the two, whichever row its later bets were added from. */
export const isFirst = (bets: Bet[]): boolean => {
  const tied = bets.filter((b) => b.pair);
  return tied.length > 0 && tied.reduce((a, b) => (b.pair!.id < a.pair!.id ? b : a)).pair!.n === 1;
};

/** The twins of these bets, in their order; null unless every one has one. */
export function twinRow(bets: Bet[], all: Bet[], notes: DutchNotes = {}): Bet[] | null {
  const map = twinsOf(bets[0], all, notes);
  const out = map ? bets.map((b) => map.get(b.id)) : [];
  return out.length && out.every((b) => b) ? (out as Bet[]) : null;
}

/** The twin's dutch or rollover id, for a label or note written on this one. */
export function twinGroup(id: string, all: Bet[], notes: DutchNotes = {}): string | null {
  const ix = indexOf(all);
  const k = ix.dutch.has(id) ? 'dutchId' : 'rolloverId';
  const one = (ix.dutch.get(id) ?? ix.chain.get(id))?.[0];
  return (one && twinsOf(one, all, notes)?.get(one.id)?.[k]) ?? null;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * An edit of a bet, as its twin gets it: what says whose the bet is stays the twin's own. Null when the edit moves this
 * one alone (into or out of a dutch, a shot or a ladder, or away from its twin): what does that asks "Both or one?" first.
 */
export function mirrorPatch(before: Bet, twin: Bet, patch: Partial<BetInput>): Partial<BetInput> | null {
  const { dutchId, rolloverId, pair, cover, ...rest } = patch;
  // BT-344: a banked win covers one cash-out, never its twin too
  if (cover !== undefined && !same(cover, before.cover)) return null;
  if ((dutchId !== undefined && !same(dutchId, before.dutchId)) || (rolloverId !== undefined && !same(rolloverId, before.rolloverId)) || (pair !== undefined && !same(pair, before.pair))) return null;
  if (same(rest.source, before.source)) delete rest.source;
  if (rest.ladder) {
    const { from: _f, ...ladder } = rest.ladder;
    void _f;
    rest.ladder = { ...ladder, ...(twin.ladder?.from ? { from: twin.ladder.from } : {}) };
  }
  return rest;
}

/**
 * "Tie to its twin (×2)": another no brainer the same in everything (two typed by hand). What ties them, bet by bet;
 * null when there is none, or when either is one of two already.
 */
export function findTwin(b: Bet, all: Bet[], notes: DutchNotes = {}): { id: string; pair: NonNullable<Bet['pair']> }[] | null {
  if (!b.noBrainer || twinsOf(b, all, notes)) return null;
  const ix = indexOf(all);
  const mine = wholeOf(b, ix);
  const by = (bets: Bet[]) => bets.map((x) => [saysOf(x), x] as const).sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0));
  const own = by(mine);
  const says = saysOf(b);
  for (const c of all) {
    if (c.id === b.id || c.gameDate !== b.gameDate || !c.noBrainer || mine.some((m) => m.id === c.id) || saysOf(c) !== says) continue;
    const theirs = wholeOf(c, ix);
    if (theirs.length !== mine.length || [...mine, ...theirs].some((x) => x.splitFrom) || theirs.some((x) => twinsOf(x, all, notes)) || (hasPictures(mine) && hasPictures(theirs))) continue;
    const other = by(theirs);
    if (own.some(([k], i) => other[i]![0] !== k)) continue;
    const sides = own.map(([, m], i): [Bet, Bet] => [m, other[i]![1]]);
    if (!groupsMatch(sides, notes)) continue;
    // the one with pictures is the one drawn, else the one logged first
    const first = hasPictures(mine) || (!hasPictures(theirs) && b.createdAt <= c.createdAt);
    return sides.flatMap(([m, t]) => {
      const id = crypto.randomUUID();
      return [
        { id: m.id, pair: { id, n: first ? 1 : 2 } as const },
        { id: t.id, pair: { id, n: first ? 2 : 1 } as const },
      ];
    });
  }
  return null;
}

/** "2 bets of 1u = 2u", under the stake box. */
export const twiceText = (stake: number, fmt: (n: number) => string, what: 'bets' | 'dutches' = 'bets') => `2 ${what} of ${fmt(stake)} = ${fmt(Math.round(stake * 200) / 100)}`;

/** Two new bets that are the same, tied (the next bet of a shot and of its twin). */
export function tied(one: BetInput, other: BetInput): [BetInput, BetInput] {
  const id = crypto.randomUUID();
  return [
    { ...one, pair: { id, n: 1 } },
    { ...other, pair: { id, n: 2 } },
  ];
}
