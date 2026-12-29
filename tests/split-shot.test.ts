// A banked shot split in half: two shots at the same odds, every total unchanged, and back.
import { describe, expect, it } from 'vitest';
import { countBets } from '@/lib/dutch';
import { withLadderWins } from '@/lib/ladderMoney';
import { dutchWins } from '@/lib/ladderReady';
import { missionProgress, type Mission } from '@/lib/missions';
import { bankedItems } from '@/lib/rollover';
import { partOf, planJoin, planSplit, readSplitFrom, splitOffered, splitOriginal, type SwapPlan } from '@/lib/splitShot';
import { summarize } from '@/lib/stats';
import { groupRows, rowKey } from '@/lib/dutch';
import { dayGroups } from '@/lib/table';
import type { Bet } from '@/lib/types';
import { validateBet } from '@/lib/validate';
import { bet, dutchBets, leg } from './helpers';

const run = (all: Bet[], p: SwapPlan): Bet[] => {
  if (!p.ok) throw new Error(p.error);
  const out = new Set([...p.put.map((b) => b.id), ...p.gone]);
  return [...all.filter((b) => !out.has(b.id)), ...p.put];
};
const money = (bets: Bet[]) => {
  const s = summarize(withLadderWins(bets));
  return [s.netProfit, s.totalWagered, s.pendingAmount, s.settledStake];
};
const shot = (over: Partial<Bet> = {}) => bet({ money: 'hypothetical', unitSize: 1000, stake: 2000, odds: 1.7, result: 'won', rolloverId: 'r', banked: true, ...over });
const byId = (bs: Bet[]) => [...bs].sort((a, b) => a.id.localeCompare(b.id));

