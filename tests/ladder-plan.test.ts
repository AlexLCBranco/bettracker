// Planned picks of a ladder: kept with it, counted nowhere, read back clean.
import { describe, expect, it } from 'vitest';
import { goalBars } from '@/lib/ladderBars';
import { withLeg, withNewLegs } from '@/lib/ladderLegs';
import { MAX_PLANNED, placedText, plannedOf, planOutlook, readPlanned, splitPlan, withPlanned } from '@/lib/ladderPlan';
import { pickForm } from '@/lib/planForm';
import { chainSummary, ladderProgress } from '@/lib/rollover';
import { validateBet } from '@/lib/validate';
import type { Bet, Ladder, PlannedPick } from '@/lib/types';
import { bet } from './helpers';

const L: Ladder = { goalRungs: null, goalAmount: 1000, taken: false };
const pick = (selection: string, odds: number | null = 1.82, date = ''): PlannedPick => ({ id: selection, selection, odds, date });
const chain = (planned: PlannedPick[], ...over: Partial<Bet>[]) =>
  over.map((o, i) => bet({ rolloverId: 'l', ladder: withPlanned(L, planned), stake: 100, odds: 2, createdAt: `2026-11-20T12:00:00.00${i}Z`, ...o }));

describe('planned picks', () => {
  it('count nowhere', () => {
    const plain = chain([], { result: 'won' }, { stake: 200 });
    const planned = chain([pick('Pacers ML')], { result: 'won' }, { stake: 200 });
    const figures = (c: Bet[]) => {
      const { bets: _b, rungs: _r, ...s } = chainSummary(c);
      const { goal: _g, ...p } = ladderProgress(c);
      void [_b, _r, _g];
      return { s, p, bars: goalBars(c) };
    };
    expect(figures(planned)).toEqual(figures(plain));
  });

  it('listed by game day, those without one last', () => {
    expect(plannedOf(chain([pick('c'), pick('b', null, '2026-12-22'), pick('a', 2, '2026-12-20')], {})).map((p) => p.id)).toEqual(['a', 'b', 'c']);
    expect(plannedOf([bet()])).toEqual([]);
  });

  it('what it would all pay, playing or waiting; nothing when an odds is missing or the ladder is over', () => {
    expect(planOutlook(chain([pick('a', 1.5), pick('b', 2)], {}))).toEqual({ odds: 6, amount: 600, money: 'real' });
    expect(planOutlook(chain([pick('a', 1.5)], { result: 'won' }))).toEqual({ odds: 3, amount: 300, money: 'real' });
    expect(planOutlook(chain([pick('a', null)], {}))).toBeNull();
    expect(planOutlook(chain([pick('a')], { result: 'lost' }))).toBeNull();
    expect(planOutlook(chain([], {}))).toBeNull();
  });

  it('saved with the ladder; what does not read is dropped, and an empty plan leaves no field', () => {
    const v = validateBet({ ...chain([], {})[0], ladder: { ...L, planned: [pick('ok', null, '2026-12-20'), { id: 'x', selection: ' ' }, { id: 'y', selection: 'bad', odds: 0.5, date: '20/12' }, null] } });
    expect(v.ok && v.value.ladder).toEqual({ ...L, planned: [pick('ok', null, '2026-12-20'), { id: 'y', selection: 'bad', odds: null, date: '' }] });
    const none = validateBet({ ...chain([], {})[0], ladder: { ...L, planned: [] } });
    expect(none.ok && none.value.ladder).toEqual(L);
    expect(readPlanned('x')).toEqual([]);
    expect(readPlanned(Array.from({ length: 50 }, (_, i) => pick(`p${i}`)))).toHaveLength(MAX_PLANNED);
  });

  it('placed as a leg: the rung lasts until the last game day, never an earlier one', () => {
    const rung = chain([], { gameDate: '2026-12-19' })[0]!;
    expect(withLeg(rung, { selection: 'Pacers ML', odds: 1.82, date: '2026-12-20' })).toMatchObject({ gameDate: '2026-12-20', odds: 3.64 });
    expect(withLeg(rung, { selection: 'x', odds: 2, date: '2026-12-18' }).gameDate).toBe('2026-12-19');
    expect(withLeg(rung, { selection: 'x', odds: 2 }).gameDate).toBe('2026-12-19');
  });
});

describe('place all (BT-141)', () => {
  const plan = [pick('a', 1.5, '2026-12-22'), pick('later', null), pick('b', 1.3333, '2026-12-21')];

  it('a pick with no odds yet stays planned, and the notice says so', () => {
    const { ready, waiting } = splitPlan(plan);
    expect([ready.map((p) => p.id), waiting.map((p) => p.id)]).toEqual([['a', 'b'], ['later']]);
    expect(placedText(2, waiting)).toBe('Placed 2. Still planned: later, no odds yet');
    expect(placedText(2, [pick('x', null), pick('y', null)])).toBe('Placed 2. Still planned: x and y, no odds yet');
    expect(placedText(3, [])).toBe('Placed 3.');
  });

  it('rung playing: all are legs of it, one stake, priced as the outlook says', () => {
    const picks = [pick('a', 1.333, '2026-12-22'), pick('b', 1.333), pick('c', 1.333)];
    const c = chain(picks, { gameDate: '2026-12-19', odds: 1.333 });
    const patch = withNewLegs(c[0]!, picks.map((p) => ({ selection: p.selection, odds: p.odds!, date: p.date })));
    expect(patch).toMatchObject({ type: 'combination', odds: 3.16, gameDate: '2026-12-22' });
    expect(patch.legs.map((l) => l.selection).slice(1)).toEqual(['a', 'b', 'c']);
    expect(patch.odds).toBeCloseTo(planOutlook(c)!.odds, 2);
    expect(patch).not.toHaveProperty('stake');
  });

  it('next rung or new ladder: one combination in the form, on its last game day; one pick alone is a solo', () => {
    const form = pickForm(splitPlan(plan).ready, 'NBA');
    expect(form).toMatchObject({ type: 'combination', odds: '2', gameDate: '22/12/2026' });
    expect(form.legs!.map((l) => [l.sport, l.selection, l.odds])).toEqual([['NBA', 'a', '1.50'], ['NBA', 'b', '1.3333']]);
    expect(pickForm([pick('a', 1.5)])).toEqual({ type: 'solo', selection: 'a', betText: 'a', odds: '1.50' });
    expect(pickForm([pick('a', null)])).toEqual({ type: 'solo', selection: 'a', betText: 'a' });
  });
});
