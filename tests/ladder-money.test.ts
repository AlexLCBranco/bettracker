// BT-138: a ladder from a double dutch win: what triggers it, what rides, and money that is moved, never counted twice.
import { describe, expect, it } from 'vitest';
import { breakdown, DIMENSIONS } from '@/lib/analytics';
import { bankroll } from '@/lib/bankroll';
import { calendarMonth } from '@/lib/calendar';
import { betCards } from '@/lib/cards';
import { dutchSummary, groupRows } from '@/lib/dutch';
import { dutchStats } from '@/lib/dutchStats';
import { dayCards } from '@/lib/dayCards';
import { dayGames } from '@/lib/gamesInvolved';
import { headline } from '@/lib/headline';
import { injuryTally } from '@/lib/injury';
import { dutchExtra, dutchLadders, dutchWin, movedText, unmarked, withLadderWins } from '@/lib/ladderMoney';
import { isWinKey, pastWins, dutchWins, ppWins, readyWins, winKey } from '@/lib/ladderReady';
import { dutchOrigin, ladderFromDutch, stakeNote, winInfo } from '@/lib/ladderStart';
import { missionProgress, type Mission } from '@/lib/missions';
import { ownProfit } from '@/lib/money';
import { overtimeSummary } from '@/lib/overtimeSummary';
import { validateBatch, type PPBatch } from '@/lib/pp';
import { canBank, chainSummary, ladderProgress, ladderReport } from '@/lib/rollover';
import { selectionTotals } from '@/lib/selection';
import { cumulativeProfit, ridingAmount, summarize, summarizeUnits } from '@/lib/stats';
import { tableDays } from '@/lib/table';
import { buildExport, toCSV } from '@/lib/transfer';
import type { Bet } from '@/lib/types';
import { bet, dutchBets, leg } from './helpers';

/** 100 on a 1.50 dutch: 50 on each of two splits at 3.00, so each pays 150. */
const two = (over: Partial<Bet>[] = []) => dutchBets('D', [0, 1].map((i) => ({ stake: 50, odds: 3, result: 'won' as const, ...over[i] })));
const goal = { goalRungs: null, goalAmount: null, taken: false };
const rung = (i: number, over: Partial<Bet>): Bet =>
  bet({ id: `r${i}`, rolloverId: 'L', ladder: goal, source: { kind: 'dutch-win', dutch: 'D' }, createdAt: `2026-11-21T12:00:0${i}.000Z`, placedDate: '2026-11-21', gameDate: '2026-11-21', odds: 2, legs: [leg({ game: 'Bulls vs Heat', odds: 2 })], ...over });
const open = (stake = 150) => [rung(1, { stake })];
const lost = (stake = 150) => [rung(1, { stake, result: 'lost' })];
const at600 = (stake = 150) => [rung(1, { stake, result: 'won' }), rung(2, { stake: stake * 2, result: 'won', ladder: { ...goal, taken: true } })];
const real = (bets: Bet[]) => Math.round(bets.reduce((s, b) => s + ownProfit(b), 0) * 100) / 100;

describe('what triggers it', () => {
  it('two of two, and two of three', () => {
    expect(dutchWin(two())).toMatchObject({ amount: 150, kept: 150 });
    expect(dutchWin(dutchBets('D', [{ result: 'won' }, { result: 'won' }, { result: 'lost' }]))).toMatchObject({ amount: 200, kept: 200 });
  });
  it.each([
    ['one only', { result: 'lost' }],
    ['a half win', { result: 'half-won' }],
    ['a void', { result: 'void' }],
    ['a cash-out', { result: 'cash-out', cashout: 140 }],
    ['one pending', { result: 'pending' }],
  ] as [string, Partial<Bet>][])('%s: nothing', (_n, over) => {
    expect(dutchWin(two([{}, over]))).toBeNull();
    expect(dutchWins(two([{}, over]))).toEqual([]);
  });
  it('nothing while a third split is pending', () => expect(dutchWin(dutchBets('D', [{ result: 'won' }, { result: 'won' }, { result: 'pending' }]))).toBeNull());
  it('nothing for a dutch in a rollover or a ladder, or with a split banked for one', () => {
    expect(dutchWin(two([{ rolloverId: 'R' }, { rolloverId: 'R' }]))).toBeNull();
    // BT-238: its normal win banked (the first of two equal ones): the extra is still free
    expect(dutchWin(two([{ rolloverId: 'R', banked: true }]))).toMatchObject({ amount: 150 });
    expect(dutchWin(two([{}, { rolloverId: 'R', banked: true }]))).toBeNull();
  });
});

