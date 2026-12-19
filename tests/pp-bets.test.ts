// BT-136: the bet form filled from a PP batch's legs, the link the bet keeps, and what each side offers the other.
import { describe, expect, it } from 'vitest';
import { readSource } from '@/lib/betSource';
import { duplicateForm, formToBet, newForm, overridesLegs, type BetForm } from '@/lib/form';
import { ticketLegs, validateBatch, type PPBatch, type PPLeg } from '@/lib/pp';
import { betChanges, betFromLegs, betsOnLeg, legFromBet, legPicks, legsTouched, openBetsFrom, ppLegsOf, settleSource, sharesGame, type Pick1 } from '@/lib/ppBets';
import { resetLegs } from '@/lib/ppReset';
import type { Bet } from '@/lib/types';

const part = (selection: string, odds: number, over: object = {}) => ({ sport: 'Football', date: '', game: `${selection} game`, market: 'Goals', selection, odds, ...over });
function batchOf(over: Record<string, unknown> = {}): PPBatch {
  const v = validateBatch({
    name: 'Batch 19/12', placedDate: '2026-12-19', book: 'Bet365', stake: 0.5, money: 'hypothetical',
    legs: [
      { id: 'kane', sport: 'Football', game: 'Bayern x Koln', market: 'Shots', selection: 'Kane 2+', odds: 1.9, tier: 'mm', note: 'he shoots a lot' },
      { id: 'shot', sport: 'NBA', game: 'Lakers @ Celtics', market: 'Points', selection: 'LeBron 30+', odds: 3.5, tier: 'shot', note: 'at home' },
      { id: 'c1', selection: 'Barcelona 3G + Real 2G', odds: 3.1, tier: 'major', parts: [part('Barcelona 3G', 1.6, { date: '2026-12-21' }), part('Real 2G', 2.2, { date: '2026-12-20' })] },
      { id: 'c2', selection: 'Barcelona 3G + Milan', odds: 4, tier: 'major', parts: [part('Barcelona 3G', 1.65), part('Milan', 2.5)] },
      { id: 'same', sport: 'Football', game: 'bayern x koln', market: 'Result', selection: 'Bayern', odds: 1.5, tier: 'major' },
      { id: 'done', selection: 'Done', odds: 2, tier: 'major', result: 'won' },
    ],
    tickets: [{ id: 't1', number: 1, legIds: ['kane', 'shot', 'c1', 'done'], legOdds: { kane: 1.8 }, out: ['shot'], stake: 0.5 }],
    ...over,
  });
  if (!v.ok) throw new Error(v.error);
  return { ...v.value, id: 'b1', createdAt: 'x', updatedAt: 'x' };
}
const batch = batchOf();
const legOf = (id: string, b = batch) => b.legs.find((l) => l.id === id)!;
const whole = (id: string) => legPicks(legOf(id));
const fill = (...p: Pick1[]) => betFromLegs(batch, batch.legs, p)!;
const formOf = (p: Partial<BetForm>): BetForm => ({ ...newForm({ book: 'Other', sport: 'Tennis', situation: 'pregame', type: 'solo', money: 'real' }, '2026-12-19'), stake: '50', ...p });

let n = 0;
/** The bet the form saves, linked as the form links it. */
function betOf(picks: Pick1[], over: Partial<Bet> = {}): Bet {
  const f = fill(...picks);
  const v = formToBet(formOf(f.prefill), '2026-12-19');
  if (!v.ok) throw new Error(v.error);
  const id = `bet${++n}`;
  return { ...v.value, id, createdAt: id, updatedAt: id, legs: v.value.legs.map((l, i) => ({ ...l, id: `${id}-${i}` })), source: settleSource(f.source, v.value.legs), ...over };
}
const withLeg = (b: Bet, i: number, result: 'won' | 'lost' | 'void'): Bet => ({ ...b, legs: b.legs.map((l, j) => (j === i ? { ...l, result } : l)) });
const set = (id: string, over: Partial<PPLeg>): PPLeg => ({ ...legOf(id), ...over });

