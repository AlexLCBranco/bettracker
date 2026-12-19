// BT-130: replacing a leg PP by PP: the first choice for every state, the rules, odds, stakes, own prices, void combo
// parts, and one undo for all of it.
import { describe, expect, it } from 'vitest';
import { batchTableText } from '@/lib/ppCopy';
import { lostByOne, tierStats } from '@/lib/ppStats';
import { placeLine, sameGame } from '@/lib/ppBuilder';
import { batchSummary, DEFAULT_TIERS, legText, ticketOdds, ticketView, validateBatch, wasText, withVoidParts, type PPBatch, type PPLeg, type PPTicket } from '@/lib/pp';
import { canReplace, firstChoice, poolChoices, replaceLeg, undoOf, undoReplace, weight, type LinePlan, type Plan } from '@/lib/ppReplace';
import { NO_SCHEDULE, teamIndex } from '@/lib/boxScore';

const nba = { schedule: NO_SCHEDULE, teams: teamIndex() };
const leg = (id: string, odds: number, over: Partial<PPLeg> = {}): PPLeg => ({ id, sport: '', game: `${id} game`, market: '', selection: id.toUpperCase(), odds, tier: 'major', result: 'pending', actual: '', note: '', parts: [], ...over });
const pp = (number: number, legIds: string[], over: Partial<PPTicket> = {}): PPTicket => ({ id: `t${number}`, number, legIds, placed: true, oddsOverride: null, stake: 1, ...over });
const batch = (legs: PPLeg[], tickets: PPTicket[], over: Partial<PPBatch> = {}): PPBatch => ({
  id: 'b', name: 'b', placedDate: '2026-12-18', book: '', stake: 0.5, targetOdds: 20, money: 'real', scheme: null, notes: '', tiers: DEFAULT_TIERS, legs, tickets, createdAt: '', updatedAt: '', ...over,
});
const plan = (lines: Record<string, LinePlan>, over: Partial<Plan> = {}): Plan => ({ legId: 'x', main: 'n', typed: [leg('n', 3)], prices: {}, lines, ...over });
const swap: LinePlan = { choice: 'swap' };
const line = (b: PPBatch, p: Plan, n: number) => replaceLeg(b, p).lines.find((l) => l.ticket.number === n)!;
const part = (selection: string, odds: number, game = `${selection} game`) => ({ sport: '', date: '', game, market: '', selection, odds });

describe('what each PP starts with', () => {
  const legs = (x: PPLeg['result'], a: PPLeg['result'] = 'pending') => [leg('x', 2, { result: x }), leg('a', 2, { result: a }), leg('c', 2)];
  const pick = (x: PPLeg['result'], t: Partial<PPTicket>, a: PPLeg['result'] = 'pending', ids = ['x', 'a', 'c']) => {
    const b = batch(legs(x, a), [pp(1, ids, t)]);
    return firstChoice(b.tickets[0]!, b, 'x', nba);
  };
  it('not placed and nothing started: swap, void or not', () => {
    expect(pick('void', { placed: false })).toBe('swap');
    expect(pick('pending', { placed: false })).toBe('swap');
  });
  it('placed: leave out when void, keep when not', () => {
    expect(pick('void', {})).toBe('leave');
    expect(pick('pending', {})).toBe('keep');
  });
  it('a leg of it won: started, so the same as placed', () => {
    expect(pick('void', { placed: false }, 'won')).toBe('leave');
    expect(pick('pending', { placed: false }, 'won')).toBe('keep');
  });
  it('dead: no choice; every other leg settled: no swap', () => {
    expect(pick('void', { placed: false }, 'lost')).toBeNull();
    expect(pick('void', { placed: false }, 'won', ['x', 'a'])).toBe('leave');
    expect(pick('pending', { placed: false }, 'void', ['x', 'a'])).toBe('keep');
  });
  it('a PP with only this leg can still take another', () => expect(pick('void', { placed: false }, 'pending', ['x'])).toBe('swap'));
  it('already left out of a PP: stays so', () => expect(pick('pending', { out: ['x'] })).toBe('leave'));
  it('the notice offers Replace only when a PP could take a new leg', () => {
    expect(canReplace(batch(legs('void'), [pp(1, ['x', 'a'])]), 'x')).toBe(true);
    expect(canReplace(batch(legs('void', 'lost'), [pp(1, ['x', 'a', 'c'])]), 'x')).toBe(false);
    expect(canReplace(batch(legs('void', 'won'), [pp(1, ['x', 'a'])]), 'x')).toBe(false);
    expect(canReplace(batch(legs('void'), [pp(1, ['a', 'c'])]), 'x')).toBe(false);
  });
});

