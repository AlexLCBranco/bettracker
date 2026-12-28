// BT-267: the whole bet's part of the game comes from its legs.
import { describe, expect, it } from 'vitest';
import { breakdown, partBySport } from '@/lib/analytics';
import { copyInto } from '@/lib/copyBet';
import { emptyLeg, formFromBet, formOnlyLive, formToBet, legChanged, newForm, withPartOnLegs, withTextEnding, withType, type BetForm, type LegForm } from '@/lib/form';
import { applyGroups } from '@/lib/groupFilter';
import { withNewLegs } from '@/lib/ladderLegs';
import { overtimeOfLegs } from '@/lib/overtime';
import { findOldBets, fixPatch, offTheirLegs, partOfLegs } from '@/lib/part';
import type { Bet } from '@/lib/types';
import { bet, leg } from './helpers';

const row = (selection: string, over: Partial<LegForm> = {}): LegForm => ({ ...emptyLeg('NBA'), selection, odds: '1.5', ...over });
const blank = newForm({ book: 'b', sport: 'NBA', situation: 'pregame', type: 'combination' });
const form = (...legs: LegForm[]): BetForm => ({ ...blank, stake: '10', odds: '3', legs });
const saved = (f: BetForm) => {
  const v = formToBet(f);
  if (!v.ok) throw new Error(v.error);
  return v.value;
};
const parts = (b: { part?: string; legs: { part?: string }[] }) => [b.part, b.legs.map((l) => l.part)];

describe('BT-267: the rule', () => {
  it('the same part, different parts, one leg, and a change of one leg', () => {
    expect(partOfLegs([{ part: '4q' }, { part: '4q' }])).toEqual({ part: '4q', timeLeft: '', mixed: '' });
    expect(partOfLegs([{ part: '4q' }, {}, { part: '4q' }])).toEqual({ part: 'full', timeLeft: '', mixed: '4Q · Full game' });
    expect(partOfLegs([{ part: 'more', timeLeft: 'HT' }, { part: 'more', timeLeft: 'HT' }]).timeLeft).toBe('HT');
    expect(partOfLegs([{ part: 'more', timeLeft: 'HT' }, { part: 'more' }])).toEqual({ part: 'more', timeLeft: '', mixed: '' });
    const f = form(row('a', { part: '4q' }), row('b', { part: '4q' }));
    expect(parts(saved(f))).toEqual(['4q', ['4q', '4q']]);
    expect(parts(saved({ ...f, legs: legChanged(f.legs, 1, { part: 'full' }) }))).toEqual(['full', ['4q', 'full']]);
  });
  it('one leg typed is a Solo on that leg’s part, with what he had and its overtime', () => {
    expect(saved(form(row('Shai 12 pts', { part: '4q', had: '14', overtime: 'decided' }), emptyLeg('NBA')))).toMatchObject({ type: 'solo', part: '4q', had: 14, overtime: 'decided', legs: [{ part: '4q', had: 14 }] });
  });
  it('a part said of the whole goes on its legs: an ending in the text, a quick-added line, a bet saved before, a Solo made a combination', () => {
    expect(parts(saved({ ...form(row('a'), row('b', { part: '1h' })), betText: 'mine @2h' }))).toEqual(['full', ['2h', '1h']]);
    expect(withTextEnding({ ...form(row('a'), row('b')), betText: 'mine @2h' })).toMatchObject({ betText: 'mine', part: 'full', legs: [{ part: '2h' }, { part: '2h' }] });
    expect(parts(saved({ ...form(row('a'), row('b')), part: '2h' }))).toEqual(['2h', ['2h', '2h']]);
    const old = bet({ type: 'combination', part: '2h', legs: [leg({ selection: 'a' }), leg({ selection: 'b' })] });
    const opened = withPartOnLegs(formFromBet(old));
    expect(opened.legs.map((l) => l.part)).toEqual(['2h', '2h']);
    // put back by hand, it stays there
    expect(saved({ ...opened, legs: opened.legs.map((l) => ({ ...l, part: 'full' as const })) }).part).toBe('full');
    expect(copyInto({ ...blank, legs: [emptyLeg('NBA')] }, { kind: 'pending', bet: old }, { ...blank, legs: [emptyLeg('NBA')] }, blank, 'NBA', 10).form).toMatchObject({ part: 'full', legs: [{ part: '2h' }, { part: '2h' }] });
    const solo: BetForm = { ...blank, type: 'solo', selection: 'a', part: '4q', copied: 'bet:1' };
    const combo = withType(solo, 'combination', 'NBA', true);
    expect([combo.part, combo.legs[0]!.part]).toEqual(['full', '4q']);
    expect(withType(combo, 'solo', 'NBA', true).part).toBe('4q');
  });
  it('live follows the legs, not a part left on the bet', () => {
    expect(formOnlyLive(form(row('a', { part: '4q' }), row('b')))).toBe(true);
    expect(formOnlyLive({ ...form(row('a'), row('b')), part: 'full' })).toBe(false);
  });
  it('no legs: the bet’s own, as before', () => {
    expect(saved({ ...blank, stake: '10', odds: '3', betText: 'a + b', part: '2h' })).toMatchObject({ part: '2h', legs: [] });
  });
  it('a leg added on a ladder: the rung is on a part when every leg is', () => {
    const rung = bet({ part: '4q', legs: [leg({ selection: 'a', part: '4q' })] });
    expect(withNewLegs(rung, [{ selection: 'b', odds: 2, part: '4q' }]).part).toBe('4q');
    expect(withNewLegs(rung, [{ selection: 'b', odds: 2 }]).part).toBe('full');
  });
  it('the overtime of the legs, in words', () => {
    expect(overtimeOfLegs([{ overtime: 'won' }, { overtime: 'won' }])).toBe('OT won it');
    expect(overtimeOfLegs([{ overtime: 'lost' }, {}])).toBe('Mixed: OT lost it · No OT');
    expect(saved({ ...form(row('a', { overtime: 'won' }), row('b')), overtime: 'decided' }).overtime).toBeNull();
    expect(saved({ ...form(row('a'), row('b')), overtime: 'decided' }).overtime).toBe('decided');
  });
});

