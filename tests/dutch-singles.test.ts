// BT-197: a ladder rung with one dutch plus single legs. Owner's example: 1000 riding, the dutch pays 2.00, a single at 1.20.
import { describe, expect, it } from 'vitest';
import { bet, leg } from './helpers';
import { comboReport } from '@/lib/analytics';
import { rowCard } from '@/lib/cards';
import { chainIfWon } from '@/lib/dayRail';
import { dutchForLadder, dutchOnRung } from '@/lib/ladderDutch';
import { dutchBar } from '@/lib/ladderBars';
import { oneLadder } from '@/lib/ladderCard';
import { joinPlan, ladderLegCount, legsOnRung, rungAfter } from '@/lib/ladderLegs';
import { chainAsBet, chainSummary, chainTotalOdds, chainWouldPay, rungsOf } from '@/lib/rollover';
import { dutchPart, dutchWaiting, ownResult, singlesOf } from '@/lib/rungParts';
import { applyChange, legResultChanges, rungSettleChanges, withRungResults, type SettleChange } from '@/lib/settle';
import { planActuals } from '@/lib/actuals';
import type { Bet, Ladder, Result } from '@/lib/types';

const ladder: Ladder = { goalRungs: null, goalAmount: null, taken: false };
const H = { money: 'hypothetical' as const, rolloverId: 'ro-1', ladder };
const split = (id: string, name: string, over: Partial<Bet> = {}) =>
  bet({ ...H, id, dutchId: 'd1', stake: 500, odds: 4, betText: '', createdAt: `2026-12-24T12:00:0${id === 'A' ? 1 : 2}.000Z`, legs: [leg({ game: '', selection: name, odds: 4, result: over.result ?? 'pending' })], ...over });
const plain = () => [split('A', 'Jokic 10+ ast'), split('B', 'Murray 25+ pts')];
const CELTICS = { selection: 'Celtics ML', odds: 1.2 };

function put(chain: Bet[], legs: { selection: string; odds: number }[] = [CELTICS]): Bet[] {
  const on = legsOnRung(chain, legs);
  if (!on.ok) throw new Error(on.error);
  return chain.map((b) => {
    const p = on.patches.find((x) => x.id === b.id)?.patch;
    return p ? ({ ...b, ...p, legs: p.legs!.map((l, i) => ({ ...l, id: `${b.id}${i}` })) } as Bet) : b;
  });
}
const apply = (chain: Bet[], changes: SettleChange[] | null) => chain.map((b) => { const c = changes?.find((x) => x.id === b.id); return c ? applyChange(b, c) : b; });
const own = (chain: Bet[], id: string, result: Result) => apply(chain, rungSettleChanges(chain, [{ bet: chain.find((b) => b.id === id)!, result }]));
const single = (chain: Bet[], result: Result, name = 'Celtics ML') => apply(chain, legResultChanges(chain, 'A', chain[0]!.legs.findIndex((l) => l.selection === name), result));
/** Settles both sides, then the single; `first`: the single before them. */
const settle = (a: Result, b: Result, c: Result, first = false) => (first ? own(own(single(put(plain()), c), 'A', a), 'B', b) : single(own(own(put(plain()), 'A', a), 'B', b), c));

describe('money', () => {
  it('the single multiplies what the dutch pays', () => {
    const c = put(plain());
    expect(c.map((b) => [b.stake, b.odds, b.type])).toEqual([[500, 4.8, 'combination'], [500, 4.8, 'combination']]);
    expect(rungsOf(c)[0]).toMatchObject({ stake: 1000, result: 'pending' });
    expect(rungsOf(c)[0]!.odds).toBeCloseTo(2.4, 8);
    expect(chainTotalOdds(c)).toBeCloseTo(2.4, 8);
    expect(chainIfWon(c)).toBe(1400);
  });

  for (const first of [false, true]) {
    const when = first ? 'single settled first' : 'dutch settled first';
    it(`one side and the single won: 2400 rides (${when})`, () => expect(chainSummary(settle('won', 'lost', 'won', first))).toMatchObject({ outcome: 'open', banked: 2400 }));
    it(`both sides won: the extra is multiplied too (${when})`, () => expect(chainSummary(settle('won', 'won', 'won', first))).toMatchObject({ outcome: 'open', banked: 4800 }));
    it(`the single lost: over, even with the dutch won (${when})`, () => {
      const c = settle('won', 'lost', 'lost', first);
      expect(chainSummary(c)).toMatchObject({ outcome: 'lost', profit: -1000 });
      expect(chainAsBet(c)).toMatchObject({ result: 'lost', stake: 1000 });
      expect(chainWouldPay(c)).toBe(2400);
      expect(ownResult(c[0]!, c)).toBe('won');
    });
    it(`no side won: over (${when})`, () => expect(chainSummary(settle('lost', 'lost', 'won', first)).outcome).toBe('lost'));
    it(`the single void: the dutch alone (${when})`, () => {
      const c = settle('won', 'lost', 'void', first);
      expect(chainSummary(c)).toMatchObject({ outcome: 'open', banked: 2000 });
    });
    it(`the dutch void whole: the single is the rung (${when})`, () => {
      expect(chainSummary(settle('void', 'void', 'won', first))).toMatchObject({ outcome: 'open', banked: 1200 });
      expect(chainSummary(settle('void', 'void', 'lost', first)).outcome).toBe('lost');
    });
    it(`all void: the stake rides on (${when})`, () => expect(chainSummary(settle('void', 'void', 'void', first))).toMatchObject({ outcome: 'open', banked: 1000 }));
  }

  it('bonus money: the winnings only ride, as real money', () => {
    const c = settle('won', 'lost', 'won').map((b) => ({ ...b, money: 'bonus' as const }));
    expect(chainSummary(c)).toMatchObject({ outcome: 'open', banked: 1900, bankedMoney: 'real' });
  });
});

