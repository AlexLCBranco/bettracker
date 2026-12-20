// BT-140: Analytics' "Part of game" is split by sport, and a row's click selects exactly its bets.
import { describe, expect, it } from 'vitest';
import { breakdown, MIXED, NOT_SET, partBySport } from '@/lib/analytics';
import { countBets } from '@/lib/dutch';
import { applyGroups } from '@/lib/groupFilter';
import type { Bet } from '@/lib/types';
import { bet, leg } from './helpers';

const on = (sport: string, over: Partial<Bet> = {}) => bet({ stake: 10, legs: [leg({ sport })], ...over });

const two = [
  on('Football', { part: '2h', result: 'won', odds: 3 }),
  on('Basketball', { part: '2h', result: 'lost' }),
  on('Basketball', { part: '2h', result: 'won', odds: 2 }),
  on('basketball', { result: 'lost' }),
  on('Basketball', { part: '1q' }),
  on('Football', { part: '1h', result: 'lost' }),
];

describe('BT-140 partBySport', () => {
  it('a 2H bet in two sports: two blocks, most bets first, parts in chip order, their own totals', () => {
    const blocks = partBySport(two);
    expect(blocks.map((b) => [b.total.label, b.rows.map((r) => r.label)])).toEqual([
      ['Basketball', ['Full game', '2H', '1Q']],
      ['Football', ['1H', '2H']],
    ]);
    expect(blocks[0]!.rows[1]).toMatchObject({ bets: 2, wins: 1, losses: 1, wagered: 20, profit: 0 });
    expect(blocks[1]!.rows[1]).toMatchObject({ bets: 1, wins: 1, losses: 0, wagered: 10, profit: 20 });
    expect(blocks[0]!.total).toMatchObject({ bets: 4, pending: 1, wins: 1, losses: 2, wagered: 40, profit: -10 });
    expect(blocks[1]!.total).toMatchObject({ bets: 2, pending: 0, wins: 1, losses: 1, wagered: 20, profit: 10 });
  });

  it('the blocks add up to the unsplit numbers, part by part and in all', () => {
    const blocks = partBySport(two);
    const fields = ['bets', 'pending', 'wagered', 'settledStake', 'profit', 'wins', 'losses'] as const;
    const sum = (rows: ReturnType<typeof breakdown>) => fields.map((k) => rows.reduce((n, r) => n + r[k], 0));
    const plain = breakdown(two, 'part');
    for (const p of plain) expect([p.label, sum(blocks.flatMap((b) => b.rows.filter((r) => r.key === p.key)))]).toEqual([p.label, sum([p])]);
    expect(sum(blocks.map((b) => b.total))).toEqual(sum(plain));
  });

  it('one sport is one block (the page then shows no sub-heading) with the rows of the plain table', () => {
    const one = two.filter((b) => b.legs[0]!.sport !== 'Football');
    const blocks = partBySport(one);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]!.rows).toEqual(breakdown(one, 'part'));
    expect(partBySport([])).toEqual([]);
  });

  it('Mixed and Not set get their own blocks', () => {
    const blocks = partBySport([
      on('Football', { part: '2h' }),
      on('', { part: '2h' }),
      bet({ type: 'combination', part: '2h', legs: [leg({ sport: 'Football' }), leg({ sport: 'Tennis' })] }),
    ]);
    expect(blocks.map((b) => b.total.label).sort()).toEqual(['Football', MIXED, NOT_SET].sort());
    for (const b of blocks) expect(b.rows.map((r) => [r.label, r.bets])).toEqual([['2H', 1]]);
  });

  it('a row opens exactly its bets: dutches over two parts or two sports, and a rollover, included', () => {
    const bets = [
      ...two,
      // one dutch, two parts of one sport: in both rows, once in the total
      on('Tennis', { dutchId: 'd1', part: '1h', result: 'won' }),
      on('Tennis', { dutchId: 'd1', part: '2h', result: 'lost' }),
      // one dutch over two sports: it is not a football full game AND a tennis 2H at once
      on('Football', { dutchId: 'd2', result: 'won' }),
      on('Tennis', { dutchId: 'd2', part: '2h', result: 'lost' }),
      on('Football', { rolloverId: 'r1', part: '2h', banked: true, result: 'won', odds: 1.3, placedDate: '2026-11-18' }),
      on('Football', { rolloverId: 'r1', part: '2h', result: 'won', odds: 1.5, stake: 13, placedDate: '2026-11-19' }),
    ];
    const blocks = partBySport(bets);
    expect(blocks.find((b) => b.total.label === 'Tennis')!.total.bets).toBe(2);
    for (const { total, rows } of blocks) {
      const sport = { kind: 'sport', key: total.key } as const;
      expect(countBets(applyGroups(bets, [sport])).count).toBe(total.bets);
      for (const r of rows) expect([total.label, r.label, countBets(applyGroups(bets, [sport, { kind: 'part', key: r.key }])).count]).toEqual([total.label, r.label, r.bets]);
    }
    // the football full game and the tennis 2H are in one dutch, yet no football bet of it is on the 2H
    const football2h = applyGroups(bets, [{ kind: 'sport', key: 'football' }, { kind: 'part', key: '2h' }]);
    expect(football2h.some((b) => b.dutchId === 'd2')).toBe(false);
  });
});
