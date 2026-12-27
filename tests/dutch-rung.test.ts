// BT-186: a dutch as a ladder's rung. Owner's case: a ladder holding H$ 3.495,04, the whole of it dutched across two selections.
import { describe, expect, it } from 'vitest';
import { bet, leg } from './helpers';
import { breakdown } from '@/lib/analytics';
import { rowCard } from '@/lib/cards';
import { withNotes } from '@/lib/cardNotes';
import { chainIfWon } from '@/lib/dayRail';
import { countRows, draftToBets, groupRows, newDutchDraft } from '@/lib/dutch';
import { dutchForLadder, dutchOnRung, firstSplitPatch } from '@/lib/ladderDutch';
import { dutch } from '@/lib/dutching';
import { dutchStats } from '@/lib/dutchStats';
import { goalBars } from '@/lib/ladderBars';
import { oneLadder } from '@/lib/ladderCard';
import { joinPlan, ladderLegCount, playingDutch, playingRung } from '@/lib/ladderLegs';
import { inLadders } from '@/lib/ladderLog';
import { dutchWin, withLadderWins } from '@/lib/ladderMoney';
import { betWins, dutchWins } from '@/lib/ladderReady';
import { planFromLadder } from '@/lib/ladderSim';
import { dutchOneWin } from '@/lib/ladderWins';
import { formatMoney } from '@/lib/money';
import { asRung, canBank, chainAsBet, chainSummary, chainTotalOdds, chainWouldPay, detachPlan, ladderNext, ladderProgress, ladderStrip, rungsOf } from '@/lib/rollover';
import { summarize } from '@/lib/stats';
import { validateBet } from '@/lib/validate';
import type { Bet, Ladder, Result } from '@/lib/types';

const RIDING = 3495.04;
const ladder: Ladder = { goalRungs: null, goalAmount: null, taken: false };
const cut = (total: number, odds: number[]) => (dutch(total, odds) as { stakes: number[] }).stakes;
const r2 = (n: number) => Math.round(n * 100) / 100;
const at = (i: number) => `2026-12-23T12:00:0${i}.000Z`;
const H = { money: 'hypothetical' as const, rolloverId: 'ro-1', ladder };

/** A rung of `total` dutched at 2.00 and 2.20. */
function rung(a: Result, b: Result, over: Partial<Bet> = {}, total = RIDING, n = 1): Bet[] {
  const [sA, sB] = cut(total, [2, 2.2]) as [number, number];
  return [
    bet({ ...H, id: `A${n}`, dutchId: `d${n}`, stake: sA, odds: 2, result: a, betText: 'Jokic 10+ ast', createdAt: at(n * 2), legs: [leg({ selection: 'Jokic 10+ ast', odds: 2, result: a })], ...over }),
    bet({ ...H, id: `B${n}`, dutchId: `d${n}`, stake: sB, odds: 2.2, result: b, betText: 'Murray 25+ pts', createdAt: at(n * 2 + 1), legs: [leg({ selection: 'Murray 25+ pts', odds: 2.2, result: b })], ...over }),
  ];
}
const [sA, sB] = cut(RIDING, [2, 2.2]) as [number, number];
const oneSide = r2(sA * 2);
const both = r2(oneSide + r2(sB * 2.2));

