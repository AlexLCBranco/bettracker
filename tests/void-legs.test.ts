// A void leg leaves a combination (a ladder rung too): its price comes off the total, and the bet is won once the rest won.
import { describe, expect, it } from 'vitest';
import { duplicateForm, editPatch, formFromBet, formToBet, legsOdds } from '@/lib/form';
import { withLeg } from '@/lib/ladderLegs';
import { profitOf } from '@/lib/money';
import { chainSummary } from '@/lib/rollover';
import { applyChange, beforeOf, betResultChanges, legResultChanges, settleDutchRow } from '@/lib/settle';
import { validateBet } from '@/lib/validate';
import { isEstimated } from '@/lib/voidLegs';
import type { Bet, Result } from '@/lib/types';
import { bet, leg } from './helpers';

const PRICES = [1.5, 1.6, 1.4];
const combo = (results: Result[], over: Partial<Bet> = {}, prices: (number | null)[] = PRICES) =>
  bet({ type: 'combination', betText: 'combo', odds: 3.36, legs: results.map((r, i) => leg({ selection: `Pick ${i + 1}`, game: `G${i + 1}`, odds: prices[i]!, result: r })), ...over });
const mark = (b: Bet, i: number, r: Result): Bet => legResultChanges([b], b.id, i, r).reduce(applyChange, b);
const set = (b: Bet, r: Result): Bet => betResultChanges([b], b, r).reduce(applyChange, b);
const open = () => combo(['pending', 'pending', 'pending']);

