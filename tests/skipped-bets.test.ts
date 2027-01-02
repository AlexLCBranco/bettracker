// BT-146: skipped bets: read, settled as "would have", shown on their day or in their ladder, and in no total.
import { describe, expect, it } from 'vitest';
import { newForm } from '@/lib/form';
import { NO_FILTERS } from '@/lib/filters';
import { chainSummary, ladderProgress } from '@/lib/rollover';
import { formFromSkip, formToSkip, skipPick } from '@/lib/skipForm';
import { checkSkipped, looseSkips, nextSkipResult, readSkipped, skipReasons, skipReport, skipsByRung, skipsShown, SKIP_RESULT_LABEL, SKIP_STARTERS, withSkips, type SkippedBet } from '@/lib/skippedBets';
import { summarize } from '@/lib/stats';
import { buildExport, parseImport, toCSV } from '@/lib/transfer';
import { NO_UNITS } from '@/lib/units';
import { rowKeys, tabBets, tabDays } from '@/lib/view';
import { bet, leg } from './helpers';

const today = '2026-12-21';
const form = newForm({ book: 'Bet365', sport: 'NBA', situation: 'pregame', type: 'solo' }, today);
let n = 0;
function skip(over: Partial<SkippedBet> = {}, day = today, why = 'Odds melted', text = `Skip ${n}`): SkippedBet {
  const v = formToSkip({ ...form, betText: text, stake: '50', odds: '1.9', gameDate: day.split('-').reverse().join('/') }, why, NO_UNITS, { id: `s${n}`, ladder: null, after: null, createdAt: `2026-12-21T12:00:${String(n++).padStart(2, '0')}.000Z` });
  if (!v.ok) throw new Error(v.error);
  return { ...v.value, ...over };
}

