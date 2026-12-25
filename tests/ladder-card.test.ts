// BT-147: a ladder as the whiteboard reads it (src/lib/ladderCard.ts) and draws it (the betkit's LadderCard).
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LadderCard } from '@/betkit/kit';
import { oneLadder, openLadders, type LadderAnswer } from '@/lib/ladderCard';
import type { LadderSeed } from '@/lib/ladderSeed';
import { checkSkipped, type SkippedBet } from '@/lib/skippedBets';
import type { Bet, Ladder } from '@/lib/types';
import { bet, leg } from './helpers';

const ladder: Ladder = { goalRungs: null, goalAmount: 20000, taken: false };
const rung = (i: number, over: Partial<Bet>) => bet({ rolloverId: 'l1', ladder, money: 'hypothetical', createdAt: `2026-12-2${i}T12:00:00.000Z`, ...over });
const one = rung(0, { id: 'r1', betText: 'Jokic 10+ ast', stake: 2800, odds: 1.9, result: 'won', situation: 'live' });
const two = rung(1, {
  id: 'r2',
  type: 'combination',
  betText: 'Celtics and Knicks',
  stake: 5320,
  odds: 2.03,
  legs: [leg({ selection: 'Celtics ML', odds: 1.4, result: 'won', actual: '112-104' }), leg({ selection: 'Knicks ML', odds: 1.45 })],
});
const skipped = (over: Partial<Record<keyof SkippedBet, unknown>> = {}): SkippedBet => {
  const v = checkSkipped({ id: 's1', why: 'Odds melted', ladder: 'l1', after: 'r1', result: 'won', bet: { ...bet({ betText: 'Suns ML', odds: 1.8, money: 'hypothetical' }), stake: null }, createdAt: '2026-12-20T13:00:00.000Z', ...over });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};
const seed = (over: Partial<LadderSeed> = {}): LadderSeed => ({ id: 'w1', amount: 500, money: 'real', book: '', source: null, goalRungs: null, goalAmount: 2000, createdAt: '2026-12-21T12:00:00.000Z', ...over });
const text = (n: { ladder: LadderAnswer }) => renderToStaticMarkup(createElement(LadderCard, n));
const short = (a: LadderAnswer | null) => a!.ladder.rows.map((r) => [r.kind, r.number, r.text, r.situation ?? '', r.odds, r.stake, r.pill.label]);
const spaces = (s: string) => s.replace(/\u00a0/g, ' ');