describe('a void leg', () => {
  it('two won and one void: won by itself at the other two’s odds, in any order', () => {
    for (const order of [[0, 1, 2], [2, 0, 1], [0, 2, 1]]) {
      const b = order.reduce((x, i) => mark(x, i, i === 2 ? 'void' : 'won'), open());
      expect([b.result, b.odds, b.fullOdds, isEstimated(b)]).toEqual(['won', 2.4, 3.36, true]);
      expect(profitOf(b.stake, b.odds, b.result, null)).toBe(140);
    }
  });

  it('still pending while another leg is; lost when one loses', () => {
    const b = mark(open(), 2, 'void');
    expect([b.result, b.odds]).toEqual(['pending', 2.4]);
    expect(mark(b, 0, 'lost').result).toBe('lost');
  });

  it('every leg void: the bet is void, at its full odds; a leg taken back makes it pending again', () => {
    let b = open();
    for (const i of [0, 1, 2]) b = mark(b, i, 'void');
    expect([b.result, b.odds, isEstimated(b)]).toEqual(['void', 3.36, false]);
    b = mark(b, 0, 'pending');
    expect([b.result, b.odds]).toEqual(['pending', 1.5]);
  });

  it('taken back: the full odds return exactly; so does undo, the book’s typed price too', () => {
    const b = mark(open(), 2, 'void');
    const back = mark(b, 2, 'pending');
    expect([back.odds, back.fullOdds]).toEqual([3.36, null]);
    expect(set(b, 'pending').odds).toBe(3.36);
    const typed = { ...b, odds: 2.5 };
    expect(isEstimated(typed)).toBe(false);
    const cs = legResultChanges([typed], typed.id, 1, 'void');
    const after = cs.reduce(applyChange, typed);
    expect(after.odds).toBe(1.56);
    expect(beforeOf([typed], cs).reduce(applyChange, after)).toMatchObject({ odds: 2.5, fullOdds: 3.36, result: 'pending' });
  });

  it('a price typed over the estimate is kept when the rest settles', () => {
    const typed = { ...mark(open(), 2, 'void'), odds: 2.5 };
    const b = mark(mark(typed, 0, 'won'), 1, 'won');
    expect([b.result, b.odds]).toEqual(['won', 2.5]);
  });

  it('a boosted total keeps its boost: the void price is divided out', () => {
    expect(mark({ ...open(), odds: 4.2 }, 2, 'void').odds).toBe(3);
  });

  it('W on the bet with a void leg marked pays the reduced odds', () => {
    const b = set(mark(open(), 2, 'void'), 'won');
    expect([b.result, b.odds, b.legs.map((l) => l.result)]).toEqual(['won', 2.4, ['won', 'won', 'void']]);
  });

  it('marked void before this version: reduced when it settles, unless its odds were already changed', () => {
    const old = combo(['won', 'pending', 'void']);
    expect(mark(old, 1, 'won')).toMatchObject({ result: 'won', odds: 2.4 });
    expect(set(old, 'won')).toMatchObject({ result: 'won', odds: 2.4 });
    expect(mark({ ...old, odds: 2.45 }, 1, 'won')).toMatchObject({ result: 'won', odds: 2.45 });
    // a bet settled back then is not repriced
    expect(mark(combo(['won', 'won', 'void'], { result: 'won' }), 1, 'lost').odds).toBe(3.36);
  });

  it('no price to take off: the bet waits for the owner, its odds as they were', () => {
    const b = mark(combo(['won', 'won', 'pending'], {}, [null, 1.6, null]), 2, 'void');
    expect([b.result, b.odds]).toEqual(['pending', 3.36]);
    expect(set({ ...b, odds: 2.4 }, 'won')).toMatchObject({ result: 'won', odds: 2.4 });
  });

  it('a dutch: the shared leg void reprices every split, and a split marked won keeps it void', () => {
    const split = (own: string) => bet({ type: 'combination', dutchId: 'd', odds: 4, legs: [leg({ selection: 'Shared', game: 'Big' }), leg({ selection: own, game: own })] });
    let d = [split('A'), split('B')];
    const put = (cs: ReturnType<typeof legResultChanges>) => (d = d.map((b) => cs.filter((c) => c.id === b.id).reduce(applyChange, b)));
    put(legResultChanges(d, d[0]!.id, 0, 'void'));
    expect(d.map((b) => b.odds)).toEqual([2, 2]);
    put(settleDutchRow('d', d, [0])!.changes);
    expect(d.map((b) => [b.result, b.odds, b.legs[0]!.result])).toEqual([['won', 2, 'void'], ['lost', 2, 'void']]);
  });

  it('a ladder rung: the next rung gets what it really paid', () => {
    const ladder = { goalRungs: null, goalAmount: null, taken: false };
    const b = [0, 1].reduce((x, i) => mark(x, i, 'won'), mark({ ...open(), rolloverId: 'l', ladder }, 2, 'void'));
    expect(chainSummary([b])).toMatchObject({ outcome: 'open', banked: 240 });
  });

  it('a leg added to a rung with a void one multiplies both totals', () => {
    const p = withLeg(mark(open(), 2, 'void'), { selection: 'New', odds: 2 });
    expect([p.odds, p.fullOdds]).toEqual([4.8, 6.72]);
  });
});

describe('the bet form and what is saved', () => {
  it('the legs’ estimate leaves void legs out; an edit keeps the full odds; a duplicate starts from them', () => {
    const b = mark(open(), 2, 'void');
    expect(legsOdds(formFromBet(b).legs)).toBe(2.4);
    const v = formToBet({ ...formFromBet(b), betText: 'renamed' });
    if (!v.ok) throw new Error(v.error);
    expect(editPatch(b, v.value)).toMatchObject({ odds: 2.4, fullOdds: 3.36 });
    expect(duplicateForm(b).odds).toBe('3.36');
  });

  it('full odds are saved only with a void leg', () => {
    const b = mark(open(), 2, 'void');
    const read = (x: object) => {
      const v = validateBet(x);
      if (!v.ok) throw new Error(v.error);
      return v.value.fullOdds ?? null;
    };
    expect(read(b)).toBe(3.36);
    expect(read({ ...b, legs: open().legs })).toBe(null);
  });
});