describe('split a banked shot', () => {
  it("the owner's: 3.400 @ 1.70 becomes two of 1.700 @ 1.70, two bets, no total moved, and joins back", () => {
    const all = [shot(), bet({ stake: 50, result: 'lost' })];
    const now = run(all, planSplit('r', all));
    const items = bankedItems(now);
    expect(items.map((i) => [i.amount, i.odds, i.needs, i.legs])).toEqual([[1700, 1.7, 1.06, 1], [1700, 1.7, 1.06, 1]]);
    expect(items.map((i) => partOf(now.filter((b) => b.rolloverId === i.rolloverId), now)).map((p) => `${p!.at}/${p!.of}`)).toEqual(['1/2', '2/2']);
    expect(money(now)).toEqual(money(all));
    expect([countBets(all).count, countBets(now).count]).toEqual([2, 3]);
    expect(splitOriginal('r', now)).toMatchObject({ stake: 2000, odds: 1.7, paid: 3400 });
    expect(new Set(now.flatMap((b) => b.legs.map((l) => l.id))).size).toBe(3);
    expect(byId(run(now, planJoin('r', now)))).toEqual(byId(all));
  });

  it('is offered from 2u started on, never on a ladder, a bonus or a closed shot', () => {
    const offered = (over: Partial<Bet>) => splitOffered('r', [shot(over)], null);
    expect(offered({})).toBe(true);
    expect(offered({ stake: 1000, odds: 1.77 })).toBe(false);
    expect(offered({ unitSize: null })).toBe(false);
    expect(offered({ banked: false })).toBe(false);
    expect(offered({ money: 'bonus' })).toBe(false);
    expect(offered({ banked: false, ladder: { goalRungs: null, goalAmount: null, taken: false } })).toBe(false);
  });

  it('a dutch is halved whole, the lost side too: each half keeps the odds and counts as one bet', () => {
    const d = dutchBets('d', [{ stake: 1000, odds: 3.4, result: 'won', rolloverId: 'r', banked: true, unitSize: 1000 }, { stake: 1000, odds: 3.4, result: 'lost', unitSize: 1000 }]);
    const now = run(d, planSplit('r', d));
    expect(bankedItems(now).map((i) => [i.amount, i.odds])).toEqual([[1700, 1.7], [1700, 1.7]]);
    expect(money(now)).toEqual(money(d));
    expect([countBets(d).count, countBets(now).count]).toEqual([1, 2]);
    expect(splitOriginal('r', now)).toMatchObject({ stake: 2000, paid: 3400 });
    const [day] = dayGroups(groupRows(now));
    expect(day!.count).toBe(2);
    expect(day!.rows.map((r) => r.kind)).toEqual(['dutch', 'rollover', 'dutch', 'rollover']);
    expect(rowKey(day!.rows[1]!)).toBe('rollover:r');
    expect(byId(run(now, planJoin('r', now)))).toEqual(byId(d));
  });

  it('a double win with one side on a ladder: the ladder keeps all of its money', () => {
    const d = dutchBets('d', [{ stake: 1000, odds: 2.1, result: 'won', rolloverId: 'r', banked: true, unitSize: 1000 }, { stake: 1000, odds: 2.4, result: 'won', unitSize: 1000 }]);
    const rung = bet({ stake: 2400, odds: 2, rolloverId: 'l', ladder: { goalRungs: null, goalAmount: null, taken: false }, source: { kind: 'dutch-win', dutch: 'd' }, createdAt: '2026-11-21T12:00:00.000Z' });
    const all = [...d, rung];
    const now = run(all, planSplit('r', all));
    const marked = withLadderWins(now);
    expect(marked.find((b) => b.id === rung.id)!.fromWin).toBe(2400);
    expect(marked.reduce((t, b) => t + (b.toLadder?.amount ?? 0), 0)).toBe(2400);
    expect(money(now)).toEqual(money(all));
    // closed, neither half offers that money for another ladder
    const closed = withLadderWins(now.map((b) => (b.ladder ? b : { ...b, rolloverId: null, banked: false })));
    expect(dutchWins(closed)).toEqual([]);
  });

  it('refuses while the two sides are banked apart, or one is still pending', () => {
    const two = dutchBets('d', [{ stake: 1000, result: 'won', rolloverId: 'r', banked: true }, { stake: 1000, result: 'won', rolloverId: 'q', banked: true }]);
    expect(planSplit('r', two)).toMatchObject({ ok: false });
    expect(planSplit('r', two.map((b) => (b.rolloverId === 'q' ? { ...b, rolloverId: null, banked: false, result: 'pending' as const } : b)))).toMatchObject({ ok: false });
  });

  it('several legs, a double dutch leg and odd cents: same odds and money to the cent', () => {
    let changed = 0;
    for (const [stake, odds] of [[2000.01, 1.333], [333.33, 1.17], [2000.55, 1.4567], [77.77, 1.219]] as const) {
      const paid = Math.round(stake * odds * 100) / 100;
      const first = shot({ stake, odds, banked: false });
      const d = dutchBets('leg', [{ stake: Math.round(paid * 60) / 100, odds: 1.9, result: 'won' }, { stake: Math.round((paid - Math.round(paid * 60) / 100) * 100) / 100, odds: 2.3, result: 'won' }]).map((b) => ({ ...b, money: 'hypothetical' as const, rolloverId: 'r', banked: true, createdAt: `2026-11-22T${b.createdAt.slice(11)}` }));
      for (const all of [[first, ...d], [first, shot({ stake: paid, odds: 1.21, createdAt: '2026-11-21T12:00:00.000Z' })]]) {
        const now = run(all, planSplit('r', all));
        const [a, b] = bankedItems(now);
        expect(Math.round((a!.amount + b!.amount) * 100)).toBe(Math.round(bankedItems(all)[0]!.amount * 100));
        expect(a!.odds).toBeCloseTo(bankedItems(all)[0]!.odds, 2);
        expect(money(now)).toEqual(money(all));
        expect(byId(run(now, planJoin('r', now)))).toEqual(byId(all));
        changed++;
      }
    }
    expect(changed).toBe(8);
  });

  it('a half can be split again, and joins only while no part has moved on', () => {
    const all = [shot({ stake: 4000 })];
    const two = run(all, planSplit('r', all));
    const three = run(two, planSplit('r', two));
    expect(three.map((b) => b.stake).sort()).toEqual([1000, 1000, 2000]);
    expect(three.map((b) => partOf([b], three)!.of)).toEqual([3, 3, 3]);
    expect(run(three, planJoin('r', three))).toEqual(all);
    const half = two[1]!;
    const moved = [two[0]!, half, bet({ stake: 3400, rolloverId: half.rolloverId, money: 'hypothetical', createdAt: '2026-11-21T12:00:00.000Z' })];
    expect(planJoin('r', moved)).toMatchObject({ ok: false });
    expect(planJoin('r', [two[0]!, { ...half, banked: false, rolloverId: null }])).toMatchObject({ ok: false });
    expect(partOf([two[0]!], [two[0]!])).toBeNull();
  });

  it('copies the label and notes to the new half; different ones stop the join', () => {
    const note = { dutchId: 'r', label: 'big one', preAnalysis: 'x', liveAnalysis: '', postAnalysis: '' };
    const all = [shot()];
    const p = planSplit('r', all, { r: note });
    if (!p.ok) throw new Error(p.error);
    const [copy] = p.notes;
    expect(copy).toMatchObject({ label: 'big one' });
    const now = run(all, p);
    expect(planJoin('r', now, { r: note, [copy!.dutchId]: copy! })).toMatchObject({ ok: true, notesGone: [copy!.dutchId] });
    expect(planJoin('r', now, { r: note, [copy!.dutchId]: { ...copy!, label: 'other' } })).toMatchObject({ ok: false });
  });

  it('a mission still sees one bet, taken off or put on by hand as before', () => {
    const all = [shot({ money: 'real' })];
    const now = run(all, planSplit('r', all));
    const m = { book: 'Bet365', counts: 'real', targetKind: 'bets', target: 5, sport: '', minOdds: null, betType: null, startDate: '2026-11-01', endDate: '2026-12-01', added: [], removed: [], claimEntryId: null } as unknown as Mission;
    expect(missionProgress(m, now, '2026-11-20').value).toBe(1);
    expect(missionProgress({ ...m, targetKind: 'stake' }, now, '2026-11-20').value).toBe(2000);
    expect(missionProgress({ ...m, removed: [all[0]!.id] }, now, '2026-11-20').value).toBe(0);
  });

  it('the mark survives a save, and an unreadable one is dropped', () => {
    const now = run([shot()], planSplit('r', [shot({ legs: [leg()] })]));
    const v = validateBet(now.at(-1));
    expect(v.ok && v.value.splitFrom).toMatchObject({ id: 'r', n: 2 });
    expect(readSplitFrom('{')).toBeNull();
  });
});
