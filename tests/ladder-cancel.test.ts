// BT-264: "Cancel ladder": who is offered it, what it leaves behind, and that no total moves but by the bets' own results.
import { describe, expect, it } from 'vitest';
import { bankroll } from '@/lib/bankroll';
import { countBets } from '@/lib/dutch';
import { filterBets, NO_FILTERS } from '@/lib/filters';
import { readCancelled } from '@/lib/cancelMark';
import { canCancel, cancelledEnd, cancelledLadders, cancelledStory, cancelPlan, startBet } from '@/lib/ladderCancel';
import { inLadders, ladderItems } from '@/lib/ladderLog';
import { withLadderWins } from '@/lib/ladderMoney';
import { dutchWins, readyWins } from '@/lib/ladderReady';
import { readSeed, startingSeeds, waitingSeeds, type LadderSeed } from '@/lib/ladderSeed';
import { laddersByWin } from '@/lib/ladderStart';
import { summarize } from '@/lib/stats';
import type { Bet, Ladder } from '@/lib/types';
import { validateBet } from '@/lib/validate';
import { bet, dutchBets } from './helpers';

const ON = '2026-12-26';
const L = (over: Partial<Ladder> = {}): Ladder => ({ goalRungs: null, goalAmount: null, taken: false, ...over });
const won = bet({ id: 'won', stake: 1000, odds: 2.02, result: 'won', betText: 'Morant 4 4q pts', createdAt: '2026-12-20T10:00:00Z' });
const other = bet({ id: 'other', stake: 50, odds: 3, result: 'lost', createdAt: '2026-12-19T10:00:00Z' });
const from = L({ from: ['won'] });
const start = { ...won, rolloverId: 'L', ladder: from };
const first = (over: Partial<Bet> = {}) => bet({ id: 'first', stake: 2020, odds: 1.9, betText: 'Duren 10 reb', rolloverId: 'L', ladder: from, createdAt: '2026-12-21T10:00:00Z', ...over });
const cashed = (cashout: number, over: Partial<Bet> = {}) => first({ result: 'cash-out', cashout, ...over });
const seed = (over: Partial<LadderSeed> = {}): LadderSeed => ({ id: 'S', amount: 300, money: 'real', book: '', source: null, goalRungs: null, goalAmount: null, createdAt: '2026-12-20T10:00:00.000Z', ...over });

/** The bets and waiting amounts as a cancel leaves them. */
function cancel(all: Bet[], id = 'L', seeds: LadderSeed[] = []): { bets: Bet[]; seeds: LadderSeed[] } {
  const chain = all.filter((b) => b.rolloverId === id);
  const plan = cancelPlan(chain, seeds, ON, chain[0]!.ladder?.anyAmount ? undefined : 'as it was');
  return {
    bets: all.map((b) => {
      const p = plan.patches.find((x) => x.id === b.id);
      return p ? ({ ...b, ...p.patch } as Bet) : b;
    }),
    seeds: seeds.filter((s) => !plan.gone.includes(s)),
  };
}
const plain = (b: Bet): Bet => ({ ...b, rolloverId: null, ladder: null, banked: false, source: null });
/** Every figure there is. */
const figures = (bets: Bet[], seeds: LadderSeed[] = []) => {
  const waiting = waitingSeeds(seeds, bets, laddersByWin(bets));
  const marked = withLadderWins(bets, seeds);
  return { sum: summarize(marked), count: countBets(marked), bank: bankroll([], marked, ON, [], waiting), ladders: inLadders(marked, waiting, 'real') };
};
const text = (x: Parameters<typeof cancelledStory>[0]) => cancelledStory(x).map((p) => p.text).join('').replace(/\s/g, ' ');