describe('what rides', () => {
  const pre = (bets: Bet[]) => ladderFromDutch(bets)!.prefill;
  it('equal payouts: one kept, one rides, with its book and money', () => {
    const d = two([{ book: 'Betano' }, { book: 'Pinnacle' }]);
    expect(ladderFromDutch(d)).toEqual({ prefill: { stake: '150', money: 'real', book: 'Pinnacle' }, source: { kind: 'dutch-win', dutch: 'D' } });
  });
  it('different ones: the bigger rides, the smaller is kept', () => {
    expect(dutchExtra(two([{ odds: 4, book: 'Big' }, { odds: 3, book: 'Small' }]))).toMatchObject({ amount: 200, kept: 150, book: 'Big' });
  });
  it('three winners: the smallest is kept, the others ride together; two books: the book is left empty', () => {
    const d = dutchBets('D', [{ odds: 2, book: 'A' }, { odds: 3, book: 'B' }, { odds: 4, book: 'C' }].map((x) => ({ ...x, stake: 10, result: 'won' as const })));
    expect(dutchExtra(d)).toMatchObject({ amount: 70, kept: 20, book: '' });
    expect(pre(d)).toEqual({ stake: '70', money: 'real', book: '' });
    expect(pre(d.map((b) => ({ ...b, book: 'One' }))).book).toBe('One');
  });
  it('a bonus split rides its winnings, as real money', () => {
    expect(pre(two([{ odds: 5, money: 'bonus' }, { odds: 3 }]))).toMatchObject({ stake: '200', money: 'real' });
  });
  it('of different money types only the real money rides', () => {
    const d = dutchBets('D', [{ odds: 2 }, { odds: 3 }, { odds: 4, money: 'hypothetical' }].map((x) => ({ stake: 10, result: 'won', ...x }) as Partial<Bet>));
    expect(dutchExtra(d)).toMatchObject({ amount: 30, money: 'real', kept: 20 });
  });
  it('cents are exact', () => expect(pre(two([{ stake: 33.33, odds: 3.07 }, { stake: 30, odds: 2 }])).stake).toBe('102.32'));
});

describe('the form', () => {
  const say = (stake: number | null, money: 'real' | 'hypothetical' = 'real') => stakeNote(stake, money, 150, 'real', 150);
  it('says what rides and what is kept, or that it is his own money', () => {
    expect(say(150)!.text).toMatch(/^R\$\s150,00 rides, R\$\s150,00 kept from the dutch\.$/);
    expect(say(100)!.text).toMatch(/^R\$\s100,00 rides, R\$\s200,00 kept from the dutch\.$/);
    expect(say(150)!.own).toBe(false);
    expect(say(200)).toMatchObject({ own: true });
    expect(say(200)!.text).toMatch(/50,00/);
  });
  it('knows the dutch, and the ladder it has already', () => {
    const o = { batches: [], notes: { D: { dutchId: 'D', name: 'Edwards pts' } } } as unknown as Parameters<typeof winInfo>[1];
    const source = { kind: 'dutch-win', dutch: 'D' } as const;
    expect(winInfo(source, { ...o, bets: two() })).toMatchObject({ name: 'Edwards pts', what: 'dutch', paid: 150, kept: 150, ladder: undefined });
    expect(winInfo(source, { ...o, bets: [...two(), ...open()] })).toMatchObject({ ladder: 'L' });
    expect(winInfo(source, { ...o, bets: two([{ result: 'lost' }]) })).toBeNull();
  });
});