describe('what rides on after a dutch rung', () => {
  it('its stakes are all of what rides', () => expect(r2(sA + sB)).toBe(RIDING));

  it('one side won: its payout is the next stake', () => {
    const s = chainSummary(rung('won', 'lost'));
    expect(s).toMatchObject({ outcome: 'open', banked: oneSide, stake: RIDING, profit: 0 });
    expect(s.rungs).toHaveLength(1);
    expect(s.bets).toHaveLength(2);
    expect(s.odds).toBeCloseTo(oneSide / RIDING, 8);
  });

  it('both won: the whole payout, the extra too, is the next stake', () => {
    expect(chainSummary(rung('won', 'won'))).toMatchObject({ outcome: 'open', banked: both });
  });

  it('all lost: the ladder is lost, at its first stake', () => {
    const c = rung('lost', 'lost');
    expect(chainSummary(c)).toMatchObject({ outcome: 'lost', profit: -RIDING });
    expect(chainAsBet(c)).toMatchObject({ result: 'lost', stake: RIDING, dutchId: null });
    // what it was going for: the dutch's own payout
    expect(chainWouldPay(c)).toBeCloseTo(oneSide, 0);
  });

  it('one lost, one still playing: pending, not lost', () => {
    const c = rung('lost', 'pending');
    expect(chainSummary(c).outcome).toBe('pending');
    expect(ladderNext(c, formatMoney)).toBe(`next: ${formatMoney(r2(sB * 2.2), 'hypothetical')} @ ${((sB * 2.2) / RIDING).toFixed(2)}`);
  });

  it('one won, one still playing: pending, for both payouts', () => {
    const c = rung('won', 'pending');
    expect(chainSummary(c).outcome).toBe('pending');
    expect(asRung(c).odds * RIDING).toBeCloseTo(both, 6);
  });

  it('all void: the stake rides on; one void, one lost: what came back', () => {
    expect(chainSummary(rung('void', 'void'))).toMatchObject({ outcome: 'open', banked: RIDING });
    expect(chainSummary(rung('void', 'lost'))).toMatchObject({ outcome: 'open', banked: sA });
  });

  it('BT-228: a cash-out on one split and no other won ends the ladder with what it paid; with the other won it rides on', () => {
    const [a, b] = rung('cash-out', 'lost') as [Bet, Bet];
    expect(chainSummary([{ ...a, cashout: 900 }, b])).toMatchObject({ outcome: 'lost', cashed: true, profit: r2(900 - RIDING) });
    expect(chainSummary([{ ...a, cashout: 900 }, { ...b, result: 'won' }])).toMatchObject({ outcome: 'open', cashed: false, banked: r2(900 + r2(sB * 2.2)) });
    expect(chainSummary([{ ...a, cashout: 0 }, b])).toMatchObject({ outcome: 'lost' });
  });

  it('bonus money: the winnings only ride on, as real money', () => {
    const s = chainSummary(rung('won', 'lost', { money: 'bonus' }));
    expect(s).toMatchObject({ outcome: 'open', bankedMoney: 'real' });
    expect(s.banked).toBeCloseTo(sA, 2);
    expect(chainSummary(rung('lost', 'lost', { money: 'bonus' }))).toMatchObject({ outcome: 'lost', profit: 0 });
  });

  it('a single bet is its own rung, untouched', () => {
    const b = bet({ ...H, id: 'x' });
    expect(asRung([b])).toBe(b);
    expect(rungsOf([b])[0]).toBe(b);
  });
});

describe('a ladder with a bet, a dutch and a bet', () => {
  const first = bet({ ...H, id: 'F', stake: 1000, odds: 3.49504, result: 'won', betText: 'Celtics ML', createdAt: at(0) });
  const next = (result: Result) => bet({ ...H, id: 'N', stake: both, odds: 1.5, result, betText: 'Lakers ML', createdAt: at(6) });
  const open = [first, ...rung('won', 'won')];

  it('counts rungs, not bets', () => {
    expect(ladderProgress(open)).toMatchObject({ rung: 3, climbed: 2, amount: both });
    expect(ladderProgress([first, ...rung('pending', 'pending')])).toMatchObject({ rung: 2, climbed: 1, amount: RIDING });
    expect(ladderLegCount(open)).toBe(2);
    expect(ladderStrip(open, (n) => String(n))).toBe(`1000 → ${RIDING} → ${both} → next rung: ${both}`);
    expect(rowCard({ kind: 'rollover', rolloverId: 'ro-1', bets: open }).title).toBe('Ladder ×2');
  });

  it('taken: the last payout less the first stake, once', () => {
    const c = [...open, { ...next('won'), ladder: { ...ladder, taken: true } }];
    const s = chainSummary(c);
    expect(s).toMatchObject({ outcome: 'won', stake: 1000, profit: r2(r2(both * 1.5) - 1000) });
    expect(summarize(c).netProfit).toBe(s.profit);
    expect(countRows(c)).toMatchObject({ count: 1, wins: 1, losses: 0 });
    expect(groupRows(c).map((r) => r.kind)).toEqual(['rollover']);
  });

  it('its total odds take the dutch at its combined odds', () => {
    expect(chainTotalOdds([first, ...rung('pending', 'pending')])).toBeCloseTo(3.49504 / (1 / 2 + 1 / 2.2), 6);
  });

  it('goal bars, the money in ladders and the sim read the whole rung', () => {
    const c = [first, ...rung('pending', 'pending')].map((b) => ({ ...b, ladder: { ...ladder, goalAmount: 10000 } }));
    expect(goalBars(c)[0]).toMatchObject({ value: RIDING, goal: 10000 });
    expect(inLadders(c, [], 'hypothetical')).toEqual({ ladders: 1, amounts: [{ money: 'hypothetical', amount: RIDING }] });
    expect(planFromLadder(c, { start: 1, odds: 2, rungs: 3, overrides: {}, notes: {}, target: null, money: 'real', locked: [], fromLadder: null }).locked).toHaveLength(2);
  });

  it('if it wins: one side of the dutch, never both', () => {
    expect(chainIfWon([first, ...rung('pending', 'pending')])).toBeCloseTo(r2(Math.max(r2(sA * 2), r2(sB * 2.2)) - 1000), 2);
  });

  it('taking a split out takes the whole dutch out', () => {
    expect(detachPlan(open, open[2]!).map((x) => x.id)).toEqual(['A1', 'B1']);
  });

  it('a dutch being played is no single rung, but takes single legs (BT-197)', () => {
    const c = rung('pending', 'pending');
    expect(playingRung(c)).toBeNull();
    expect(playingDutch(c)).toHaveLength(2);
    const plan = joinPlan([{ kind: 'rollover', rolloverId: 'ro-1', bets: c }, { kind: 'bet', bet: bet({ money: 'hypothetical' }) }], true);
    expect(plan).toMatchObject({ ok: true, kind: 'rung', into: null, legs: 2, stake: RIDING });
    expect(playingRung([bet({ ...H, id: 'one' })])?.id).toBe('one');
  });
});