describe('the rules on each line', () => {
  it('two legs from one game, and a leg already on the PP, cannot be swapped in; another leg for that PP can', () => {
    const b = batch([leg('x', 2), leg('a', 2, { game: 'G1' }), leg('p', 4)], [pp(1, ['x', 'a']), pp(2, ['x', 'p'])]);
    const p = plan({ t1: swap, t2: swap }, { typed: [leg('n', 3, { game: 'G1' })] });
    expect(line(b, p, 1)).toMatchObject({ error: 'Same game as A: pick another leg for this PP or leave it out', barred: true });
    expect(line(b, p, 2).error).toBe('');
    expect(line(b, { ...p, main: 'p' }, 2).error).toMatch('P is already on this PP');
    const own = replaceLeg(b, { ...p, lines: { t1: { choice: 'swap', leg: 'p' }, t2: swap } });
    expect(own.lines.map((l) => l.error)).toEqual(['', '']);
    expect(own.tickets.map((t) => t.legIds)).toEqual([['p', 'a'], ['n', 'p']]);
  });
  it('a line with an error leaves its PP as it was', () => {
    const b = batch([leg('x', 2), leg('a', 2)], [pp(1, ['x', 'a'])]);
    const r = replaceLeg(b, plan({ t1: swap }, { main: null }));
    expect(r.lines[0]!.error).toBe('Pick the new leg');
    expect(r.tickets[0]).toBe(b.tickets[0]);
  });
  it('a void part’s game no longer counts for the same-game rule', () => {
    const combo = leg('k', 3, { parts: [part('A', 1.5, 'G1'), part('B', 2, 'G2')] });
    const other = leg('o', 2, { game: 'G1' });
    expect(sameGame(combo, other)).toBe(true);
    expect(sameGame(withVoidParts(combo, [true, false]), other)).toBe(false);
    expect(sameGame(withVoidParts(combo, [false, true]), other)).toBe(true);
  });
  it('warns, without stopping: shots together again, twin PPs, under the minimum odds', () => {
    const shot = { tier: 'shot' };
    const b = batch([leg('x', 2, shot), leg('s', 3, shot), leg('n2', 3, shot), leg('a', 2)], [pp(1, ['x', 's', 'a']), pp(2, ['n2', 's', 'a']), pp(3, ['x', 'a'])], { scheme: { bandMin: 15 } });
    const r = replaceLeg(b, plan({ t1: { choice: 'swap', leg: 'n2' }, t3: { choice: 'swap', leg: 'n2' } }, { typed: [] }));
    expect(r.lines[0]!.error).toBe('');
    expect(r.lines[0]!.warnings).toEqual(['Already with S on PP 2', 'The same legs as PP 2']);
    expect(r.lines[1]!.warnings).toEqual(["Under the batch's minimum odds (15.00)"]);
  });
  it('dead and decided PPs never swap', () => {
    const b = batch([leg('x', 2, { result: 'void' }), leg('a', 2, { result: 'lost' }), leg('w', 2, { result: 'won' })], [pp(1, ['x', 'a']), pp(2, ['x', 'w'])]);
    const r = replaceLeg(b, plan({ t1: swap, t2: swap }));
    expect(r.lines.map((l) => l.lock)).toEqual(['dead', 'decided']);
    expect(r.lines.map((l) => l.error)).toEqual(['', 'Already decided: every other leg is settled']);
    expect(r.tickets).toEqual(b.tickets);
  });
});

