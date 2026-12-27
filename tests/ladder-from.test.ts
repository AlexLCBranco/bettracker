// BT-170: which bet started a ladder, and the links on its card.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LadderCard } from '@/betkit/kit';
import type { NbaSchedule } from '@/lib/boxScore';
import { oneLadder } from '@/lib/ladderCard';
import { endedText, startedFrom, startLine } from '@/lib/ladderFrom';
import { ladderOf } from '@/lib/rollover';
import type { Bet, Ladder } from '@/lib/types';
import { validateBet } from '@/lib/validate';
import { bet, leg } from './helpers';

const ladder: Ladder = { goalRungs: null, goalAmount: null, taken: false };
const rung = (over: Partial<Bet> = {}) => bet({ id: 'r1', rolloverId: 'l1', ladder, ...over });
const split = (name: string, over: Partial<Bet> = {}) => bet({ dutchId: 'd1', odds: 3, result: 'won', betText: '', legs: [leg({ selection: name })], ...over });
const dutchNotes = { d1: { dutchId: 'd1', label: '', name: 'AD or Trae', preAnalysis: '', liveAnalysis: '', postAnalysis: '' } };
const source = { kind: 'dutch-win', dutch: 'd1' } as const;

describe('what started a ladder', () => {
  it('a dutch that won both splits: its name, "both won", and its row', () => {
    const bets = [split('AD'), split('Trae'), rung({ source })];
    expect(startedFrom([bets[2]!], { bets, dutchNotes })).toMatchObject({ name: 'AD or Trae dutch', how: 'both won', path: '/?sel=dutch%3Ad1', warning: null });
  });

  it('no record, or a bet deleted since: nothing', () => {
    expect(startedFrom([rung()], { bets: [rung(), split('AD')] })).toBeNull();
    expect(startedFrom([rung({ source })], { bets: [rung({ source })] })).toBeNull();
    expect(startedFrom([rung({ ladder: { ...ladder, from: ['gone'] } })], { bets: [rung()] })).toBeNull();
  });

  it('a plain bet it keeps the id of, through an edit and on every rung', () => {
    const from = { ...ladder, from: ['b1'] };
    const own = bet({ id: 'b1', betText: 'Jokic 10+ ast', result: 'won' });
    expect(startedFrom([rung({ ladder: from })], { bets: [own] })).toMatchObject({ name: 'Jokic 10+ ast', how: 'won', path: '/?sel=bet%3Ab1' });
    expect(ladderOf([rung({ ladder: from })])).toEqual(from);
    const v = validateBet({ ...rung(), ladder: { ...from, from: ['b1', '<x>'] } });
    expect(v.ok && v.value.ladder).toEqual(from);
  });

  it('BT-249: the climb says the kind of start first', () => {
    const won = bet({ id: 'b1', betText: 'Jokic 10+ ast', result: 'won' });
    const other = bet({ id: 'b2', betText: 'Celtics ML' });
    const on = (over: Partial<Ladder>, id = 'r1') => rung({ id, ladder: { ...ladder, ...over } });
    const line = (chain: Bet[], bets: Bet[], notes = {}) => startLine(chain, { bets: [...chain, ...bets], dutchNotes: notes })?.text ?? null;
    const both = [split('AD', { createdAt: '2026-11-20T12:00:00.001Z' }), split('Trae', { createdAt: '2026-11-20T12:00:00.002Z' })];
    expect(line([rung({ source })], both, dutchNotes)).toBe('Double dutch win: AD or Trae');
    expect(line([rung({ source })], [both[0]!, { ...both[1]!, result: 'lost' }], dutchNotes)).toBe('Double dutch win: AD or Trae (that dutch has no second win any more)');
    // the won bet is the first rung; bets only copied from are not on it
    expect(line([{ ...won, rolloverId: 'l1', ladder: { ...ladder, from: ['b1'] } }], [])).toBe('Won bet: Jokic 10+ ast');
    expect(line([{ ...won, result: 'cash-out', cashout: 150, rolloverId: 'l1', ladder: { ...ladder, from: ['b1'] } }], [])).toBe('Cashed-out bet: Jokic 10+ ast');
    expect(line([on({ from: ['b1', 'b2'] })], [won, other])).toBe('Picked bets: Jokic 10+ ast + Celtics ML');
    expect(line([on({ from: ['b2'] })], [other])).toBe('Picked bet: Celtics ML');
    const shot = [bet({ id: 's1', rolloverId: 'ro', betText: 'Celtics W', result: 'won', banked: true }), bet({ id: 's2', rolloverId: 'ro', betText: 'Jokic 10 ast', stake: 200, result: 'won', createdAt: '2026-11-20T13:00:00.000Z' })];
    expect(line([rung({ source: { kind: 'bet-win', of: 'rollover', id: 'ro' } })], shot)).toBe('Won rollover: Celtics W + Jokic 10 ast');
    expect(line([rung({ source: { kind: 'bet-win', of: 'dutch', id: 'd1' } })], [both[0]!, { ...both[1]!, result: 'lost' }], dutchNotes)).toBe('Won dutch: AD or Trae');
    // a typed amount opens nothing; no record, or a bet deleted since: no line
    expect(startLine([on({ anyAmount: true })], { bets: [] })).toEqual({ text: 'Any amount', from: null });
    expect([line([rung()], []), line([on({ from: ['gone'] })], []), line([rung({ source })], [])]).toEqual([null, null, null]);
    const v = validateBet({ ...on({ anyAmount: true }) });
    expect(v.ok && v.value.ladder).toEqual({ ...ladder, anyAmount: true });
    expect(ladderOf([on({ anyAmount: true })])).toEqual({ ...ladder, anyAmount: true });
  });

  it('how it ended', () => {
    const of = (...r: Bet['result'][]) => endedText(r.map((result) => ({ result })));
    expect([of('won', 'won'), of('won', 'won', 'won'), of('won', 'lost'), of('won', 'pending'), of('lost', 'lost'), of('cash-out', 'lost'), of('cash-out'), of('won')]).toEqual(['both won', 'all 3 won', '1 of 2 won', 'pending', 'lost', 'cashed out', 'cashed out', 'won']);
  });
});

describe('the card', () => {
  const schedule: NbaSchedule = { teams: [], games: [['0022600500', '2026-11-20', 'BOS', 'LAL']] };
  const combo = rung({ source, type: 'combination', legs: [leg({ selection: 'Celtics ML', game: 'Celtics @ Lakers' }), leg({ selection: 'Flamengo', game: 'Flamengo x Palmeiras' })] });
  const card = (chain: Bet[], bets: Bet[] = []) => oneLadder('l1', { bets: [...chain, ...bets], dutchNotes, schedule })!;

  it('the title, a rung and a leg with an NBA game are links; a leg with no board is plain', () => {
    const a = card([combo], [split('AD'), split('Trae')]);
    expect([a.ladder.url, ...a.ladder.rows.map((r) => r.url)]).toEqual(['/bets?sel=rollover%3Al1', '/bets?sel=bet%3Ar1', 'https://gauntlet-home.vercel.app/?game=0022600500', undefined]);
    const html = renderToStaticMarkup(createElement(LadderCard, { ladder: a }));
    expect(html.match(/<a [^>]*target="_blank"/g)).toHaveLength(4);
    expect(html.replace(/<[^>]+>/g, '')).toContain('Started from: AD or Trae dutch · both won');
  });

  it('no record: no line', () => {
    const a = card([rung()]);
    expect(a.ladder).not.toHaveProperty('from');
    expect(renderToStaticMarkup(createElement(LadderCard, { ladder: a }))).not.toContain('Started from');
  });
});
