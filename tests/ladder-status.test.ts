// BT-239: "Alive" is a ladder's status, "Lives" the result of a bet that won while the ladder goes on.
import { describe, expect, it } from 'vitest';
import { rowCard } from '@/lib/cards';
import { ladderStatus } from '@/lib/ladderStatus';
import { chainSummary } from '@/lib/rollover';
import type { Bet, Ladder } from '@/lib/types';
import { bet, leg } from './helpers';

const ladder: Ladder = { goalRungs: null, goalAmount: null, taken: false };
const rung = (i: number, over: Partial<Bet>) => bet({ id: `r${i}`, rolloverId: 'l', ladder, createdAt: `2026-12-2${i}T12:00:00.000Z`, stake: 100, odds: 2, ...over });
const on = (game: string, over = {}) => leg({ sport: 'Basketball', selection: `${game} pick`, game, ...over });
const said = (chain: Bet[]) => {
  const s = ladderStatus(chainSummary(chain));
  return { ...s, label: s.label.replace(/\s/g, ' '), games: s.games.map((g) => `${g.game}: ${g.result} ${g.label}`) };
};
const words = (chain: Bet[]) => rowCard({ kind: 'rollover', rolloverId: 'l', bets: chain }).lines.flatMap((l) => [...(l.rung ? [`[${l.rung.pill.label}]`] : []), l.pill.label]);
const won = rung(0, { result: 'won', legs: [on('Lakers @ Suns')] });

describe('BT-239: a ladder and its rungs', () => {
  it('alive with what rides; the rung that won lives, per game too', () => {
    const chain = [won, rung(1, { stake: 200, legs: [on('Nets @ Hawks')] })];
    expect(said(chain)).toEqual({ state: 'alive', label: 'Alive R$ 200,00', amount: 200, money: 'real', games: ['Lakers @ Suns: won Lives', 'Nets @ Hawks: pending Alive'] });
    expect(words(chain)).toEqual(['Lives', 'Pending']);
    expect(said([won])).toMatchObject({ state: 'alive', label: 'Alive R$ 200,00', games: ['Lakers @ Suns: won Lives'] });
    expect(words([won])).toEqual(['Lives']);
  });
  it('dead, cashed and taken: no rung lives any more, and nothing rides', () => {
    const dead = [won, rung(1, { stake: 200, result: 'lost', legs: [on('Nets @ Hawks')] })];
    expect(said(dead)).toEqual({ state: 'dead', label: 'Dead', games: ['Lakers @ Suns: won Won', 'Nets @ Hawks: lost Lost'] });
    expect(words(dead)).toEqual(['Won', 'Lost']);
    expect(said([rung(0, { result: 'cash-out', cashout: 150 })])).toEqual({ state: 'cashed', label: 'Cashed R$ 150,00', games: ['Lakers @ Celtics: cash-out Cash-out'] });
    expect(said([{ ...won, ladder: { ...ladder, taken: true } }])).toMatchObject({ state: 'over', label: 'Won' });
  });
  it('a combination rung says each game on its own; a dutch rung lives as a whole, its splits keep their results', () => {
    const combo = rung(1, { type: 'combination', stake: 200, legs: [on('Nets @ Hawks', { result: 'won' }), on('Bulls @ Heat')] });
    expect(said([won, combo]).games).toEqual(['Lakers @ Suns: won Lives', 'Nets @ Hawks: won Lives', 'Bulls @ Heat: pending Alive']);
    const dutch = [rung(0, { id: 'a', dutchId: 'd', stake: 50, odds: 3, result: 'won', legs: [on('Jazz @ Kings')] }), rung(0, { id: 'b', dutchId: 'd', stake: 50, odds: 3, result: 'lost', legs: [on('Jazz @ Kings')] })];
    expect(said(dutch)).toMatchObject({ label: 'Alive R$ 150,00', games: ['Jazz @ Kings: won Lives'] });
    expect(words(dutch)).toEqual(['[Lives]', 'Won', 'Lost']);
  });
  it('a rollover keeps its words', () => {
    expect(words([{ ...won, ladder: null, banked: true }])).toEqual(['Won']);
  });
});