describe('one ladder', () => {
  it('a won rung and a pending combination rung: their rows, the legs under theirs, the bar and what is next', () => {
    const a = oneLadder('l1', { bets: [two, one] })!;
    expect(short(a).map((r) => r.map(spaces))).toEqual([
      ['rung', '1', 'Jokic 10+ ast', 'live', '1.90', 'H$ 2.800,00', 'Won'],
      ['rung', '2', 'Celtics and Knicks', 'pregame', '2.03', 'H$ 5.320,00', 'Pending'],
      ['leg', '', 'Celtics ML', 'pregame', '1.40', '', 'Won'],
      ['leg', '', 'Knicks ML', 'pregame', '1.45', '', 'Pending'],
    ]);
    expect(a.ladder).toMatchObject({ title: 'Ladder ×2', state: 'pending', picks: 'Jokic 10+ ast → Celtics and Knicks', url: '/bets?sel=rollover%3Al1' });
    expect(a.ladder.bars.map((b) => spaces(b.text))).toEqual(['H$ 5.320,00 of H$ 20.000,00 · 26%']);
    expect(spaces(a.ladder.line)).toBe('next: H$ 10.799,60 @ 2.03');

    const html = spaces(text({ ladder: a }));
    expect(html.match(/data-testid="ladder-row"/g)).toHaveLength(4);
    for (const s of ['Ladder ×2', 'H$ 5.320,00 of H$ 20.000,00 · 26%', 'next: H$ 10.799,60 @ 2.03', 'LIVE', 'PRE', 'Celtics ML', '112-104']) expect(html).toContain(s);
    expect(html).not.toMatch(/<button|<input/);
  });

  it('BT-201: a dutch rung that is a no brainer has the pill and the tint on its own line', () => {
    const split = (id: string, noBrainer: boolean) => rung(0, { id, dutchId: 'd1', betText: id, odds: 4, noBrainer });
    const html = (nb: boolean) => text({ ladder: oneLadder('l1', { bets: [split('Acuff 30 pts', nb), split('Acuff 10 ass', nb)] })! });
    const rungLine = (s: string) => s.split('data-testid="ladder-row"').find((x) => x.includes('data-kind="rung"'))!;
    expect(rungLine(html(true))).toContain('No brainer');
    expect(html(true).match(/bg-yellow-400\/\[0\.12\]/g)).toHaveLength(1);
    // the ladder's own, the rung's, its two splits'
    expect(html(true).match(/No brainer</g)).toHaveLength(4);
    expect(html(false)).not.toContain('No brainer');
  });

  it('BT-200: hideSplits leaves the rungs only; off unless asked', () => {
    const a = oneLadder('l1', { bets: [two, one] })!;
    const html = renderToStaticMarkup(createElement(LadderCard, { ladder: a, hideSplits: true }));
    expect(html.match(/data-kind="rung"/g)).toHaveLength(2);
    expect(html).not.toContain('data-kind="leg"');
    expect(text({ ladder: a })).toContain('data-kind="leg"');
  });

  it('planned picks and skipped bets are greyed rows, the skipped after its rung, and change no amount', () => {
    const planned = [{ id: 'p1', selection: 'Lakers ML', odds: null, date: '2026-12-25' }];
    const bets = [one, two].map((b) => ({ ...b, ladder: { ...ladder, planned } }));
    const a = oneLadder('l1', { bets, skippedBets: [skipped(), skipped({ id: 's2', ladder: 'other' })] })!;
    expect(a.ladder.rows.map((r) => r.kind)).toEqual(['rung', 'skipped', 'rung', 'leg', 'leg', 'planned']);
    expect(a.ladder.rows[1]).toMatchObject({ text: 'Suns ML', odds: '1.80', stake: '', note: 'Skipped: Odds melted', pill: { label: 'Woulda won', tone: 'neutral' } });
    expect(a.ladder.rows[5]).toMatchObject({ text: 'Lakers ML', odds: '', note: '25/12/2026', pill: { label: 'Planned' } });
    const plain = oneLadder('l1', { bets: [one, two] })!.ladder;
    expect([a.ladder.line, a.ladder.bars, a.ladder.odds, a.ladder.stake]).toEqual([plain.line, plain.bars, plain.odds, plain.stake]);
    expect(text({ ladder: a }).match(/opacity-55/g)).toHaveLength(2);
  });

  it('with no rungs: its money waits, and the card says there is no bet yet', () => {
    const a = oneLadder('w1', { bets: [], ladderSeeds: [seed()] })!;
    expect(a.ladder).toMatchObject({ state: 'waiting', rows: [], title: 'Ladder' });
    const html = spaces(text({ ladder: a }));
    expect(html).toContain('No bets on this ladder yet');
    expect(html).toContain('R$ 500,00 waiting for the first bet');
    expect(html).toContain('R$ 500,00 of R$ 2.000,00 · 25%');
    expect(html).not.toContain('ladder-row');
  });

  it('won and waiting for its next rung, then over: it stays readable as it ended', () => {
    expect(spaces(oneLadder('l1', { bets: [one] })!.ladder.line)).toBe('next rung: H$ 5.320,00');
    const lost = oneLadder('l1', { bets: [one, { ...two, result: 'lost' }] })!.ladder;
    expect(lost).toMatchObject({ state: 'lost', pill: { label: 'Lost' } });
    expect(spaces(lost.line)).toBe('1 rung climbed · H$ 2.800,00 in, H$ 0,00 out');
  });

  it('a ladder started on bonus money: the first rung is bonus, the next real', () => {
    const a = oneLadder('l1', { bets: [{ ...one, money: 'bonus' }, { ...two, money: 'real', stake: 2520 }] })!;
    expect(a.ladder.rows.filter((r) => r.kind === 'rung').map((r) => r.money)).toEqual(['bonus', 'real']);
  });

  it('its own name and label, with the label tone; no answer for a rollover, an unknown id or a deleted ladder', () => {
    const note = { dutchId: 'l1', label: 'Nailed', name: 'Christmas ladder', preAnalysis: '', liveAnalysis: '', postAnalysis: '' };
    const a = oneLadder('l1', { bets: [one], dutchNotes: { l1: note }, labelTones: { nailed: 'positive', other: 'neutral' } })!;
    expect(a).toMatchObject({ ladder: { title: 'Christmas ladder', label: 'Nailed' }, labelTones: { nailed: 'positive' } });
    expect(oneLadder('shot', { bets: [bet({ rolloverId: 'shot' })] })).toBeNull();
    expect(oneLadder('l1', { bets: [] })).toBeNull();
  });

  it('the stamp changes with what is shown and not otherwise', () => {
    const stamp = (b: Bet[]) => oneLadder('l1', { bets: b })!.stamp;
    expect(stamp([one, { ...two, preAnalysis: 'a note' }])).toBe(stamp([one, two]));
    expect(stamp([one, { ...two, result: 'won' }])).not.toBe(stamp([one, two]));
  });
});

describe('the open ladders', () => {
  it('the ones playing, newest first, then the ones with no bet yet; never a finished one or a rollover', () => {
    const over = rung(2, { rolloverId: 'l2', result: 'lost' });
    const real = rung(3, { rolloverId: 'l3', money: 'real', betText: 'Nets ML', gameDate: '2026-12-22' });
    const list = openLadders({ bets: [one, two, over, real, bet({ rolloverId: 'shot', banked: true, result: 'won' })], ladderSeeds: [seed(), seed({ id: 'l3' })] });
    expect(list.ladders.map((l) => [l.id, l.state, l.money])).toEqual([['l3', 'pending', 'real'], ['l1', 'pending', 'hypothetical'], ['w1', 'waiting', 'real']]);
    expect(list.ladders[0]).toMatchObject({ title: 'Ladder ×1', picks: 'Nets ML' });
    expect(openLadders({ bets: [] }).ladders).toEqual([]);
  });
});
