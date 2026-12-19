// BT-135: what a reset clears, what it leaves, and that its undo gives back exactly the same legs.
import { describe, expect, it } from 'vitest';
import { batchSummary, ticketMoney, validateBatch, withVoidParts, type PPBatch, type PPLeg } from '@/lib/pp';
import { resetCounts, resetLegs, resetQuestion, undoReset } from '@/lib/ppReset';

const leg = (id: string, over: Partial<PPLeg> = {}): PPLeg => ({ id, sport: '', game: `${id} game`, market: '', selection: id, odds: 2, tier: 'mm', result: 'pending', actual: '', note: '', parts: [], ...over });
const part = (selection: string, odds: number) => ({ sport: '', date: '', game: selection, market: '', selection, odds });
const combo = leg('K', { odds: 3.5, parts: [part('A', 1.6), part('B', 2.2)] });

describe('resetLegs / undoReset', () => {
  const legs = [
    leg('W', { result: 'won', actual: '11', note: 'sure' }),
    leg('L', { result: 'lost', actual: '3' }),
    leg('V', { result: 'void', note: 'hm' }),
    leg('P', { actual: 'typed early', note: 'n' }),
    withVoidParts(combo, [true, false], 2.1),
    { ...withVoidParts({ ...combo, id: 'K2' }, [false, true], 1.5), result: 'won' as const },
    withVoidParts({ ...combo, id: 'K3' }, [true, true]),
  ];
  it('settled legs go to pending without their actual; notes, odds and pending legs stay; void parts count again', () => {
    expect(resetLegs(legs)).toStrictEqual([
      leg('W', { note: 'sure' }),
      leg('L'),
      leg('V', { note: 'hm' }),
      leg('P', { actual: 'typed early', note: 'n' }),
      combo,
      { ...combo, id: 'K2' },
      { ...combo, id: 'K3' },
    ]);
  });
  it('the undo gives back exactly what was there', () => {
    expect(undoReset(resetLegs(legs), legs)).toStrictEqual(legs);
  });
  it('a leg edited, added or removed since stays so', () => {
    const now = resetLegs(legs).filter((l) => l.id !== 'L').map((l) => (l.id === 'W' ? { ...l, odds: 2.5, note: 'new' } : l.id === 'K' ? { ...l, parts: [part('A', 1.6), part('C', 2)], odds: 3.2 } : l));
    const back = undoReset([...now, leg('New')], legs);
    expect(back.map((l) => l.id)).toEqual(['W', 'V', 'P', 'K', 'K2', 'K3', 'New']);
    expect(back[0]).toMatchObject({ result: 'won', actual: '11', odds: 2.5, note: 'new' });
    expect(back[3]).toStrictEqual(now.find((l) => l.id === 'K'));
  });
  it('asks with the numbers', () => {
    expect(resetCounts(legs)).toEqual({ settled: 5, won: 2, lost: 1, void: 2, parts: 1 });
    expect(resetQuestion(legs)).toBe('Put 5 settled legs back to pending? 2 won, 1 lost, 2 void. The void parts of 1 pending combo count again too.');
    expect(resetQuestion(legs.slice(0, 1))).toBe('Put 1 settled leg back to pending? 1 won.');
    expect(resetCounts([leg('P'), withVoidParts(combo, [true, false])]).settled).toBe(0);
  });
});

it('a batch paid with a bonus and his own money: both are as if nothing had settled', () => {
  const v = validateBatch({
    name: 'Mix', placedDate: '2026-12-19', book: 'X', stake: 1, money: 'real', bonus: 10, legs: [leg('W'), leg('L'), leg('V')],
    tickets: [{ id: '1', number: 1, legIds: ['W', 'V'], stake: 2, bonus: true }, { id: '2', number: 2, legIds: ['W'], stake: 3 }, { id: '3', number: 3, legIds: ['L'], stake: 1 }],
  });
  if (!v.ok) throw new Error(v.error);
  const fresh: PPBatch = { ...v.value, id: 'b', createdAt: '', updatedAt: '' };
  const results: Record<string, PPLeg['result']> = { W: 'won', L: 'lost', V: 'void' };
  const settled = { ...fresh, legs: fresh.legs.map((l) => ({ ...l, result: results[l.id]! })) };
  expect(ticketMoney([settled])).not.toEqual(ticketMoney([fresh]));
  const reset = { ...settled, legs: resetLegs(settled.legs) };
  expect(ticketMoney([reset])).toEqual(ticketMoney([fresh]));
  expect(batchSummary(reset)).toEqual(batchSummary(fresh));
});