describe('who is offered it', () => {
  it('started from a won bet with no rung after it, also once taken', () => {
    expect(canCancel([start])).toBe(true);
    expect(canCancel([{ ...start, ladder: { ...from, taken: true } }])).toBe(true);
    expect(startBet([start, first()])?.id).toBe('won');
  });
  it('its first bet cashed out about even: 80% to 120% of the stake', () => {
    for (const [share, yes] of [[1, true], [0.85, true], [0.8, true], [1.2, true], [0.7, false], [1.3, false]] as const) {
      expect(canCancel([start, cashed(2020 * share)])).toBe(yes);
      // the same with no win before it
      expect(canCancel([cashed(2020 * share, { ladder: L({ anyAmount: true }) })])).toBe(yes);
    }
  });
  it('a rung that is playing, won or lost, or one after the cash-out: the ladder is real', () => {
    for (const result of ['pending', 'won', 'lost', 'void'] as const) expect(canCancel([start, first({ result })])).toBe(false);
    expect(canCancel([start, cashed(2000), first({ id: 'next', createdAt: '2026-12-22T10:00:00Z' })])).toBe(false);
  });
  it('one that won with no record of a start is a rung that won, and nothing but a ladder is offered it', () => {
    expect(canCancel([{ ...start, ladder: L() }])).toBe(false);
    expect(canCancel([{ ...start, ladder: null, banked: true }])).toBe(false);
    expect(startBet([{ ...start, ladder: L() }])).toBeNull();
  });
  it('a dutch as its first bet: by what both splits gave back', () => {
    const splits = (a: Partial<Bet>, b: Partial<Bet>) => dutchBets('D', [{ stake: 1000, ...a }, { stake: 1020, ...b }]).map((x) => ({ ...x, rolloverId: 'L', ladder: from, createdAt: `2026-12-21T10:00:0${x.id.at(-1)}Z` }));
    expect(canCancel([start, ...splits({ result: 'cash-out', cashout: 900 }, { result: 'cash-out', cashout: 1000 })])).toBe(true);
    expect(canCancel([start, ...splits({ result: 'cash-out', cashout: 900 }, { result: 'lost' })])).toBe(false);
    expect(canCancel([start, ...splits({ result: 'cash-out', cashout: 1900 }, { result: 'pending' })])).toBe(false);
  });
});

describe('what it leaves', () => {
  it('no rung placed: every figure is what it was before the ladder', () => {
    const after = cancel([other, start]);
    expect(figures(after.bets)).toEqual(figures([other, won]));
    expect(ladderItems(after.bets)).toEqual([]);
    expect(after.bets[1]).toMatchObject({ ...won, cancelled: [{ ladder: 'L', on: ON, from: ['won'], name: 'as it was' }] });
  });
  it('the first bet cashed out: as if it had been a plain bet all along, its loss in the net', () => {
    const c = cashed(1800);
    const after = cancel([other, start, c]);
    expect(figures(after.bets)).toEqual(figures([other, won, plain(c)]));
    expect(summarize(after.bets).netProfit).toBeCloseTo(summarize([other, won]).netProfit - 220, 6);
    expect(after.bets[2]).toMatchObject({ result: 'cash-out', stake: 2020, cashout: 1800, rolloverId: null, ladder: null });
  });
  it("a double dutch's win is the dutch's again and its line comes back", () => {
    const dutch = dutchBets('D', [{ stake: 50, odds: 4, result: 'won' }, { stake: 50, odds: 4, result: 'won' }]);
    const c = cashed(190, { stake: 200, ladder: L(), source: { kind: 'dutch-win', dutch: 'D' } });
    const own = seed({ id: 'L', amount: 200, source: { kind: 'dutch-win', dutch: 'D' } });
    const ready = (bets: Bet[]) => readyWins(dutchWins(withLadderWins(bets)), bets, []).map((w) => w.key);
    expect(ready([...dutch, c])).toEqual([]);
    const after = cancel([...dutch, c], 'L', [own]);
    expect(ready(after.bets)).toEqual(['dutch:D']);
    // its waiting amount does not wait again
    expect(after.seeds).toEqual([]);
    expect(figures(after.bets, after.seeds)).toEqual(figures([...dutch, plain(c)]));
  });
  it('money added: what was on its bet came back with it, what was not placed yet waits on its own', () => {
    const [on, later] = [seed({ id: 'on', into: 'L' }), seed({ id: 'later', into: 'L', amount: 70 })];
    const c = cashed(2320, { stake: 2320, ladder: { ...from, added: [{ id: 'on', amount: 300, book: '', source: null, createdAt: on.createdAt }] } });
    const after = cancel([start, c], 'L', [on, later]);
    expect(startingSeeds(waitingSeeds(after.seeds, after.bets, new Map()), after.bets).map((s) => s.id)).toEqual(['later']);
  });
  it('where a bet was logged from stays; a second cancel is kept beside the first', () => {
    const pp = { kind: 'pp-legs' as const, batch: 'b', count: 1, refs: [{ leg: 'x', at: 0, text: 'x' }] };
    const once = cancel([{ ...start, source: pp }]).bets[0]!;
    expect(once.source).toEqual(pp);
    const again = cancel([{ ...once, rolloverId: 'M', ladder: from }], 'M').bets[0]!;
    expect(again.cancelled!.map((c) => c.ladder)).toEqual(['L', 'M']);
  });
});