describe('skipped bets (BT-146)', () => {
  it('needs a why and a bet; stake and odds can be left out, and come back empty in the form', () => {
    expect(formToSkip({ ...form, betText: 'Lakers ML' }, ' ', NO_UNITS)).toMatchObject({ ok: false, error: 'Say why you skipped it' });
    expect(formToSkip(form, 'melted', NO_UNITS)).toMatchObject({ ok: false, error: 'Say which bet you skipped' });
    expect(formToSkip({ ...form, betText: 'x', result: 'cash-out' }, 'melted', NO_UNITS).ok).toBe(false);
    const v = formToSkip({ ...form, betText: 'Lakers ML', noBrainer: true, label: 'melted' }, ' odds  melted ', { ...NO_UNITS, real: 25 });
    if (!v.ok) throw new Error(v.error);
    expect(v.value).toMatchObject({ why: 'odds melted', result: 'pending', bet: { stake: null, odds: null, noBrainer: true, label: 'melted', unitSize: 25, legs: [{ odds: null }] } });
    expect(formFromSkip(v.value)).toMatchObject({ stake: '', odds: '', betText: 'Lakers ML', noBrainer: true });
    // stored and read again: the same
    expect(readSkipped(JSON.parse(JSON.stringify(v.value)))).toEqual(v.value);
    expect(checkSkipped({ ...v.value, id: 'a b' }).ok).toBe(false);
  });

  it('never keeps anything that ties it to money or to other bets', () => {
    const s = skip();
    expect(readSkipped({ ...s, bet: { ...s.bet, rolloverId: 'ro', dutchId: 'du', banked: true, bankOnWin: true, result: 'won' } })!.bet).toMatchObject({ rolloverId: null, dutchId: null, banked: false, bankOnWin: false, ladder: null, result: 'pending' });
  });

  it('settling says what would have happened; the same mark again clears it', () => {
    const won = nextSkipResult('pending', 'won');
    expect(SKIP_RESULT_LABEL[won]).toBe('Woulda won');
    expect(SKIP_RESULT_LABEL[nextSkipResult(won, 'lost')]).toBe('Woulda lost');
    expect(nextSkipResult('lost', 'lost')).toBe('pending');
  });

  it('changes no total: the days keep their bets, counts, nets and keys', () => {
    const bets = [bet({ gameDate: today, result: 'won' }), bet({ gameDate: '2026-12-19', result: 'lost' })];
    const days = tabDays(bets, 'all', today);
    const before = JSON.stringify(days);
    const out = withSkips(days, [skip({ result: 'won' }), skip({ result: 'lost' }, '2026-12-20'), skip({}, '2026-12-01')], 'all', today);
    expect(out.map((d) => [d.date, d.rows.length, d.count, d.skipped?.length ?? 0])).toEqual([[today, 1, 1, 1], ['2026-12-20', 0, 0, 1], ['2026-12-19', 1, 1, 0], ['2026-12-01', 0, 0, 1]]);
    expect(out[0]!.nets).toEqual(days[0]!.nets);
    expect(out[0]!.record).toEqual(days[0]!.record);
    expect(out[1]!.nets).toEqual([]);
    expect(rowKeys(out)).toEqual(rowKeys(days));
    expect(summarize(tabBets(out))).toEqual(summarize(bets));
    expect(JSON.stringify(days)).toBe(before);
  });

  it('Open holds the ones with no result, ready or later; Settled the others; Today the ones of today’s games; Banked none', () => {
    const skips = [skip({ id: 'due' }, '2026-12-20'), skip({ id: 'next' }, '2026-12-25'), skip({ id: 'done', result: 'won' }, '2026-12-20')];
    const at = (tab: Parameters<typeof withSkips>[2], list = skips, days = tabDays([], tab, today)) => withSkips(days, list, tab, today).map((d) => [d.section ?? '', d.date, (d.skipped ?? []).map((s) => s.id).join()]);
    expect(at('open')).toEqual([['ready', '2026-12-20', 'due'], ['later', '2026-12-25', 'next']]);
    expect(at('settled')).toEqual([['', '2026-12-20', 'done']]);
    expect(at('banked')).toEqual([]);
    const older = skip({ id: 'older' });
    older.bet = { ...older.bet, placedDate: '2026-12-18' };
    expect(at('today', [older, skip({ id: 'now' })])).toEqual([['', today, 'now'], ['finishing', today, 'older']]);
    // BT-378: skipped today, its game on another day
    expect(at('today', skips)).toEqual([]);
  });

  it('the money, dates and search find it; a Result filter is about placed bets', () => {
    const s = skip({}, today, 'Ladder too big', 'Pacers ML');
    const h = skip();
    h.bet = { ...h.bet, money: 'hypothetical' };
    const ids = (scope: Parameters<typeof skipsShown>[1], f = {}) => skipsShown([s, h], scope, { ...NO_FILTERS, ...f }).map((x) => x.id);
    expect(ids('real')).toEqual([s.id]);
    expect(ids('hypothetical')).toEqual([h.id]);
    expect(ids('both', { from: '2026-12-22' })).toEqual([]);
    expect(ids('both', { text: 'too big' })).toEqual([s.id]);
    expect(ids('both', { text: 'pacers' })).toEqual([s.id]);
    expect(ids('both', { result: 'won' })).toEqual([]);
  });

  it('on a ladder: after the rung it would have followed, and the ladder is as it was', () => {
    const ladder = { goalRungs: null, goalAmount: 1000, taken: false };
    const chain = [1, 2].map((i) => bet({ id: `r${i}`, rolloverId: 'ro', ladder, stake: 100 * i, odds: 2, result: i === 1 ? 'won' : 'pending', createdAt: `2026-12-2${i}T10:00:00.000Z` }));
    const was = JSON.stringify([chainSummary(chain), ladderProgress(chain)]);
    const v = skipPick({ id: 'p', selection: 'Celtics ML', odds: 1.5, date: '' }, 'Ladder too big', { ladder: { id: 'ro', after: 'r1' }, book: 'Bet365', sport: 'NBA', money: 'real', noBrainer: true }, NO_UNITS);
    if (!v.ok) throw new Error(v.error);
    expect(v.value).toMatchObject({ ladder: 'ro', after: 'r1', bet: { rolloverId: null, stake: null, odds: 1.5, noBrainer: true, betText: 'Celtics ML' } });
    const of = (all: SkippedBet[], c = chain) => [...skipsByRung(all, 'ro', c)].map(([i, l]) => [i, l.length]);
    expect(of([v.value])).toEqual([[0, 1]]);
    // that rung is gone: by when it was skipped
    expect(of([{ ...v.value, after: 'gone', createdAt: '2026-12-23T10:00:00.000Z' }])).toEqual([[1, 1]]);
    expect(of([{ ...v.value, after: 'gone', createdAt: '2026-12-01T10:00:00.000Z' }])).toEqual([[0, 1]]);
    expect(JSON.stringify([chainSummary(chain), ladderProgress(chain)])).toBe(was);
    // in its ladder, not on its day too; on its day once the ladder is gone
    expect(looseSkips([v.value], chain)).toEqual([]);
    expect(looseSkips([v.value], [])).toHaveLength(1);
  });

  it('offers the whys typed before, newest first, then the starters', () => {
    const all = [skip({ why: 'Line moved' }), skip({ why: 'Too late' }), skip({ why: 'line moved' }), skip({ why: 'odds melted' })];
    expect(skipReasons(all)).toEqual(['odds melted', 'line moved', 'Too late', 'Ladder too big for this bet']);
    expect(skipReasons([])).toEqual(SKIP_STARTERS);
    expect(skipReasons(all, 'late')).toEqual(['Too late']);
  });

  it('Analytics: how many would have won, by why', () => {
    const r = skipReport([skip({ result: 'won' }), skip({ result: 'lost', why: 'odds MELTED' }), skip({ why: 'Too late', result: 'won' }), skip({})]);
    expect(r).toMatchObject({ count: 4, won: 2, lost: 1, reasons: [{ count: 3, won: 1, lost: 1 }, { why: 'Too late', count: 1, won: 1, lost: 0 }] });
  });

  it('in the JSON backup, never in the CSV or among its bets', () => {
    const bets = [bet({ betText: 'Placed', legs: [leg()] })];
    const s = skip({}, today, 'melted', 'Not placed');
    const file = buildExport(bets, '1.0.0', undefined, [], [], [], [], [], [], {}, undefined, [], [], [s]);
    expect(file.bets).toHaveLength(1);
    expect(parseImport(JSON.parse(JSON.stringify(file)))).toMatchObject({ ok: true, bets: [{}], skippedBets: [s] });
    expect(parseImport(JSON.parse(JSON.stringify(buildExport(bets, '1.0.0'))))).toMatchObject({ ok: true, skippedBets: [] });
    expect(toCSV(bets)).not.toContain('Not placed');
  });
});