describe("the owner's example: 100 at 1.50, both win, 150 goes to a ladder", () => {
  const cases = [['open', open(), 50, 0], ['lost', lost(), 50, 0], ['taken at 600', at600(), 650, 600]] as const;
  it.each(cases)('%s', (name, ladder, total, ladderNet) => {
    const all = withLadderWins([...two(), ...ladder]);
    const dutch = all.filter((b) => b.dutchId);
    const chain = all.filter((b) => b.rolloverId);
    expect(dutchSummary(dutch)).toMatchObject({ stake: 100, combinedOdds: 1.5, profit: 50, outcome: 'won' });
    expect(movedText(dutch)).toEqual({ text: "Second split's win went to a ladder", amount: 150, money: 'real' });
    expect(chainSummary(chain)).toMatchObject({ stake: 150, given: 150, profit: ladderNet, outcome: name === 'open' ? 'pending' : name === 'lost' ? 'lost' : 'won' });
    const s = summarize(all);
    expect(s).toMatchObject({ netProfit: total, totalWagered: 100, wins: 1, losses: 0 });
    expect(ridingAmount(all)).toBe(name === 'open' ? 150 : 0);
    // never more or less than what the bets really made (an open ladder's 150 is not made yet, nor lost)
    expect(total).toBe(name === 'open' ? real([...two(), ...ladder]) - 150 : real([...two(), ...ladder]));
  });
  it('the split that rides is marked and not banked; a won first rung waits with what it paid', () => {
    const all = withLadderWins([...two(), rung(1, { stake: 150, result: 'won' })]);
    expect(all[1]!.toLadder).toEqual({ amount: 150, ladder: 'L' });
    expect(canBank(all[0]!)).toBe(true);
    expect(canBank(all[1]!)).toBe(false);
    expect(chainSummary(all.slice(2))).toMatchObject({ outcome: 'open', banked: 300 });
    expect(ladderProgress(withLadderWins([...two(), ...at600()]).slice(2)).amount).toBe(600);
    expect(summarize(all)).toMatchObject({ netProfit: 50, totalWagered: 100 });
  });
  it('the ladder record: one lost at 0, one taken at +600', () => {
    expect(ladderReport(withLadderWins([...two(), ...lost()]).slice(2))).toMatchObject({ netProfit: 0 });
    expect(ladderReport(withLadderWins([...two(), ...at600()]).slice(2))).toMatchObject({ netProfit: 600 });
  });
  it('until it is started, or once deleted, the dutch shows its full +200; a win gone gives the ladder back its stake', () => {
    const plain = two();
    expect(withLadderWins(plain)).toBe(plain);
    expect(dutchSummary(plain).profit).toBe(200);
    const gone = withLadderWins([...two([{}, { result: 'lost' }]), ...lost()]);
    expect(chainSummary(gone.slice(2)).profit).toBe(-150);
    expect(summarize(gone).netProfit).toBe(real(gone));
  });
  it('the ladder row names the dutch, with a warning once its win is gone', () => {
    const at = (bets: Bet[]) => dutchOrigin(bets.slice(2), bets, {});
    expect(at([...two(), ...open()])).toMatchObject({ dutch: 'D', warning: null });
    expect(at([...two([{}, { result: 'lost' }]), ...open()])!.warning).toMatch(/no second win/);
    expect(at([...two([{}, { result: 'pending' }]), ...open()])!.warning).toMatch(/pending/);
    expect(dutchOrigin(open(), open(), {})).toBeNull();
  });
});

describe('another amount than the extra', () => {
  it('less: the rest goes back to the dutch', () => {
    const all = withLadderWins([...two(), ...lost(100)]);
    expect(dutchSummary(all.slice(0, 2)).profit).toBe(100);
    expect(chainSummary(all.slice(2)).profit).toBe(0);
    expect(summarize(all)).toMatchObject({ netProfit: 100, totalWagered: 100 });
  });
  it('more: the part above is his own money, wagered and lost', () => {
    const all = withLadderWins([...two(), ...lost(200)]);
    expect(dutchSummary(all.slice(0, 2)).profit).toBe(50);
    expect(chainSummary(all.slice(2)).profit).toBe(-50);
    expect(summarize(all)).toMatchObject({ netProfit: 0, totalWagered: 150 });
  });
  it('three winners: the ladder takes the biggest first', () => {
    const d = dutchBets('D', [2, 3, 4].map((odds) => ({ stake: 10, odds, result: 'won' as const })));
    const all = withLadderWins([...d, ...lost(50)]);
    expect(all.slice(0, 3).map((b) => b.toLadder?.amount)).toEqual([undefined, 10, 40]);
    expect(movedText(all.slice(0, 3))).toMatchObject({ text: "Second and third splits' wins went to a ladder", amount: 50 });
    expect(summarize(all).netProfit).toBe(real(all));
  });
  it('other money than the win moves nothing', () => {
    const bets = [...two(), rung(1, { stake: 150, money: 'hypothetical', result: 'lost' })];
    expect(withLadderWins(bets)).toEqual(bets);
  });
});