describe('odds and stakes', () => {
  const legs = [leg('x', 2, { result: 'void' }), leg('a', 4), leg('c', 5)];
  it('a placed PP keeps its stake, one not placed gets what pays as the others do; both can be typed', () => {
    const b = batch(legs, [pp(1, ['x', 'a'], { stake: 2 }), pp(2, ['x', 'a'], { placed: false }), pp(3, ['a', 'c'], { stake: 3 })]);
    const r = replaceLeg(b, plan({ t1: swap, t2: swap }));
    expect(r.lines.map((l) => [l.before.odds, l.after.odds, l.stake])).toEqual([[4, 12, 2], [4, 12, 5]]); // PP 3 pays 60
    expect(r.lines[0]!.after.potential).toBe(24);
    const typed = replaceLeg(b, plan({ t1: { choice: 'swap', stake: 7 }, t2: { choice: 'swap', stake: 8 } }));
    expect(typed.tickets.map((t) => t.stake)).toEqual([7, 8, 3]);
    expect(line(b, plan({ t1: { choice: 'swap', stake: NaN } }), 1).error).toBe('Stake must be above 0');
  });
  it('never under the minimum stake', () => {
    const b = batch(legs, [pp(1, ['x', 'a'], { placed: false }), pp(2, ['a'], { stake: 0.5 })]);
    expect(replaceLeg(b, plan({ t1: swap })).tickets[0]!.stake).toBe(0.5);
  });
  it('every PP swapped: they pay what they paid with the old leg', () => {
    const b = batch(legs, [pp(1, ['x', 'a'], { placed: false, stake: 3 })]); // 3 × 2 × 4 = 24
    expect(replaceLeg(b, plan({ t1: swap })).tickets[0]!.stake).toBe(2);
  });
  it('the book’s odds typed for the old legs are cleared; new ones can be typed', () => {
    const b = batch([leg('x', 2), leg('a', 4), leg('v', 1.5, { result: 'void' })], [pp(1, ['x', 'a'], { oddsOverride: 9 }), pp(2, ['x', 'a', 'v'], { oddsOverride: 13 })]);
    const r = replaceLeg(b, plan({ t1: swap, t2: { choice: 'swap', bookOdds: 11 } }));
    expect(r.lines[0]).toMatchObject({ cleared: 9, after: { odds: 12, estimated: true } });
    // the price typed is the one shown, the void leg already out of it
    expect(r.lines[1]!.after.odds).toBeCloseTo(11, 9);
    expect(r.lines[1]!.after.estimated).toBe(false);
  });
  it('leave out: shorter odds on that PP only, same stake; also from a typed price', () => {
    const b = batch([leg('x', 2), leg('a', 4), leg('c', 5)], [pp(1, ['x', 'a']), pp(2, ['x', 'c']), pp(3, ['x', 'a', 'c'], { oddsOverride: 50 })]);
    const r = replaceLeg(b, plan({ t1: { choice: 'leave' }, t2: { choice: 'keep' }, t3: { choice: 'leave' } }));
    expect(r.lines.map((l) => [l.after.odds, l.stake])).toEqual([[4, 1], [10, 1], [25, 1]]);
    expect(r.tickets[1]).toBe(b.tickets[1]);
    // the leg then loses: only the PP that kept it is dead
    const after = { ...b, tickets: r.tickets, legs: r.legs.map((l) => ({ ...l, result: l.id === 'x' ? ('lost' as const) : ('won' as const) })) };
    expect(after.tickets.map((t) => ticketView(t, after).result)).toEqual(['won', 'lost', 'won']);
    expect(lostByOne(after).map((x) => [x.leg.id, x.numbers])).toEqual([['x', [2]]]);
    expect(placeLine(r.tickets[0]!, r.legs, 4)).toBe('PP 1 · A · 4.00');
    // and can be kept again
    const back = replaceLeg({ ...b, tickets: r.tickets }, plan({ t1: { choice: 'keep' } }));
    expect(back.tickets[0]).toEqual(b.tickets[0]);
  });
  it('a void leg undone counts again only on the PPs that still have it', () => {
    const b = batch(legs, [pp(1, ['x', 'a']), pp(2, ['x', 'c'])]);
    const r = replaceLeg(b, plan({ t1: swap, t2: { choice: 'leave' } }));
    const undone = r.legs.map((l) => (l.id === 'x' ? { ...l, result: 'pending' as const } : l));
    expect(r.tickets.map((t) => ticketOdds(t, undone).odds)).toEqual([12, 10]);
  });
});