describe('the filled form', () => {
  it('a single leg: a solo bet at its price, the batch’s book, its note, and never the batch’s stake or money', () => {
    const f = fill({ leg: 'kane' });
    expect(f).toMatchObject({ legs: 1, odds: 1.9, estimated: false });
    expect(f.prefill).toEqual({ type: 'solo', sport: 'Football', game: 'Bayern x Koln', market: 'Shots', selection: 'Kane 2+', legs: [], odds: '1.90', betText: 'Kane 2+', book: 'Bet365', preAnalysis: 'he shoots a lot' });
    expect('money' in f.prefill || 'stake' in f.prefill).toBe(false);
    expect(formOf(f.prefill)).toMatchObject({ money: 'real', placedDate: '19/12/2026', gameDate: '19/12/2026', stake: '50' });
  });

  it('a whole combo: its parts as legs, at the book’s combo price, on the first day one is played', () => {
    const f = fill(...whole('c1'));
    expect(f).toMatchObject({ legs: 2, odds: 3.1, estimated: false });
    expect(f.prefill).toMatchObject({ type: 'combination', odds: '3.10', gameDate: '20/12/2026' });
    expect(f.prefill.legs!.map((l) => [l.selection, l.odds, l.market])).toEqual([['Barcelona 3G', '1.60', 'Goals'], ['Real 2G', '2.20', 'Goals']]);
    // the form takes it as the book's price, not as its legs multiplied
    expect(overridesLegs(f.prefill.odds!, f.prefill.legs!)).toBe(true);
  });

  it('one part of a combo: a solo bet at that part’s odds', () => {
    const f = fill({ leg: 'c1', part: 0 });
    expect(f).toMatchObject({ legs: 1, odds: 1.6, estimated: false });
    expect(f.prefill).toMatchObject({ type: 'solo', selection: 'Barcelona 3G', odds: '1.60', gameDate: '21/12/2026' });
  });

  it('a mix: the odds multiplied, as the form estimates them, and every note with its leg', () => {
    const f = fill({ leg: 'shot' }, { leg: 'kane' }, { leg: 'c1', part: 1 });
    expect(f).toMatchObject({ legs: 3, odds: 14.63, estimated: true });
    expect(f.prefill.legs!.map((l) => l.selection)).toEqual(['Kane 2+', 'LeBron 30+', 'Real 2G']);
    expect(overridesLegs(f.prefill.odds!, f.prefill.legs!)).toBe(false);
    expect(f.prefill.betText).toBe('Kane 2+ + LeBron 30+ + Real 2G');
    expect(f.prefill.preAnalysis).toBe('Kane 2+: he shoots a lot\nLeBron 30+: at home');
    // a whole combo with another leg has no price of the book's either
    expect(fill({ leg: 'kane' }, ...whole('c1'))).toMatchObject({ legs: 3, odds: 6.69, estimated: true });
  });

  it('the same selection twice goes in once, linked to both legs', () => {
    const f = fill(...whole('c1'), ...whole('c2'));
    expect(f.prefill.legs!.map((l) => l.selection)).toEqual(['Barcelona 3G', 'Real 2G', 'Milan']);
    expect(f.source.refs.map((r) => [r.leg, r.part, r.at])).toEqual([['c1', 0, 0], ['c2', 0, 0], ['c1', 1, 1], ['c2', 1, 2]]);
    expect(fill({ leg: 'c1', part: 0 }, { leg: 'c2', part: 0 })).toMatchObject({ legs: 1, odds: 1.6 });
    // the same words on another game are another bet
    const two = batchOf({ legs: [{ id: 'a', game: 'A x B', selection: 'Over 2.5', odds: 2, tier: 'mm' }, { id: 'b', game: 'C x D', selection: 'Over 2.5', odds: 2, tier: 'mm' }], tickets: [] });
    expect(betFromLegs(two, two.legs, [{ leg: 'a' }, { leg: 'b' }])!.legs).toBe(2);
  });

  it('legs from the same game may be bet together, and are told apart from different games', () => {
    const f = fill({ leg: 'kane' }, { leg: 'same' });
    expect(f).toMatchObject({ legs: 2, odds: 2.85, estimated: true });
    expect(sharesGame(f.prefill.legs!.map((l) => l.game))).toBe(true);
    expect(sharesGame(['A x B', 'C x D', '', ''])).toBe(false);
  });

  it('only what is pending: settled legs and void parts are never picked', () => {
    expect(legPicks(legOf('done'))).toEqual([]);
    expect(betFromLegs(batch, batch.legs, [{ leg: 'done' }])).toBeNull();
    const half = set('c1', { odds: 2.15, fullOdds: 3.1, parts: legOf('c1').parts.map((x, i) => (i ? x : { ...x, void: true })) });
    expect(legPicks(half)).toEqual([{ leg: 'c1', part: 1 }]);
    // what is left of a combo is at the price it has now
    expect(betFromLegs(batch, [half], legPicks(half))).toMatchObject({ legs: 1, odds: 2.15, estimated: false });
  });

  it('a PP: its pending legs at its own prices, without the one left out of it', () => {
    const legs = ticketLegs(batch.tickets[0]!, batch.legs);
    const f = betFromLegs(batch, legs, legs.flatMap(legPicks))!;
    expect(f.prefill.legs!.map((l) => [l.selection, l.odds])).toEqual([['Kane 2+', '1.80'], ['Barcelona 3G', '1.60'], ['Real 2G', '2.20']]);
    expect(f.estimated).toBe(true);
  });
});

