// BT-213: the Ladders page's climb: its steps and its sentence.
import { describe, expect, it } from 'vitest';
import { climbDefault, climbText, ladderClimb, stepNames } from '@/lib/ladderClimb';
import { ladderItems } from '@/lib/ladderLog';
import { withLadderWins } from '@/lib/ladderMoney';
import type { LadderSeed } from '@/lib/ladderSeed';
import { formatMoney } from '@/lib/money';
import type { Bet, Ladder } from '@/lib/types';
import { bet, dutchBets, leg } from './helpers';

const L = (over: Partial<Ladder> = {}): Ladder => ({ goalRungs: null, goalAmount: null, taken: false, ...over });
const chain = (rungs: Partial<Bet>[], l: Partial<Ladder> = {}, id = 'lad') => rungs.map((r, i) => bet({ rolloverId: id, ladder: L(l), createdAt: `2026-12-0${i + 1}T10:00:00.000Z`, ...r }));
const item = (bets: Bet[]) => ladderItems(bets)[0]!;
const steps = (bets: Bet[]) => ladderClimb(item(bets)).steps.map((s) => [s.kind, s.amount, ...(s.added ? [s.added] : [])]);
const text = (bets: Bet[]) => climbText(item(bets), (n, m) => formatMoney(n, m)).replace(/\s/g, ' ');