describe('a price held by one PP', () => {
  const b = batch([leg('x', 2), leg('a', 4), leg('p', 3)], [pp(1, ['x', 'a']), pp(2, ['p', 'a'])]);
  const r = replaceLeg(b, plan({ t1: swap }, { main: 'p', typed: [], prices: { p: 2.5 } }));
  it('a pool leg at a new price: the swapped PP only; still one leg, settled once', () => {
    expect(r.legs).toEqual(b.legs);
    expect(r.tickets.map((t) => ticketOdds(t, r.legs).odds)).toEqual([10, 12]);
    expect(r.tickets[0]!.legOdds).toEqual({ p: 2.5 });
    const won = { ...b, tickets: r.tickets, legs: r.legs.map((l) => ({ ...l, result: 'won' as const })) };
    expect(won.tickets.map((t) => ticketView(t, won).profit)).toEqual([9, 11]);
    expect(tierStats([won]).find((x) => x.label === 'Major')!.won).toBe(3);
  });
  it('that leg then void: its own price comes out of a typed book price', () => {
    const t = { ...r.tickets[0]!, oddsOverride: 11 };
    const isVoid = r.legs.map((l) => (l.id === 'p' ? { ...l, result: 'void' as const } : l));
    expect(ticketOdds(t, isVoid).odds).toBeCloseTo(4.4, 9);
    expect(ticketOdds(r.tickets[0]!, isVoid).odds).toBe(4);
  });
  it('the same price as the pool is not an own price; a bad one stops the line', () => {
    expect(replaceLeg(b, plan({ t1: swap }, { main: 'p', typed: [], prices: { p: 3 } })).tickets[0]!.legOdds).toBeUndefined();
    expect(line(b, plan({ t1: swap }, { main: 'p', typed: [], prices: { p: NaN } }), 1).error).toBe('P: odds must be above 1');
  });
  it('the same leg at a new price, on the PPs not placed yet', () => {
    const two = batch([leg('x', 2), leg('a', 4)], [pp(1, ['x', 'a']), pp(2, ['x', 'a'], { placed: false })]);
    const same = replaceLeg(two, plan({ t1: { choice: 'keep' }, t2: swap }, { main: 'x', typed: [], prices: { x: 1.8 } }));
    expect(same.lines.map((l) => l.error)).toEqual(['', '']);
    expect(same.tickets.map((t) => t.legIds)).toEqual([['x', 'a'], ['x', 'a']]);
    expect(same.lines.map((l) => l.after.odds)).toEqual([8, 7.2]);
    expect(wasText(same.tickets[1]!)).toBe('X @ 2.00');
    expect(same.orphan).toBe(false);
    expect(line(two, plan({ t2: swap }, { main: 'x', typed: [] }), 2).error).toMatch('Type the new price');
  });
});

describe('the pool', () => {
  it('offers pending legs only, with how many PPs each is on now and after', () => {
    const b = batch([leg('x', 2), leg('a', 2), leg('w', 2, { result: 'won' }), leg('l', 2, { result: 'lost' }), leg('v', 2, { result: 'void' }), leg('g', 2, { game: 'a game' })], [pp(1, ['x', 'a']), pp(2, ['x', 'g']), pp(3, ['a']), pp(4, ['x'])]);
    expect(poolChoices(b, 'x', nba).map((l) => l.id)).toEqual(['a', 'g']);
    const p = plan({ t1: swap, t2: swap, t4: swap }, { typed: [], main: null });
    expect(weight(b, p, 'a')).toEqual({ now: 2, after: 3 }); // already on PP 1, same game as G on PP 2
    expect(weight(b, p, 'g')).toEqual({ now: 1, after: 2 });
  });
  it('a typed leg is added only when a PP takes it; the old one can go when no PP has it, never a void one', () => {
    const b = batch([leg('x', 2), leg('a', 4)], [pp(1, ['x', 'a'])]);
    expect(replaceLeg(b, plan({ t1: { choice: 'keep' } })).legs).toEqual(b.legs);
    const kept = replaceLeg(b, plan({ t1: swap }));
    expect([kept.orphan, kept.legs.map((l) => l.id)]).toEqual([true, ['x', 'a', 'n']]);
    expect(replaceLeg(b, plan({ t1: swap }, { removeOld: true })).legs.map((l) => l.id)).toEqual(['a', 'n']);
    const v = { ...b, legs: [leg('x', 2, { result: 'void' }), b.legs[1]!] };
    expect(replaceLeg(v, plan({ t1: swap }, { removeOld: true }))).toMatchObject({ orphan: false, legs: [{ id: 'x' }, { id: 'a' }, { id: 'n' }] });
  });
});

describe('memory and undo', () => {
  it('a PP remembers what it had, through a second swap, and in Copy table', () => {
    const b = batch([leg('x', 2), leg('a', 4)], [pp(1, ['x', 'a'])]);
    const one = replaceLeg(b, plan({ t1: swap }));
    expect(wasText(one.tickets[0]!)).toBe('X');
    expect(batchTableText({ ...b, ...one })).toContain('| N, A (was X) |');
    const two = replaceLeg({ ...b, legs: one.legs, tickets: one.tickets }, plan({ t1: { choice: 'swap', leg: 'm' } }, { legId: 'n', typed: [leg('m', 5)] }));
    expect(wasText(two.tickets[0]!)).toBe('X, N');
  });
  it('one undo puts back every PP, price, stake and leg, and nothing else', () => {
    const b = batch([leg('x', 2), leg('a', 4), leg('p', 3)], [pp(1, ['x', 'a'], { oddsOverride: 9 }), pp(2, ['x', 'p'], { placed: false, stake: 4 }), pp(3, ['x']), pp(4, ['a', 'p'])]);
    const r = replaceLeg(b, plan({ t1: { choice: 'swap', leg: 'p' }, t2: swap, t3: swap }, { prices: { p: 2 }, removeOld: true }));
    expect(r.lines.map((l) => l.error)).toEqual(['', '', '']);
    expect(r.legs.map((l) => l.id)).toEqual(['a', 'p', 'n']);
    const u = undoOf(b, r);
    expect(u.tickets.map((t) => t.number)).toEqual([1, 2, 3]);
    expect(undoReplace(r, u)).toEqual({ legs: b.legs, tickets: b.tickets });
    // a PP edited since, not part of the replace, stays as edited
    const later = { ...r, tickets: r.tickets.map((t) => (t.number === 4 ? { ...t, stake: 8 } : t)) };
    expect(undoReplace(later, u).tickets.map((t) => t.stake)).toEqual([1, 4, 1, 8]);
  });
});