describe('no second ladder, no banking', () => {
  it('a dutch that is a rung offers nothing, however many sides won', () => {
    for (const c of [rung('won', 'won'), rung('won', 'lost')]) {
      expect(dutchWin(c)).toBeNull();
      expect(dutchOneWin(c)).toBeNull();
      expect([...dutchWins(c), ...betWins(c)]).toEqual([]);
      expect(c.some((b) => canBank(b, c))).toBe(false);
    }
  });
});

describe('a dutch rung on a dutch win', () => {
  it('the money moves once: dutch + ladder is what the bets made', () => {
    const won = [
      bet({ id: 'w1', dutchId: 'src', stake: 100, odds: 2, result: 'won', money: 'hypothetical', createdAt: '2026-12-20T10:00:00.000Z' }),
      bet({ id: 'w2', dutchId: 'src', stake: 100, odds: 3, result: 'won', money: 'hypothetical', createdAt: '2026-12-20T10:00:01.000Z' }),
    ];
    const source = { kind: 'dutch-win' as const, dutch: 'src' };
    for (const [a, b, made] of [['won', 'lost', r2(r2(cut(300, [2, 2.2])[0]! * 2) - 300)], ['lost', 'lost', -300]] as const) {
      const all = withLadderWins([...won, ...rung(a, b, { source }, 300).map((x, i, l) => ({ ...x, ladder: { ...ladder, taken: i === l.length - 1 } }))]);
      const splits = all.filter((x) => x.rolloverId);
      expect(r2(splits.reduce((s, x) => s + (x.fromWin ?? 0), 0))).toBe(300);
      expect(splits.every((x) => (x.fromWin ?? 0) <= x.stake)).toBe(true);
      expect(summarize(all).netProfit).toBe(r2(300 + made));
      expect(dutchStats(all)).toMatchObject({ settled: 2 });
    }
  });
});

describe('where it shows', () => {
  const c = rung('won', 'lost');

  it('dutch stats count it as a dutch, the ladder totals as one ladder', () => {
    expect(dutchStats(c)).toMatchObject({ settled: 1, wins: 1, splitHits: 1, splitMisses: 1, wagered: RIDING });
    expect(breakdown(c, 'type').map((r) => [r.key, r.bets])).toEqual([['ladder', 1]]);
  });

  it('the day card: one line per bet, the dutch above its first split', () => {
    const row = { kind: 'rollover' as const, rolloverId: 'ro-1', bets: c };
    const card = rowCard(row);
    expect(card).toMatchObject({ kind: 'ladder', title: 'Ladder ×1' });
    expect(card.lines.map((l) => [l.text, l.pill.label, !!l.rung, l.split])).toEqual([['Jokic 10+ ast', 'Won', true, true], ['Murray 25+ pts', 'Lost', false, true]]);
    expect(card.lines[0]!.rung).toMatchObject({ stake: formatMoney(RIDING, 'hypothetical'), odds: '1.05', pill: { label: 'Lives' } });
    expect(card.lines[0]!.rung!.text).toContain('Dutch ×2 · ');
    expect(withNotes(card, row, c).lines.map((l) => l.notes?.of.id)).toEqual(['A1', 'B1']);
  });

  it('the whiteboard ladder: the dutch as the rung, its splits under it', () => {
    const l = oneLadder('ro-1', { bets: [...c, bet({ ...H, id: 'N', stake: oneSide, betText: 'Lakers ML', createdAt: at(8) })] })!.ladder;
    expect(l.rows.map((r) => [r.kind, r.number, r.pill.label])).toEqual([['rung', '1', 'Lives'], ['leg', '', 'Won'], ['leg', '', 'Lost'], ['rung', '2', 'Pending'], ['leg', '', 'Pending']]);
    expect(l.rows[0]).toMatchObject({ stake: formatMoney(RIDING, 'hypothetical') });
    expect(l.picks.split(' → ')).toHaveLength(2);
  });

  it('a bet of a dutch can be saved as a rung', () => {
    const { id: _i, createdAt: _c, updatedAt: _u, ...input } = c[0]!;
    void [_i, _c, _u];
    expect(validateBet({ ...input, source: { kind: 'dutch-win', dutch: 'src' } })).toMatchObject({ ok: true, value: { dutchId: 'd1', rolloverId: 'ro-1', ladder, source: { kind: 'dutch-win', dutch: 'src' } } });
  });
});