describe('the climb', () => {
  it('won to its goal', () => {
    const won = chain([{ stake: 100, result: 'won' }, { stake: 200, result: 'won', ladder: L({ goalAmount: 400, taken: true }) }], { goalAmount: 400 });
    expect(steps(won)).toEqual([['start', 100], ['done', 200], ['done', 400]]);
    expect(ladderClimb(item(won))).toMatchObject({ goal: { amount: 400, money: 'real' }, top: 400 });
    expect(text(won)).toBe('Ended after rung 2 of a ladder to R$ 400,00: R$ 400,00 out, goal reached.');
  });
  it('lost at rung 3: down to 0', () => {
    const lost = chain([{ stake: 100, result: 'won' }, { stake: 200, result: 'won' }, { stake: 400, result: 'lost' }], { goalAmount: 1000 });
    expect(steps(lost)).toEqual([['start', 100], ['done', 200], ['done', 400], ['lost', 0]]);
    expect(text(lost)).toBe('Lost on rung 3 of a ladder to R$ 1.000,00: R$ 400,00 was riding, 40% of the way. Had it won: R$ 800,00.');
  });
  it('being played: the last step is what it would pay', () => {
    const h = { money: 'hypothetical' } as const;
    const playing = chain([{ ...h, stake: 3203.78, result: 'won' }, { ...h, stake: 6407.56, odds: 3 }], { goalAmount: 20000 });
    expect(steps(playing)).toEqual([['start', 3203.78], ['done', 6407.56], ['playing', 19222.68]]);
    expect(text(playing)).toBe('Rung 2 of a ladder to H$ 20.000,00: H$ 6.407,56 riding, 32% of the way.');
  });
  it('money added is on the step of its rung, and on the last one while it waits for the next', () => {
    const piece = { id: 's1', amount: 50, book: '', source: null, createdAt: '2026-12-01T12:00:00.000Z' };
    const added = chain([{ stake: 100, result: 'won' }, { stake: 250, result: 'won', ladder: L({ added: [piece] }) }]);
    expect(steps(added)).toEqual([['start', 100], ['done', 200], ['done', 500, 50]]);
    const seed: LadderSeed = { ...piece, id: 's2', amount: 30, money: 'real', goalRungs: null, goalAmount: null, into: 'lad' };
    expect(steps(withLadderWins(added, [seed]))).toEqual([['start', 100], ['done', 200], ['done', 530, 80]]);
    expect(text(withLadderWins(added, [seed]))).toBe('Waiting for rung 3 of a ladder with no goal: R$ 530,00 riding.');
    // a rung is being played: it waits outside the step, and the sentence says it
    const playing = withLadderWins(chain([{ stake: 100 }]), [seed]);
    expect(steps(playing)).toEqual([['start', 100], ['playing', 200]]);
    expect(text(playing)).toBe('Rung 1 of a ladder with no goal: R$ 100,00 riding. R$ 30,00 more waits for rung 2.');
  });
  it('no goal: no goal line; a goal in rungs is no amount', () => {
    expect(ladderClimb(item(chain([{ stake: 100 }])))).toMatchObject({ goal: null, top: 200 });
    const old = chain([{ stake: 100, result: 'won' }, { stake: 200 }], { goalRungs: 4 });
    expect(ladderClimb(item(old)).goal).toBeNull();
    expect(text(old)).toBe('Rung 2 of a ladder to 4 rungs: R$ 200,00 riding, 25% of the way.');
  });
  it('a bonus start turns into real money, and a dutch is one step', () => {
    const bonus = chain([{ stake: 100, odds: 3, money: 'bonus', result: 'won' }, { stake: 200 }], { goalAmount: 1000 });
    expect(ladderClimb(item(bonus)).steps.map((s) => s.money)).toEqual(['bonus', 'real', 'real']);
    const dutch = dutchBets('d', [{ stake: 50, odds: 3, result: 'won' }, { stake: 50, odds: 3, result: 'lost' }]).map((b) => ({ ...b, rolloverId: 'lad', ladder: L() }));
    expect(steps(dutch)).toEqual([['start', 100], ['done', 150]]);
  });
  describe('BT-274: a dead ladder, had the rung it died on won', () => {
    const of = (bets: Bet[]) => ({ woulda: ladderClimb(item(bets)).steps.at(-1)!.woulda, top: ladderClimb(item(bets)).top });
    it('a solo, and a combination at the price the book paid', () => {
      expect(of(chain([{ stake: 100, result: 'won' }, { stake: 200, odds: 3, result: 'lost' }]))).toEqual({ woulda: { amount: 600, money: 'real', splits: [600] }, top: 600 });
      const combo = chain([{ stake: 200, odds: 3.5, result: 'lost', type: 'combination', legs: [leg({ odds: 2, result: 'lost' }), leg({ odds: 2, result: 'won' })] }]);
      expect(of(combo)).toMatchObject({ woulda: { amount: 700 }, top: 700 });
      expect(text(combo)).toBe('Lost on rung 1 of a ladder with no goal: R$ 200,00 was riding. Had it won: R$ 700,00.');
    });
    it('a dutch goes on with the split that pays least; the goal stays the top when it is higher', () => {
      const dutch = dutchBets('d', [{ stake: 60, odds: 3, result: 'lost' }, { stake: 40, odds: 4, result: 'lost' }]).map((b) => ({ ...b, rolloverId: 'lad', ladder: L({ goalAmount: 1000 }) }));
      expect(of(dutch)).toEqual({ woulda: { amount: 160, money: 'real', splits: [180, 160] }, top: 1000 });
      expect(text(dutch)).toMatch(/ Had it won: R\$ 160,00\.$/);
    });
    it('bonus pays its winnings, as real money; a ladder not lost has none', () => {
      expect(of(chain([{ stake: 100, odds: 3, money: 'bonus', result: 'lost' }])).woulda).toMatchObject({ amount: 200, money: 'real' });
      expect(of(chain([{ stake: 100 }])).woulda).toBeUndefined();
    });
  });
  it('BT-230: what each step says: a plain rung, a combination and a dutch, and the row it opens', () => {
    const on = (i: number, over: Partial<Bet>) => bet({ rolloverId: 'lad', ladder: L(), result: 'won', createdAt: `2026-12-0${i}T10:00:00.000Z`, ...over });
    const rungs = [
      on(1, { id: 'a', betText: 'Wemby 30 pts', legs: [leg({ sport: 'Basketball', game: 'Spurs vs Knicks', selection: 'Wemby 30 pts' })] }),
      on(2, { id: 'b', type: 'combination', betText: 'Celtics and Flamengo', legs: [leg({ sport: 'Basketball', game: 'Celtics vs Nets', selection: 'Celtics ML' }), leg({ sport: 'Football', game: 'Flamengo vs Palmeiras', selection: 'Flamengo' })] }),
      ...['30 pts', '10 ass'].map((x, i) => on(3, { id: `d${i}`, dutchId: 'D', betText: `Acuff ${x}`, createdAt: `2026-12-03T10:00:0${i}.000Z`, legs: [leg({ sport: 'Basketball', game: 'Kings vs Suns', selection: `Acuff ${x}` })] })),
      on(4, { id: 'e', betText: 'No game', result: 'pending', legs: [leg({ selection: 'No game', game: '' })] }),
    ];
    const said = stepNames(item(rungs));
    expect(said.map((x) => [x.game, x.key])).toEqual([['Spurs @ Knicks', 'bet:a'], ['Celtics @ Nets · Flamengo x Palmeiras', 'bet:b'], ['Kings @ Suns', 'bet:d0'], ['', 'bet:e']]);
    expect(said.map((x) => x.name)).toEqual(['Wemby 30 pts', 'Celtics and Flamengo', expect.stringMatching(/^Acuff 30 pts or 10 ass$/i), 'No game']);
    expect(ladderClimb(item(rungs)).steps).toHaveLength(5);
  });
  describe('BT-248: each pick in the tone of its own result', () => {
    const tones = (...rung: Partial<Bet>[]) => stepNames(item(rung.map((r, i) => bet({ id: `t${i}`, rolloverId: 'lad', ladder: L(), createdAt: `2026-12-01T10:00:0${i}.000Z`, ...r }))))[0]!.pieces.map((p) => [p.text, p.tone]);
    const split = (betText: string, result: Bet['result'], over: Partial<Bet> = {}): Partial<Bet> => ({ dutchId: 'D', betText, result, odds: 3, legs: [leg({ selection: betText, result })], ...over });
    const combo = (result: Bet['result'], legs: [string, Bet['result']][], over: Partial<Bet> = {}): Partial<Bet> => ({ type: 'combination', result, betText: legs.map((l) => l[0]).join(' + '), legs: legs.map(([selection, r]) => leg({ selection, result: r })), ...over });
    it('a plain rung', () => {
      for (const [result, tone] of [['won', 'won'], ['lost', 'lost'], ['pending', null], ['void', null], ['cash-out', null]] as const) expect(tones({ betText: 'Wemby 30 pts', result })).toEqual([['Wemby 30 pts', tone]]);
    });
    it('a dutch: the side that won and the one that lost', () => {
      expect(tones(split('Blazers ML', 'lost'), split('Grizzlies ML', 'won'))).toEqual([['Blazers ML', 'lost'], [' / ', null], ['Grizzlies ML', 'won']]);
      expect(tones(split('Acuff 30 pts', 'won'), split('Acuff 10 ast', 'pending'))).toEqual([['Acuff 30 pts', 'won'], [' or ', null], ['10 ast', null]]);
      expect(tones(split('Acuff 30 pts', 'lost'), split('Acuff 10 ast', 'lost'))).toEqual([['Acuff 30 pts or 10 ast', 'lost']]);
    });
    it('a combination: each leg, a lost one worked out as everywhere', () => {
      expect(tones(combo('lost', [['Blazers ML', 'lost'], ['Grizzlies ML', 'won']]))).toEqual([['Blazers ML', 'lost'], [' + ', null], ['Grizzlies ML', 'won']]);
      expect(tones(combo('pending', [['Blazers ML', 'pending'], ['Grizzlies ML', 'won']]))).toEqual([['Blazers ML', null], [' + ', null], ['Grizzlies ML', 'won']]);
      expect(tones(combo('won', [['Blazers ML', 'pending'], ['Grizzlies ML', 'pending']]))).toEqual([['Blazers ML + Grizzlies ML', 'won']]);
    });
    it('a pick is found as whole words, and a name that says none of them has the rung\'s result', () => {
      expect(tones(combo('lost', [['Over 2', 'won'], ['Over 25', 'lost']], { betText: 'Over 25 and Over 2' }))).toEqual([['Over 25', 'lost'], [' and ', null], ['Over 2', 'won']]);
      expect(tones(combo('lost', [['Blazers ML', 'lost'], ['Grizzlies ML', 'won']], { betText: 'Late night' }))).toEqual([['Late night', 'lost']]);
    });
    it('a dutch plus a single: the single once, by its own result', () => {
      const s = (own: string, r: Bet['result']) => combo('lost', [[own, r], ['Celtics ML', 'lost']], { dutchId: 'D' });
      expect(tones(s('Blazers ML', 'lost'), s('Grizzlies ML', 'won'))).toEqual([['Blazers ML', 'lost'], [' / ', null], ['Grizzlies ML', 'won'], [' + ', null], ['Celtics ML', 'lost']]);
    });
  });
  it('with none selected: the open ladder played last, else the last finished', () => {
    const on = (id: string, day: string, result: Bet['result']) => chain([{ gameDate: day, result }], {}, id);
    const all = [...on('old', '2026-12-01', 'pending'), ...on('new', '2026-12-03', 'pending'), ...on('over', '2026-12-09', 'lost'), ...on('before', '2026-12-08', 'lost')];
    expect(climbDefault(ladderItems(all))!.id).toBe('new');
    expect(climbDefault(ladderItems(all.filter((b) => b.result === 'lost')))!.id).toBe('over');
    expect(climbDefault([])).toBeUndefined();
  });
});
