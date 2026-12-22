// BT-142: the planned bets' list, and their place in the JSON export.
import { describe, expect, it } from 'vitest';
import { pickForm } from '@/lib/planForm';
import { plannedShown, readPlannedBet } from '@/lib/plannedBets';
import { buildExport, parseImport, toCSV } from '@/lib/transfer';
import type { PlannedBet } from '@/lib/types';
import { bet } from './helpers';

const plan = (id: string, date = '', n = 0, odds: number | null = null): PlannedBet => ({ id, selection: `Pick ${id}`, odds, date, createdAt: `2026-12-20T12:00:0${n}.000Z` });

describe('planned bets (BT-142)', () => {
  it('newest game day first (BT-164), those without one last, a day as it was written; the search narrows them', () => {
    const all = [plan('d', '', 1), plan('c', '2026-12-21', 3), plan('b', '2026-12-21', 2), plan('a', '2026-12-20', 4)];
    expect(plannedShown(all).map((p) => p.id)).toEqual(['b', 'c', 'a', 'd']);
    expect(plannedShown(all, 'PICK c').map((p) => p.id)).toEqual(['c']);
    expect(plannedShown(all, 'nothing')).toEqual([]);
  });

  it('read clean: no pick or id, nothing; odds and day that do not read are left empty', () => {
    expect(readPlannedBet(plan('a', '2026-12-20', 0, 1.8))).toEqual(plan('a', '2026-12-20', 0, 1.8));
    expect(readPlannedBet({ ...plan('a'), odds: 0.5, date: '20/12' })).toEqual(plan('a'));
    for (const bad of [null, 'x', {}, { ...plan('a'), selection: ' ' }, { ...plan('a'), id: 'a b' }]) expect(readPlannedBet(bad)).toBeNull();
  });

  it('in the JSON backup, never in the CSV or among its bets', () => {
    const bets = [bet({ betText: 'Placed' })];
    const file = buildExport(bets, '1.0.0', undefined, [], [], [], [], [], [], {}, undefined, [], [plan('a')]);
    expect(file.bets).toHaveLength(1);
    const back = parseImport(JSON.parse(JSON.stringify(file)));
    expect(back).toMatchObject({ ok: true, plannedBets: [plan('a')] });
    expect(parseImport(JSON.parse(JSON.stringify(buildExport(bets, '1.0.0'))))).toMatchObject({ ok: true, plannedBets: [] });
    expect(toCSV(bets)).not.toContain('Pick a');
  });

  it('placed: the bet form has its pick, odds and day', () => {
    expect(pickForm([plan('a', '2026-12-21', 0, 1.8)])).toEqual({ type: 'solo', selection: 'Pick a', betText: 'Pick a', odds: '1.80', gameDate: '21/12/2026' });
  });
});