const TODAY = '2026-11-25';
const mission: Mission = { id: 'm', book: 'Bet365', counts: 'real', task: 't', targetKind: 'stake', target: 100, sport: '', minOdds: null, betType: null, noCashOut: false, minStake: null, minLegs: null, minLegOdds: null, situation: '', market: '', game: '', gameDate: '', startDate: '2026-11-01', endDate: '2026-11-30', rewardAmount: 1, rewardMoney: 'real', added: [], removed: [], claimEntryId: null, createdAt: 'x', updatedAt: 'x' } as unknown as Mission;

/** Every total of the app, as one net figure each. */
const nets = (bets: Bet[]): Record<string, number> => ({
  summary: summarize(bets).netProfit,
  curve: cumulativeProfit(bets).at(-1)?.cumulative ?? 0,
  ...Object.fromEntries(DIMENSIONS.map((d) => [d, breakdown(bets, d).filter((r) => !r.parent).reduce((s, r) => s + r.profit, 0)])),
  calendar: calendarMonth(bets, '2026-11', TODAY).net ?? 0,
  days: tableDays(bets).reduce((s, d) => s + d.nets.reduce((t, n) => t + n.value, 0), 0),
  headline: headline(bets, 'real', false)[0]!.summary.netProfit,
  selection: selectionTotals(groupRows(bets)).settledProfit,
});