describe('what is said of it', () => {
  it('the whole story, with the real amounts and the bets it names', () => {
    const bets = cancel([start, cashed(1800)]).bets;
    const [x] = cancelledLadders({ bets });
    expect(text(x!)).toBe('Was a ladder started from Morant 4 4q pts (won, paid R$ 2.020,00). Its first bet was cashed out Even-ish: R$ 2.020,00 in, R$ 1.800,00 back, -R$ 220,00. Cancelled 26/12/2026.');
    expect(cancelledStory(x!).flatMap((p) => p.row?.key ?? [])).toEqual(['bet:won', 'bet:first']);
    expect(x).toMatchObject({ in: 2020, back: 1800, net: -220 });
    // to the cent
    expect(cancelledEnd(cancelledLadders({ bets: cancel([start, cashed(2020)]).bets })[0]!)).toBe('First bet was cashed out Even');
  });
  it('no bet placed, a typed amount, and one whose bets are deleted since', () => {
    expect(text(cancelledLadders({ bets: cancel([start]).bets })[0]!)).toBe('Was a ladder started from Morant 4 4q pts (won, paid R$ 2.020,00). No bet was placed on it. Cancelled 26/12/2026.');
    expect(text(cancelledLadders({ bets: cancel([cashed(2020, { ladder: L({ anyAmount: true }) })]).bets })[0]!)).toContain('started from a typed amount. Its first bet');
    const both = cancel([start, cashed(1800)]).bets;
    expect(text(cancelledLadders({ bets: [both[0]!] })[0]!)).toContain('Its first bet was deleted since.');
    expect(text(cancelledLadders({ bets: [both[1]!] })[0]!)).toContain('started from as it was. Its first bet was cashed out');
  });
  it('one that still waited for its first bet: its amount holds nothing, and is on the list only', () => {
    const gone = readSeed({ ...seed(), cancelled: ON })!;
    expect(gone.cancelled).toBe(ON);
    expect(waitingSeeds([gone], [], new Map())).toEqual([]);
    expect(figures([won], [gone])).toEqual(figures([won]));
    const [x] = cancelledLadders({ bets: [won] }, [gone, seed({ id: 'alive' })]);
    expect(x).toMatchObject({ id: 'S', name: 'a typed amount', in: 300, back: 300 });
    expect(cancelledLadders({ bets: [won] }, [gone, seed({ id: 'alive' })])).toHaveLength(1);
  });
  it('"Cancelled ladder" finds its bets in the search', () => {
    const bets = [...cancel([start, cashed(1800)]).bets, other];
    expect(filterBets(bets, { ...NO_FILTERS, text: 'cancelled ladder' }).map((b) => b.id)).toEqual(['won', 'first']);
  });
  it('the mark is kept as it is read, and rubbish is none', () => {
    const b = cancel([start]).bets[0]!;
    const v = validateBet(b);
    expect(v.ok && v.value.cancelled).toEqual(b.cancelled);
    for (const bad of [null, 'x', {}, [{ ladder: 'L' }], [{ ladder: 'L', on: 'soon' }]]) expect(readCancelled(bad)).toEqual([]);
  });
});