describe('pending until all of it is settled', () => {
  it('the dutch won, the single to come', () => {
    const c = own(own(put(plain()), 'A', 'won'), 'B', 'lost');
    expect(c.map((b) => b.result)).toEqual(['pending', 'lost']);
    expect(chainSummary(c).outcome).toBe('pending');
    expect(rungsOf(c)[0]!.odds).toBeCloseTo(2.4, 8);
    expect(dutchPart(c)).toBe('won');
    expect(dutchWaiting(c)).toEqual([]);
  });
  it('the single won, a side to come', () => {
    const c = single(put(plain()), 'won');
    expect(chainSummary(c).outcome).toBe('pending');
    expect(chainSummary(own(c, 'A', 'won')).outcome).toBe('pending');
    expect(dutchWaiting(c).map((b) => b.betText)).toEqual(['Jokic 10+ ast', 'Murray 25+ pts']);
  });
  it('both sides won, the single to come: both payouts are what it plays for', () => {
    const c = own(own(put(plain()), 'A', 'won'), 'B', 'won');
    expect(rungsOf(c)[0]!.odds).toBeCloseTo(4.8, 8);
    expect(chainIfWon(c)).toBe(3800);
  });
  it('the dutch void, the single to come: the rung is at the single’s odds', () => {
    const c = own(own(put(plain()), 'A', 'void'), 'B', 'void');
    expect(rungsOf(c)[0]).toMatchObject({ result: 'pending' });
    expect(rungsOf(c)[0]!.odds).toBeCloseTo(1.2, 8);
    expect(chainTotalOdds(c)).toBeCloseTo(1.2, 8);
    expect(chainIfWon(c)).toBe(200);
  });
  it('a result taken back reopens it', () => {
    expect(chainSummary(single(settle('won', 'lost', 'lost'), 'pending')).outcome).toBe('pending');
    expect(chainSummary(own(settle('lost', 'lost', 'won'), 'A', 'won'))).toMatchObject({ outcome: 'open', banked: 2400 });
  });
  it('typed with what happened, the results follow', () => {
    const c = own(own(put(plain()), 'A', 'won'), 'B', 'lost');
    const plan = withRungResults(c, planActuals(c, { legs: [{ betId: 'A', index: 1, actual: '110-101', result: 'won' }] }));
    expect(plan.find((p) => p.id === 'A')!.patch).toMatchObject({ result: 'won' });
  });
});

