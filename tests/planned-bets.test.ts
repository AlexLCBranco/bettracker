// BT-142: the planned bets' list, and their place in the JSON export.
import { describe, expect, it } from 'vitest';
import { pickForm } from '@/lib/planForm';
import { todayISO } from '@/lib/dates';
import { notPlaced, offPlanText, planMatches, plannedShown, readPlannedBet } from '@/lib/plannedBets';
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

describe('a planned pick comes off the plan when its bet is made (BT-165)', () => {
  const DAY = '2026-12-22';
  const pick = (selection: string, date = DAY): PlannedBet => ({ id: selection, selection, odds: null, date, createdAt: '2026-12-22T12:00:00.000Z' });
  const named = (...selections: string[]) => ({ legs: selections.map((selection) => ({ selection })), betText: '' });
  const hits = (picks: PlannedBet[], bets: Parameters<typeof planMatches>[1], day = DAY) => planMatches(picks, bets, day).map((p) => p.id);

  it('one shared word is enough, whatever its case or accents', () => {
    expect(hits([pick('zion pts')], [named('Zion Williamson 25+')])).toEqual(['zion pts']);
    expect(hits([pick('JOKIĆ ass')], [named('jokic 10+ assists')])).toEqual(['JOKIĆ ass']);
    expect(hits([pick('Grêmio ml')], [named('GREMIO')])).toEqual(['Grêmio ml']);
    expect(hits([pick('zion pts')], [named('Trae Young 25+')])).toEqual([]);
  });

  it('the ignored words, 2-letter words and numbers match nothing', () => {
    expect(hits([pick('the zion pts over')], [named('the more pts ass reb ml over under')])).toEqual([]);
    expect(hits([pick('AD 25 pts')], [named('AD 25 reb')])).toEqual([]);
    expect(hits([pick('over 220')], [named('over 220')])).toEqual([]);
  });

  it('any split of a dutch and any leg of a combination; the text only when the selections say nothing', () => {
    expect(hits([pick('trae pts'), pick('zion pts')], [named('AD 30+'), named('Lakers ML', 'Trae 25+')])).toEqual(['trae pts']);
    expect(hits([pick('lakers ml')], [{ legs: [], betText: 'lakers -5' }])).toEqual(['lakers ml']);
    expect(hits([pick('lakers ml')], [{ legs: [{ selection: 'over 220' }], betText: 'Lakers total' }])).toEqual(['lakers ml']);
    expect(hits([pick('lakers ml')], [{ legs: [{ selection: 'Suns ML' }], betText: 'against the lakers' }])).toEqual([]);
  });

  it('the same day only; a pick with no day has none to share', () => {
    expect(hits([pick('zion a', '2026-12-21'), pick('zion b'), pick('zion c', '')], [named('Zion')])).toEqual(['zion b']);
  });

  it('its day is over at 5 a.m., not at midnight', () => {
    const p = pick('zion pts');
    expect(notPlaced(p, todayISO(new Date(2026, 11, 22, 23, 0)))).toBe(false);
    expect(notPlaced(p, todayISO(new Date(2026, 11, 23, 4, 59)))).toBe(false);
    expect(notPlaced(p, todayISO(new Date(2026, 11, 23, 5, 0)))).toBe(true);
    expect(notPlaced(pick('no day', ''), '2030-01-01')).toBe(false);
  });

  it('says what came off', () => {
    expect(offPlanText([pick('zion pts')])).toBe("'zion pts' off the plan");
    expect(offPlanText([pick('zion pts'), pick('trae ass')])).toBe("'zion pts' and 'trae ass' off the plan");
  });
});