describe('a dutch going into a ladder', () => {
  const seed = { id: 'ro-1', amount: RIDING, money: 'hypothetical' as const, book: 'Betano', source: null, goalRungs: null, goalAmount: 9000, createdAt: at(0) };
  it('first bet: all the waiting amount, its goal and book', () => {
    expect(dutchForLadder([], seed)).toMatchObject({ kind: 'first', stake: RIDING, money: 'hypothetical', book: 'Betano', ladder: { goalAmount: 9000, taken: false } });
    expect(dutchForLadder([], undefined)).toBeNull();
  });
  it('next rung: all that rides, off a bet or off a dutch won on one side or on both', () => {
    expect(dutchForLadder([bet({ ...H, id: 'x', stake: 10, odds: 3, result: 'won' })], undefined)).toMatchObject({ kind: 'next', stake: 30 });
    expect(dutchForLadder(rung('won', 'lost'), undefined)).toMatchObject({ kind: 'next', stake: oneSide });
    expect(dutchForLadder(rung('won', 'won'), undefined)).toMatchObject({ kind: 'next', stake: both });
  });
  it('money waiting for that rung is carried on it', () => {
    const l = dutchForLadder([bet({ ...H, id: 'x', stake: 10, odds: 3, result: 'won' })], undefined, [{ ...seed, id: 'add', amount: 5, into: 'ro-1' }]);
    expect(l!.ladder.added!.map((a) => a.amount)).toEqual([5]);
  });
  it('none on a dutch being played, a ladder that is over, or a rollover', () => {
    expect(dutchForLadder(rung('pending', 'pending'), undefined)).toBeNull();
    expect(dutchForLadder(rung('lost', 'lost'), undefined)).toBeNull();
    expect(dutchForLadder([bet({ rolloverId: 'ro-1', result: 'won', banked: true })], undefined)).toBeNull();
  });
  it('on the rung being played: its legs on every split, its bet the first one', () => {
    const on = bet({ ...H, id: 'x', stake: 100, odds: 1.5, betText: 'Celtics ML', gameDate: '2026-12-24', legs: [leg({ selection: 'Celtics ML', odds: 1.5 })] });
    expect(dutchForLadder([on], undefined)).toMatchObject({ kind: 'playing', stake: 100, rung: { id: 'x' } });
    const d = { ...newDutchDraft([{ selection: 'A', odds: 3, stake: 52 }, { selection: 'B', odds: 3.3, stake: 48 }], { sport: 'NBA', situation: 'pregame', money: 'hypothetical' }, '2026-12-23'), rolloverId: 'ro-1', ladder };
    const v = draftToBets(d, 'Betano', 'd9', '2026-12-23');
    if (!v.ok) throw new Error(v.error);
    const splits = dutchOnRung(on, v.value, [2, 2.2]);
    expect(splits.map((x) => [x.type, x.odds, x.betText, x.gameDate, x.legs.map((l) => l.odds)])).toEqual([
      ['combination', 3, 'Celtics ML + A', '2026-12-24', [1.5, 2]],
      ['combination', 3.3, 'Celtics ML + B', '2026-12-24', [1.5, 2.2]],
    ]);
    expect(splits.every((x) => x.rolloverId === 'ro-1' && x.ladder && validateBet(x).ok)).toBe(true);
    expect(firstSplitPatch(splits[0]!)).not.toHaveProperty('preAnalysis');
  });
});