describe('legs going on a dutch', () => {
  it('several singles, added one after another', () => {
    const c = put(put(plain()), [{ selection: 'Lakers ML', odds: 1.5 }]);
    expect(singlesOf(c).map((l) => l.selection)).toEqual(['Celtics ML', 'Lakers ML']);
    expect(rungsOf(c)[0]!.odds).toBeCloseTo(3.6, 8);
    expect(ladderLegCount(c)).toBe(3);
    expect(dutchBar(c)).toEqual({ marks: ['open', 'open', 'open'], done: 0 });
  });
  it('a side already won waits for it again, a lost one stays lost, a void one pays with the single', () => {
    const won = put([split('A', 'Jokic 10+ ast', { result: 'won' }), split('B', 'Murray 25+ pts')]);
    expect(won.map((b) => b.result)).toEqual(['pending', 'pending']);
    const lost = put([split('A', 'Jokic 10+ ast', { result: 'lost' }), split('B', 'Murray 25+ pts')]);
    expect(lost.map((b) => b.result)).toEqual(['lost', 'pending']);
    const back = put([split('A', 'Jokic 10+ ast', { result: 'void' }), split('B', 'Murray 25+ pts')]);
    expect(back.map((b) => [b.result, b.odds, b.fullOdds])).toEqual([['pending', 1.2, 4.8], ['pending', 4.8, null]]);
    expect(chainSummary(single(own(back, 'B', 'lost'), 'won'))).toMatchObject({ outcome: 'open', banked: 600 });
  });
  it('not twice the same, nor on a dutch with a split cashed out', () => {
    expect(legsOnRung(put(plain()), [CELTICS])).toMatchObject({ ok: false, error: 'Celtics ML is on this rung already' });
    expect(legsOnRung([split('A', 'x', { result: 'cash-out', cashout: 700 }), split('B', 'y')], [CELTICS])).toMatchObject({ ok: false });
  });
  it('ticked bets go next to the dutch, a combination with all its legs', () => {
    const c = plain();
    const other = bet({ money: 'hypothetical', odds: 1.5, betText: 'Bulls ML', legs: [leg({ selection: 'Bulls ML', odds: 1.5 })] });
    const plan = joinPlan([{ kind: 'rollover', rolloverId: 'ro-1', bets: c }, { kind: 'bet', bet: other }], true);
    if (!plan.ok) throw new Error(plan.error);
    expect(plan).toMatchObject({ kind: 'rung', legs: 2, stake: 1000 });
    expect(rungAfter(c, plan.patches!).odds).toBeCloseTo(3, 8);
  });
  it('a dutch on a rung with singles reads the same; a second dutch is refused', () => {
    const on = bet({ ...H, id: 'x', stake: 1000, odds: 1.2, betText: 'Celtics ML', legs: [leg({ selection: 'Celtics ML', odds: 1.2 })] });
    const inputs = plain().map(({ id: _i, createdAt: _c, updatedAt: _u, ...b }) => (void [_i, _c, _u], { ...b, odds: 4.8 }));
    const c = dutchOnRung(on, inputs, [4, 4]).map((b, i) => ({ ...plain()[i]!, ...b, legs: b.legs.map((l, j) => ({ ...l, id: `${i}${j}` })) }) as Bet);
    expect(singlesOf(c).map((l) => l.selection)).toEqual(['Celtics ML']);
    expect(rungsOf(c)[0]!.odds).toBeCloseTo(2.4, 8);
    expect(dutchForLadder(c, undefined)).toBeNull();
  });
});

describe('where it shows', () => {
  const c = settle('won', 'lost', 'won');
  it('the whiteboard: the rung, its splits, the single, each with its own result', () => {
    const l = oneLadder('ro-1', { bets: c })!.ladder;
    expect(l.rows.map((r) => [r.kind, r.number, r.text, r.pill.label])).toEqual([
      ['rung', '1', expect.stringContaining('Celtics ML'), 'Lives'],
      ['leg', '', 'Jokic 10+ ast', 'Won'],
      ['leg', '', 'Murray 25+ pts', 'Lost'],
      ['leg', '', 'Celtics ML', 'Won'],
    ]);
    expect(l.rows[0]!.odds).toBe('2.40');
    const over = oneLadder('ro-1', { bets: settle('won', 'lost', 'lost') })!.ladder;
    expect(over.rows.map((r) => r.pill.label)).toEqual(['Lost', 'Won', 'Lost', 'Lost']);
  });
  it('the day card still has one line per bet', () => expect(rowCard({ kind: 'rollover', rolloverId: 'ro-1', bets: c }).lines.map((l) => l.text)).toEqual(['Jokic 10+ ast', 'Murray 25+ pts']));
  it('Analytics: one combination of the dutch and the single', () => {
    const rep = comboReport(settle('won', 'lost', 'lost'));
    expect(rep).toMatchObject({ settled: 1, lost: 1, lostByOne: 1, lostByOneStake: 1000 });
    expect(rep.legsByMarket.map((m) => [m.label, m.won, m.lost])).toEqual([['Not set', 0, 1], ['Dutch', 1, 0]]);
  });
  it('a dutch with no single is untouched', () => {
    expect(singlesOf(plain())).toEqual([]);
    expect(rungSettleChanges(plain(), [{ bet: plain()[0]!, result: 'won' }])).toBeNull();
    expect(ladderLegCount(plain())).toBe(1);
  });
});
