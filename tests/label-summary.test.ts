// BT-217: the lines under Overtime: how many bets an injury, a coaching decision, bullshit and a blowout took, counted by row.
import { describe, expect, it } from 'vitest';
import { injuryTally } from '@/lib/injury';
import { BLOWOUT_LABEL, BULLSHIT_LABEL, COACHING_LABEL } from '@/lib/labelStarters';
import { behindLabel, labelSummary } from '@/lib/labelSummary';
import type { DutchNotes } from '@/lib/dutchNotes';
import { bet } from './helpers';

const note = (id: string, label: string, labelReasons: string[] | null = null): DutchNotes => ({ [id]: { dutchId: id, label, labelReasons, preAnalysis: '', liveAnalysis: '', postAnalysis: '' } });

describe('labelSummary', () => {
  const solo = bet({ label: 'injury', result: 'lost', stake: 50 });
  const dutch = [bet({ dutchId: 'd', result: 'lost', stake: 40 }), bet({ dutchId: 'd', result: 'lost', stake: 20, label: 'injured' })];
  const chain = [bet({ rolloverId: 'ro', result: 'won', stake: 100, odds: 1.5, banked: true }), bet({ rolloverId: 'ro', result: 'lost', stake: 150 })];
  const other = bet({ result: 'won', stake: 10, odds: 3 });
  const bets = [solo, ...dutch, ...chain, other];
  const notes = { ...note('d', 'Injury'), ...note('ro', 'injury') };

  it('an injury on a bet, a dutch as a whole and a rollover: three rows, never four, as the chip counts them', () => {
    const s = labelSummary('injury', bets, notes);
    expect(s).toEqual({ bets: 3, won: 0, lost: 3, pending: 0, parts: [], cost: -50 - 60 - 100 });
    const chip = injuryTally(bets, notes);
    expect([chip.rows.length, chip.cost]).toEqual([s.bets, s.cost]);
  });

  it('the popup has those rows by their key in the Bets table, adding up to the cost', () => {
    const b = behindLabel('injury', bets, notes, new Map());
    expect(b.lines.map((l) => l.key).sort()).toEqual([`bet:${solo.id}`, 'dutch:d', 'rollover:ro']);
    expect(b.all).toMatchObject({ bets: 3, wins: 0, losses: 3 });
    expect(b.all.money.map((m) => m.profit)).toEqual([-210]);
    expect(b.lines.flatMap((l) => l.net.map((n) => n.profit)).reduce((a, n) => a + n, 0)).toBe(-210);
    // a rollover's stake is what was put in
    expect(b.stake.map((x) => x.amount.amount)).toEqual([50 + 60 + 100]);
  });

  it('two reasons on one bet are in both counts and once in the total; a typed reason has its own', () => {
    const s = labelSummary('bullshit', [
      bet({ label: BULLSHIT_LABEL, labelReasons: ['Foul trouble', 'Shockingly bad field goal percentage'], result: 'lost' }),
      bet({ label: BULLSHIT_LABEL, labelReasons: ['Foul trouble', 'Refs asleep'], result: 'lost' }),
      bet({ label: BULLSHIT_LABEL, labelReasons: ['refs asleep'], result: 'lost' }),
      bet({ label: BULLSHIT_LABEL, result: 'lost' }),
    ]);
    expect(s.bets).toBe(4);
    expect(s.parts.map((p) => [p.text.toLowerCase(), p.bets])).toEqual([['bad field goal percentage', 1], ['foul trouble', 2], ['refs asleep', 2]]);
    expect(s.cost).toBe(-400);
  });

  it('an unexpected blowout is in the bullshit and the blowout lines; "blowout" typed by hand is one too', () => {
    const list = [
      bet({ label: BULLSHIT_LABEL, labelReasons: ['Unexpected blowout'], result: 'lost' }),
      bet({ label: BLOWOUT_LABEL, result: 'lost' }),
      bet({ dutchId: 'x', result: 'lost' }),
      bet({ label: 'Unexpected blowout', result: 'lost' }),
    ];
    const n = note('x', 'BLOWOUT');
    expect(labelSummary('bullshit', list, n)).toMatchObject({ bets: 1, parts: [{ text: 'unexpected blowout', bets: 1 }] });
    expect(labelSummary('blowout', list, n)).toMatchObject({ bets: 3, parts: [{ text: 'could see it coming', bets: 2 }, { text: 'unexpected', bets: 1 }], cost: -300 });
  });

  it('a labelled bet that won is counted and shown; a pending one costs nothing yet', () => {
    const s = labelSummary('coaching', [bet({ label: COACHING_LABEL, result: 'won', stake: 10, odds: 3 }), bet({ label: COACHING_LABEL.toLowerCase(), result: 'lost', stake: 50 }), bet({ label: COACHING_LABEL })]);
    expect(s).toMatchObject({ bets: 3, won: 1, lost: 1, pending: 1, cost: -30 });
  });

  it('none: nothing', () => {
    expect(labelSummary('blowout', bets, notes)).toEqual({ bets: 0, won: 0, lost: 0, pending: 0, parts: [], cost: 0 });
  });
});