describe('the link', () => {
  it('follows the legs through the form and later edits, and is dropped with a leg taken off', () => {
    const f = fill({ leg: 'kane' }, { leg: 'shot' }, { leg: 'c1', part: 0 });
    const [kane, shot, barca] = f.prefill.legs!;
    // removed in the form, and one at another line
    const s = settleSource(f.source, [shot!, barca!])!;
    expect(s.refs.map((r) => [r.leg, r.at, r.text])).toEqual([['shot', 0, 'LeBron 30+'], ['c1', 1, 'Barcelona 3G']]);
    expect(settleSource(f.source, [{ selection: 'Kane 3+' }, shot!, barca!])!.refs[0]).toMatchObject({ leg: 'kane', at: 0, text: 'Kane 3+' });
    expect(settleSource(f.source, [{ selection: 'Else' }])).toBeNull();
    expect(kane!.selection).toBe('Kane 2+');

    const bet = betOf([{ leg: 'kane' }, { leg: 'shot' }]);
    expect(ppLegsOf(bet, batch).map((l) => l.id)).toEqual(['kane', 'shot']);
    const cut = { ...bet, legs: [bet.legs[1]!] };
    expect(ppLegsOf(cut, batch).map((l) => l.id)).toEqual(['shot']);
  });

  it('marks the leg with its bets; none for another batch, a removed leg or a removed part', () => {
    const a = betOf([{ leg: 'kane' }]);
    const b = betOf([{ leg: 'kane' }, { leg: 'c1', part: 0 }]);
    const c = betOf(whole('c1'));
    const bets = [c, b, a];
    expect(betsOnLeg(bets, 'b1', legOf('kane')).map((x) => x.bet.id)).toEqual([a.id, b.id]);
    expect(betsOnLeg(bets, 'b1', legOf('c1')).map((x) => [x.bet.id, x.parts])).toEqual([[b.id, ['Barcelona 3G']], [c.id, []]]);
    expect(betsOnLeg(bets, 'other', legOf('kane'))).toEqual([]);
    expect(ppLegsOf(a, { ...batch, legs: batch.legs.filter((l) => l.id !== 'kane') })).toEqual([]);
    // the combo's parts moved up: the link stays with its selection, never with the place
    const moved = set('c1', { parts: [part('New', 2), legOf('c1').parts[1]!] });
    expect(betsOnLeg([b], 'b1', moved)).toEqual([]);
    expect(betsOnLeg([c], 'b1', moved)[0]!.parts).toEqual(['Real 2G']);
  });

  it('warns of open bets on the same legs, or the same selection from another combo', () => {
    const open = betOf([{ leg: 'c1', part: 0 }]);
    const settled = betOf([{ leg: 'kane' }], { result: 'won' });
    const ask = (...p: Pick1[]) => {
      const f = fill(...p);
      return openBetsFrom([open, settled], f.source, f.prefill.legs!.length ? f.prefill.legs! : [{ game: f.prefill.game!, selection: f.prefill.selection! }]).map((b) => b.id);
    };
    expect(ask({ leg: 'c1', part: 0 })).toEqual([open.id]);
    expect(ask({ leg: 'c2', part: 0 }, { leg: 'shot' })).toEqual([open.id]);
    expect(ask({ leg: 'kane' })).toEqual([]);
    expect(ask({ leg: 'c1', part: 1 })).toEqual([]);
  });

  it('reads only a whole link, and a duplicate of the bet starts with none', () => {
    const s = fill({ leg: 'kane' }).source;
    expect(readSource(JSON.stringify(s))).toEqual(s);
    for (const bad of [null, '', '{', 'x', {}, { ...s, kind: 'other' }, { ...s, batch: 'a b' }, { ...s, refs: [] }, { ...s, refs: [{ leg: 1, at: 0 }] }]) expect(readSource(bad)).toBeNull();
    expect('source' in duplicateForm(betOf([{ leg: 'kane' }]))).toBe(false);
  });
});