describe('dutch plus ladder is what the bets really made, in every total', () => {
  it.each([['lost', lost()], ['taken', at600()], ['less', lost(90)], ['more', at600(400)], ['more, lost', lost(400)]] as [string, Bet[]][])('%s', (_n, ladder) => {
    const raw = [...two(), ...ladder, bet({ result: 'lost', stake: 20 })];
    const want = real(raw);
    for (const [name, net] of Object.entries(nets(withLadderWins(raw)))) expect(net, name).toBeCloseTo(want, 2);
  });
  it('also when a filter leaves only one of the two: the sum of the parts is the whole', () => {
    const all = withLadderWins([...two(), ...at600()]);
    const [a, b] = [nets(all.slice(0, 2)), nets(all.slice(2))];
    for (const k of Object.keys(a)) expect([a[k], b[k]], k).toEqual([50, 600]);
  });
  it('the lost ladder is no loss of the record (BT-251) and the dutch one win, in the groups too', () => {
    const all = withLadderWins([...two(), ...lost()]);
    const rows = breakdown(all, 'book');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ wins: 1, losses: 0, profit: 50, wagered: 100 });
    expect(headline(all, 'real', false)[0]!.summary).toMatchObject({ wins: 1, losses: 0 });
  });
  it('a double win stays a win even when what it keeps is under its stake', () => {
    // 200 in, pays 150 and 150: without the extra, -50
    const all = withLadderWins([...two([{ stake: 50, odds: 3 }, { stake: 150, odds: 1 }]), ...lost()]);
    expect(dutchSummary(all.slice(0, 2))).toMatchObject({ profit: -50, outcome: 'won' });
    expect(summarize(all)).toMatchObject({ wins: 1, losses: 0, netProfit: real(all) });
  });
  it('dutch figures, injuries and overtime follow', () => {
    const raw = [...two([{ label: 'injury' }, { label: 'injury' }]), ...lost().map((b) => ({ ...b, label: 'injury' }))];
    const all = withLadderWins(raw);
    expect(injuryTally(all).cost).toBe(real(raw));
    expect(dutchStats(all)).toMatchObject({ profit: 50, wagered: 100, wins: 1, losses: 0 });
    const ot = raw.map((b) => ({ ...b, overtime: b.result === 'lost' ? ('lost' as const) : ('won' as const) }));
    expect(overtimeSummary(withLadderWins(ot)).net).toBe(real(raw));
  });
  it("a game's bets, the cards and the day's cards", () => {
    const all = withLadderWins([...two(), ...at600()]);
    const games = dayGames(groupRows(all));
    expect(games.length).toBe(2);
    const cards = dayCards('2026-11-20', { bets: unmarked(all), names: new Map(), dutchNotes: {}, labelTones: {} } as unknown as Parameters<typeof dayCards>[1]).cards;
    expect(cards.map((c) => c.net)).toEqual([50]);
    const ladder = dayCards('2026-11-21', { bets: unmarked(all), names: new Map(), dutchNotes: {}, labelTones: {} } as unknown as Parameters<typeof dayCards>[1]).cards;
    expect(ladder.map((c) => c.net)).toEqual([600]);
    expect(betCards(groupRows(all), { unitsView: false, names: new Map(), dutchNotes: {}, all })).toHaveLength(2);
  });
  it('the units view moves the same money', () => {
    const all = withLadderWins([...two(), ...lost()].map((b) => ({ ...b, unitSize: 50 })));
    expect(summarizeUnits(all)).toMatchObject({ netProfit: 1, totalWagered: 2 });
  });
  it('a mission counts the stake once; the bankroll is the real money, marked or not', () => {
    const raw = [...two(), ...lost()];
    const all = withLadderWins(raw);
    expect(missionProgress(mission, all, TODAY).value).toBe(100);
    expect(missionProgress(mission, raw, TODAY).value).toBe(250);
    expect(bankroll([], all, TODAY)).toEqual(bankroll([], raw, TODAY));
    expect(bankroll([], withLadderWins([...two(), ...at600()]), TODAY)).toEqual(bankroll([], [...two(), ...at600()].map((b, i) => ({ ...b, id: withLadderWins([...two(), ...at600()])[i]!.id })), TODAY));
  });
  it('the marks are never saved: not in the export, and a list marked twice is the same', () => {
    const raw = [...two(), ...lost()];
    const all = withLadderWins(raw);
    expect(withLadderWins(all)).toEqual(all);
    expect(unmarked(all)).toEqual(raw);
    expect(JSON.stringify(buildExport(all, 'x', 't'))).toBe(JSON.stringify(buildExport(raw, 'x', 't')));
    expect(toCSV(all)).toBe(toCSV(raw));
  });
});

it('with no such ladder every total is exactly what it was: the list itself comes back', () => {
  const mixed = [
    ...two(),
    ...dutchBets('E', [{ result: 'won', rolloverId: 'R', banked: true }, { result: 'lost' }]),
    bet({ rolloverId: 'R', stake: 200, odds: 1.5, result: 'won' }),
    bet({ rolloverId: 'P', ladder: { ...goal, taken: true }, result: 'won', source: { kind: 'pp-win', batch: 'b', ticket: 't' } }),
    bet({ rolloverId: 'Q', ladder: goal, result: 'lost' }),
    bet({ money: 'bonus', result: 'won' }),
    bet({ money: 'hypothetical', result: 'half-lost' }),
    bet({ result: 'cash-out', cashout: 130 }),
    // a ladder whose dutch is gone
    rung(9, { rolloverId: 'G', result: 'lost', source: { kind: 'dutch-win', dutch: 'gone' } }),
  ];
  expect(withLadderWins(mixed)).toBe(mixed);
  // the figures themselves, worked out by hand from the bets alone (real money: bonus winnings count)
  const realOnes = mixed.filter((b) => b.money !== 'hypothetical');
  expect(summarize(realOnes).netProfit).toBe(200 + (100 - 100) + 100 + 100 - 100 + 100 + 30 - 100);
  expect(summarize(realOnes).totalWagered).toBe(100 + 200 + 100 + 100 + 100 + 100);
  // the dutch, the dutch with its shot, the bonus bet; the ladders are in no record (BT-251)
  expect(summarize(realOnes)).toMatchObject({ wins: 3, losses: 0 });
});