describe('BT-267: Analytics', () => {
  const combo = (over: Partial<Bet>, ...on: [Bet['part'], Bet['result'], number | null][]) => bet({ type: 'combination', stake: 10, odds: 4, legs: on.map(([part, result, odds], i) => leg({ sport: 'NBA', selection: `l${i}`, part, result, odds })), ...over });
  const same = combo({ part: '4q', result: 'won' }, ['4q', 'won', 2], ['4q', 'won', 2]);
  const mixed = combo({ part: 'full', result: 'lost' }, ['4q', 'won', 2], ['full', 'lost', 1.5], ['4q', 'pending', null]);
  const solo = bet({ stake: 10, odds: 2, result: 'lost', legs: [leg({ sport: 'NBA' })] });

  it('a mixed bet: each leg under its own part, the bet and its money under none', () => {
    const rows = breakdown([same, mixed, solo], 'part');
    expect(rows.map((r) => [r.label, r.bets, r.wins, r.losses, r.wagered, r.profit])).toEqual([
      ['Full game', 2, 0, 2, 10, -10],
      // the leg nobody marked is neither won nor lost
      ['4Q', 3, 2, 0, 10, 30],
    ]);
    const [nba] = partBySport([same, mixed, solo]);
    expect(nba!.total).toMatchObject({ bets: 3, wins: 1, losses: 2, wagered: 30, profit: 10 });
  });
  it('a click on a row opens it; a bet whose legs agree counts as it did', () => {
    const on = (key: string) => applyGroups([same, mixed, solo], [{ kind: 'part', key }]).map((b) => b.id);
    expect(on('4q')).toEqual([same.id, mixed.id]);
    expect(on('full')).toEqual([mixed.id, solo.id]);
    expect(breakdown([same], 'part')).toMatchObject([{ key: '4q', bets: 1, wins: 1, wagered: 10, profit: 30 }]);
  });
});

describe('BT-267: "Fix old bets"', () => {
  const two = (part: Bet['part'], a: Bet['part'], b: Bet['part'], over: Partial<Bet> = {}) => bet({ type: 'combination', part, legs: [leg({ selection: 'a', part: a }), leg({ selection: 'b', part: b })], ...over });
  it('lists the bets on a part none of their legs is on, with what the legs say', () => {
    const bets = [two('2h', '4q', '4q'), two('2h', 'full', 'full'), two('ot', '4q', '1h'), two('4q', '4q', 'full'), two('full', '4q', '1h'), two('full', 'full', 'full'), bet({ part: '2h' })];
    const list = offTheirLegs(bets);
    expect(list.map((f) => [f.bet.id, f.part, f.mixed])).toEqual([[bets[0]!.id, '4q', undefined], [bets[1]!.id, 'full', undefined], [bets[2]!.id, 'full', '4Q · 1H']]);
    // done once: none is left
    expect(offTheirLegs(list.map((f) => ({ ...f.bet, part: f.part })))).toEqual([]);
  });
  it('a part read in the text goes on the legs too, so it is not listed again', () => {
    const b = two('full', 'full', 'full', { betText: '', legs: [leg({ selection: 'Shai 12 2h', part: 'full' }), leg({ selection: 'Jokic 5 ast', part: 'full' })] });
    const [f] = findOldBets([b]);
    const patch = fixPatch<Bet['legs'][number]>(f!);
    expect([patch.part, patch.legs!.map((l) => l.part)]).toEqual(['full', ['2h', 'full']]);
    const after = { ...b, ...patch } as Bet;
    expect([findOldBets([after]), offTheirLegs([after])]).toEqual([[], []]);
    expect(fixPatch({ ...f!, bet: bet({}) })).toEqual({ part: '2h', timeLeft: '' });
  });
});