describe('a leg marked in the batch is offered to its bets', () => {
  const results = (bets: Bet[], leg: PPLeg) => betChanges(bets, 'b1', leg).changes.map((c) => [c.id, c.result, c.legs?.map((l) => l.result)]);

  it('a solo bet takes the result; a combination only that leg, and follows it', () => {
    const solo = betOf([{ leg: 'kane' }]);
    const combo = betOf([{ leg: 'kane' }, { leg: 'shot' }]);
    expect(results([solo, combo], set('kane', { result: 'won' }))).toEqual([[solo.id, 'won', undefined], [combo.id, 'pending', ['won', 'pending']]]);
    expect(results([solo, combo], set('kane', { result: 'lost' }))).toEqual([[solo.id, 'lost', undefined], [combo.id, 'lost', ['lost', 'pending']]]);
    expect(results([solo], set('kane', { result: 'void' }))).toEqual([[solo.id, 'void', undefined]]);
  });

  it('nothing for a pending or reset leg, a cashed out or half settled bet, or one that agrees already', () => {
    const solo = betOf([{ leg: 'kane' }]);
    expect(results([solo], legOf('kane'))).toEqual([]);
    expect(results([solo], resetLegs([set('kane', { result: 'won' })])[0]!)).toEqual([]);
    expect(results([{ ...solo, result: 'cash-out', cashout: 5 }, { ...solo, id: 'h', result: 'half-won' }, { ...solo, id: 'w', result: 'won' }], set('kane', { result: 'won' }))).toEqual([]);
  });

  it('a combo: won marks its parts; lost only a bet holding all of it, since it does not say which part', () => {
    const one = betOf([{ leg: 'c1', part: 0 }]);
    const all = betOf(whole('c1'));
    expect(results([one, all], set('c1', { result: 'won' }))).toEqual([[one.id, 'won', undefined], [all.id, 'won', ['won', 'won']]]);
    expect(results([one, all], set('c1', { result: 'lost' })).map((x) => x.slice(0, 2))).toEqual([[all.id, 'lost']]);
    expect(results([one, all], set('c1', { result: 'void' })).map((x) => x.slice(0, 2))).toEqual([[one.id, 'void'], [all.id, 'void']]);
    // one part void: only the bets on that part
    const half = set('c1', { parts: legOf('c1').parts.map((x, i) => (i ? x : { ...x, void: true })) });
    expect(results([one, all, betOf([{ leg: 'c1', part: 1 }])], half)).toEqual([[one.id, 'void', undefined], [all.id, 'pending', ['void', 'pending']]]);
  });
});

describe('a bet marked is offered to its legs', () => {
  it('a solo bet, and one leg of a combination', () => {
    const solo = betOf([{ leg: 'kane' }]);
    expect(legFromBet({ ...solo, result: 'won' }, 'b1', legOf('kane'))).toMatchObject({ id: 'kane', result: 'won' });
    expect(legFromBet({ ...solo, result: 'won' }, 'b1', set('kane', { result: 'won' }))).toBeNull();
    for (const r of ['pending', 'cash-out', 'half-lost'] as const) expect(legFromBet({ ...solo, result: r }, 'b1', legOf('kane'))).toBeNull();
    const combo = withLeg(betOf([{ leg: 'kane' }, { leg: 'shot' }]), 1, 'lost');
    expect(legFromBet({ ...combo, result: 'lost' }, 'b1', legOf('kane'))).toBeNull();
    expect(legFromBet({ ...combo, result: 'lost' }, 'b1', legOf('shot'))!.result).toBe('lost');
  });

  it('a combo: lost with any part, won only with all of them, a void part at the rest’s price', () => {
    const one = betOf([{ leg: 'c1', part: 0 }]);
    const all = betOf(whole('c1'));
    expect(legFromBet({ ...one, result: 'lost' }, 'b1', legOf('c1'))!.result).toBe('lost');
    expect(legFromBet({ ...one, result: 'won' }, 'b1', legOf('c1'))).toBeNull();
    expect(legFromBet(withLeg(withLeg(all, 0, 'won'), 1, 'won'), 'b1', legOf('c1'))!.result).toBe('won');
    expect(legFromBet({ ...all, result: 'lost' }, 'b1', legOf('c1'))!.result).toBe('lost');
    expect(legFromBet({ ...one, result: 'void' }, 'b1', legOf('c1'))).toMatchObject({ result: 'pending', odds: 2.2, fullOdds: 3.1 });
    expect(legFromBet(withLeg(withLeg(all, 0, 'void'), 1, 'won'), 'b1', legOf('c1'))!.result).toBe('won');
  });

  it('only the legs a change settles', () => {
    const b = betOf([{ leg: 'kane' }, { leg: 'shot' }]);
    expect(legsTouched(b, { legs: withLeg(b, 1, 'won').legs, result: 'pending' })).toEqual(['shot']);
    expect(legsTouched(b, { result: 'won' })).toEqual(['kane', 'shot']);
    expect(legsTouched(b, { legs: b.legs })).toEqual([]);
    expect(legsTouched({ ...b, source: null }, { result: 'won' })).toEqual([]);
  });
});