describe('the list of ready wins', () => {
  const batch = (over: Record<string, unknown> = {}): PPBatch => {
    const v = validateBatch({ name: 'Batch 18/12', placedDate: '2026-11-22', book: 'Bet365', stake: 0.5, money: 'real', legs: [{ id: 'a', selection: 'A', odds: 40, tier: 'mm', result: 'won' }, { id: 'b', selection: 'B', odds: 50, tier: 'shot', result: 'won' }], tickets: [{ id: 't7', number: 7, legIds: ['a', 'b'], placed: true, stake: 0.5 }, { id: 't8', number: 8, legIds: ['a', 'b'], placed: false, stake: 0.5 }], ...over });
    if (!v.ok) throw new Error(v.error);
    return { ...v.value, id: 'b1', createdAt: 'x', updatedAt: 'x' };
  };
  const list = (bets: Bet[], batches: PPBatch[], dismissed: string[] = []) => readyWins([...dutchWins(bets), ...ppWins(batches)], bets, dismissed);

  it('PPs and dutches, newest first, with what they paid', () => {
    const r = list(two(), [batch()]);
    expect(r.map((w) => [w.key, w.amount, w.date])).toEqual([['pp:b1:t7', 1000, '2026-11-22'], ['dutch:D', 150, '2026-11-20']]);
    expect(r[0]!.name).toBe('PP 7, Batch 18/12');
  });
  it('a dutch is named as its row names it, whatever order the bets come in', () => {
    const all = [...open(), ...two()];
    for (const bets of [all, [...all].reverse()]) {
      expect(dutchWins(bets.filter((b) => b.dutchId))[0]!.name).toBe('Sel 1 or 2');
      expect(dutchOrigin(open(), bets, {})!.name).toBe('Sel 1 or 2');
      expect(winInfo({ kind: 'dutch-win', dutch: 'D' }, { bets, batches: [], notes: {} })!.name).toBe('Sel 1 or 2');
    }
  });
  it('a ladder started, or a dismissal, takes its line away; deleting the ladder brings it back', () => {
    expect(list([...two(), ...open()], []).length).toBe(0);
    expect(dutchLadders([...two(), ...open()]).get('D')).toBe('L');
    expect(list(two(), []).length).toBe(1);
    expect(list(two(), [batch()], ['dutch:D', 'pp:b1:t7'])).toEqual([]);
    const pp = rung(1, { source: { kind: 'pp-win', batch: 'b1', ticket: 't7' } });
    expect(list([pp], [batch()])).toEqual([]);
  });
  it('a result changed so the win is gone takes it away', () => {
    expect(list(two([{}, { result: 'lost' }]), [batch({ legs: [{ id: 'a', selection: 'A', odds: 40, tier: 'mm', result: 'lost' }, { id: 'b', selection: 'B', odds: 50, tier: 'shot', result: 'won' }] })])).toEqual([]);
  });
  it('hypothetical wins are in it, as hypothetical', () => {
    expect(list(two([{ money: 'hypothetical' }, { money: 'hypothetical' }]), [batch({ money: 'hypothetical' })]).map((w) => w.from.prefill.money)).toEqual(['hypothetical', 'hypothetical']);
  });
  it('every win there already counts as old: one not placed, one in a rollover', () => {
    expect(pastWins([...two([{ rolloverId: 'R' }]), bet({ result: 'won' })], [batch()]).sort()).toEqual(['dutch:D', 'pp:b1:t7', 'pp:b1:t8']);
  });
  it('keys', () => {
    expect(winKey({ kind: 'pp-win', batch: 'b1', ticket: 't7' })).toBe('pp:b1:t7');
    expect(['dutch:D', 'pp:b1:t7'].every(isWinKey)).toBe(true);
    for (const bad of ['dutch:', 'pp:b1', 'x:y', "dutch:a'b", 3, null]) expect(isWinKey(bad), String(bad)).toBe(false);
  });
});