describe('a combo with void parts', () => {
  const combo = leg('k', 6, { selection: 'A + B + C', parts: [part('A', 1.5), part('B', 2), part('C', 2.2)] });
  it('one part void: still pending at the rest multiplied, or at the price typed', () => {
    const one = withVoidParts(combo, [false, true, false]);
    expect(one).toMatchObject({ result: 'pending', odds: 3.3, fullOdds: 6 });
    expect(legText(one)).toBe('A + B (void) + C');
    expect(withVoidParts(combo, [false, true, false], 3.1).odds).toBe(3.1);
    expect(withVoidParts(one, [false, false, false])).toEqual(combo);
  });
  it('all parts void: the whole leg is, and comes out at its full price; undone, it is whole again', () => {
    const all = withVoidParts(withVoidParts(combo, [false, true, false]), [true, true, true]);
    expect(all).toMatchObject({ result: 'void', odds: 6 });
    expect(all.fullOdds).toBeUndefined();
    expect(withVoidParts(all, [])).toEqual(combo);
  });
  it('a typed book price falls by what the part took out; void after that, by the whole leg', () => {
    const t = pp(1, ['k', 'a'], { oddsOverride: 22 });
    const one = withVoidParts(combo, [false, true, false], 3);
    expect(ticketOdds(t, [one, leg('a', 4)]).odds).toBeCloseTo(11, 9);
    expect(ticketOdds(t, [{ ...one, result: 'void' }, leg('a', 4)]).odds).toBeCloseTo(22 / 6, 9);
    // a PP's own price for the combo moves the same way
    expect(ticketOdds({ ...t, oddsOverride: null, legOdds: { k: 5 } }, [one, leg('a', 4)]).odds).toBeCloseTo(10, 9);
  });
});

describe('saved and read', () => {
  it('a batch from before reads exactly as today; the new fields are kept, and dropped for legs no longer on the PP', () => {
    const raw = { placedDate: '2026-12-18', stake: 1, legs: [{ id: 'a', odds: 2, tier: 'mm', parts: [{ odds: 1.5 }, { odds: 1.6 }] }, { id: 'c', odds: 2, tier: 'mm' }], tickets: [{ id: 't', number: 1, legIds: ['a', 'c'] }] };
    const old = validateBatch(raw);
    if (!old.ok) throw new Error(old.error);
    expect(Object.keys(old.value.tickets[0]!)).toEqual(['id', 'number', 'legIds', 'placed', 'oddsOverride', 'stake']);
    expect(Object.keys(old.value.legs[0]!)).not.toContain('fullOdds');
    expect(Object.keys(old.value.legs[0]!.parts[0]!)).not.toContain('void');
    const v = validateBatch({ ...raw, tickets: [{ ...raw.tickets[0], legOdds: { a: 1.9, zz: 3 }, out: ['c', 'zz'], was: [{ leg: 'a', text: 'Old' }, { leg: 'zz', text: 'Gone' }] }] });
    expect(v.ok && v.value.tickets[0]).toMatchObject({ legOdds: { a: 1.9 }, out: ['c'], was: [{ leg: 'a', text: 'Old' }] });
    expect(validateBatch({ ...raw, tickets: [{ ...raw.tickets[0], legOdds: { a: 1 } }] })).toEqual({ ok: false, error: "PP 1: a leg's own odds must be above 1" });
  });
  it('left-out legs do not change the batch’s totals anywhere else', () => {
    const b = batch([leg('x', 2, { result: 'lost' }), leg('a', 4, { result: 'won' })], [pp(1, ['x', 'a'], { out: ['x'] }), pp(2, ['x', 'a'])]);
    expect(batchSummary(b)).toMatchObject({ won: 1, dead: 1, profit: 2 });
  });
});
