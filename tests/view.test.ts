// BT-26: the Bets page's tabs and keyboard selection.
import { describe, expect, it } from 'vitest';
import { moveKey, nextKey, openParts, parseTab, rowKeys, tabBets, tabDays } from '@/lib/view';
import type { Bet } from '@/lib/types';

let n = 0;
const bet = (over: Partial<Bet> = {}): Bet => ({
  id: `b${++n}`,
  noBrainer: false,
  book: '',
  placedDate: '2026-11-20',
  gameDate: '2026-11-20',
  type: 'solo',
  situation: 'pregame',
  stake: 10,
  odds: 2,
  result: 'pending',
  cashout: null,
  preAnalysis: '',
    liveAnalysis: '',
  postAnalysis: '',
  betText: '',
  legs: [],
  money: 'real',
  label: '',
  dutchId: null,
  rolloverId: null,
  banked: false,
  wouldHave: null,
  unitSize: null,
  ladder: null,
  createdAt: `2026-11-20T00:00:${String(n).padStart(2, '0')}Z`,
  updatedAt: '',
  ...over,
});
const TODAY = '2026-11-23';

describe('tabs', () => {
  // newest first, as the app loads them
  const future = bet({ placedDate: '2026-11-22', gameDate: '2026-11-25' });
  const d1 = bet({ placedDate: '2026-11-21', gameDate: '2026-11-21', dutchId: 'd', result: 'won' });
  const d2 = bet({ placedDate: '2026-11-21', gameDate: '2026-11-21', dutchId: 'd' });
  const won = bet({ placedDate: '2026-11-20', result: 'won' });
  const old = bet({ placedDate: '2026-11-19', gameDate: '2026-11-19' });
  const bets = [future, d1, d2, won, old];

  it('All: every row under its game date, latest game first', () => {
    const days = tabDays(bets, 'all', TODAY);
    expect(days.map((d) => d.date)).toEqual(['2026-11-25', '2026-11-21', '2026-11-20', '2026-11-19']);
    expect(rowKeys(days)).toEqual([`bet:${future.id}`, 'dutch:d', `bet:${won.id}`, `bet:${old.id}`]);
  });

  it('All: a bet added last for an earlier game goes under that game day, not on top', () => {
    const late = bet({ placedDate: '2026-11-23', gameDate: '2026-11-19' });
    const days = tabDays([late, ...bets], 'all', TODAY);
    expect(days.map((d) => d.date)).toEqual(['2026-11-25', '2026-11-21', '2026-11-20', '2026-11-19']);
    // the newest-added stays first within its day
    expect(days.at(-1)!.rows.map((r) => (r.kind === 'bet' ? r.bet.id : ''))).toEqual([late.id, old.id]);
  });

  it('Upcoming: pending rows with no bet due yet, soonest game first, under the game date', () => {
    const later = bet({ placedDate: '2026-11-22', gameDate: '2026-11-30' });
    const days = openParts([later, ...bets], TODAY).later;
    expect(days.map((d) => d.date)).toEqual(['2026-11-25', '2026-11-30']);
    expect(rowKeys(days)).toEqual([`bet:${future.id}`, `bet:${later.id}`]);
  });

  it('To settle, Upcoming and Banked never share a row, and together hold every open row', () => {
    const shot = [bet({ rolloverId: 'r1', banked: true, result: 'won' })];
    const all = [...bets, ...shot];
    const keys = [...rowKeys(openParts(all, TODAY, false).ready), ...rowKeys(openParts(all, TODAY, false).later), ...rowKeys(tabDays(all, 'banked', TODAY, false))];
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.sort()).toEqual([`bet:${future.id}`, 'dutch:d', `bet:${old.id}`, 'rollover:r1'].sort());
  });

  it('a dutch with one split due is on To settle only, even if another split is later', () => {
    const a = bet({ dutchId: 'x', gameDate: '2026-11-22' });
    const b = bet({ dutchId: 'x', gameDate: '2026-11-28' });
    expect(rowKeys(openParts([a, b], TODAY).ready)).toEqual(['dutch:x']);
    expect(rowKeys(openParts([a, b], TODAY).later)).toEqual([]);
  });

  it('BT-95: the old ?tab=settle, ?tab=upcoming and ?tab=pending open Open', () => {
    expect(parseTab('pending')).toBe('open');
    expect(parseTab('settle')).toBe('open');
    expect(parseTab('upcoming')).toBe('open');
    expect(parseTab('open')).toBe('open');
    expect(parseTab('settled')).toBe('settled');
    expect(parseTab('banked')).toBe('banked');
    expect(parseTab('nope')).toBe('all');
    expect(parseTab(null)).toBe('all');
  });

  it('To settle: game date today or earlier, oldest first, under the game date', () => {
    const days = openParts(bets, TODAY).ready;
    expect(days.map((d) => d.date)).toEqual(['2026-11-19', '2026-11-21']);
    expect(rowKeys(days)).toEqual([`bet:${old.id}`, 'dutch:d']);
  });
});

describe('selection', () => {
  const keys = ['a', 'b', 'c'];
  it('arrows move inside the list; nothing selected starts at the first row', () => {
    expect(moveKey(keys, null, 1)).toBe('a');
    expect(moveKey(keys, 'a', 1)).toBe('b');
    expect(moveKey(keys, 'c', 1)).toBe('c');
    expect(moveKey(keys, 'a', -1)).toBe('a');
    expect(moveKey([], 'a', 1)).toBeNull();
  });
  it('after settling, the row below (the one above for the last)', () => {
    expect(nextKey(keys, 'a')).toBe('b');
    expect(nextKey(keys, 'c')).toBe('b');
    expect(nextKey(['a'], 'a')).toBeNull();
  });
});

describe('a cash-out never vanishes from the To settle / Upcoming tabs', () => {
  // the app's day starts at 05:00 local; noon UTC is the same day in every zone the tests run in
  const now = `${TODAY}T12:00:00.000Z`;
  const cashed = bet({ result: 'cash-out', cashout: 111, stake: 100, updatedAt: now });
  const older = bet({ result: 'cash-out', cashout: 50, updatedAt: '2026-11-10T12:00:00.000Z' });
  const won = bet({ result: 'won', updatedAt: now });
  const open = bet();
  const soon = bet({ gameDate: '2026-11-28' });
  const cashedSoon = bet({ gameDate: '2026-11-28', result: 'cash-out', cashout: 111, stake: 100, updatedAt: now });
  const bets = [cashed, older, won, open, soon, cashedSoon];
  const ids = (part: 'later' | 'ready', keep?: boolean) => tabBets(openParts(bets, TODAY, keep)[part]).map((b) => b.id).sort();

  it('keeps a bet cashed out today on its own tab (by game date), not older cash-outs or other results', () => {
    expect(ids('ready')).toEqual([cashed.id, open.id].sort());
    expect(ids('later')).toEqual([soon.id, cashedSoon.id].sort());
  });
  it('the tab counts still count only what is pending', () => {
    expect(ids('ready', false)).toEqual([open.id]);
    expect(ids('later', false)).toEqual([soon.id]);
  });
  it('a dutch with a split cashed out today stays on To settle', () => {
    const a = bet({ dutchId: 'd1', result: 'cash-out', cashout: 111, updatedAt: now });
    const b = bet({ dutchId: 'd1', result: 'lost', updatedAt: now });
    expect(tabBets(openParts([a, b], TODAY).ready).map((x) => x.id).sort()).toEqual([a.id, b.id].sort());
  });
  it('leaves both tabs once its woulda won / lost is set', () => {
    const done = bet({ result: 'cash-out', cashout: 111, stake: 100, updatedAt: now, wouldHave: 'lost' });
    expect(tabBets(openParts([done, soon], TODAY).later).map((x) => x.id)).toEqual([soon.id]);
    expect(tabBets(openParts([done, open], TODAY).ready).map((x) => x.id)).toEqual([open.id]);
  });
  it('a settled shot whose cash-out has its woulda set leaves Upcoming', () => {
    const b1 = bet({ rolloverId: 'r1', result: 'won', updatedAt: now });
    const b2 = bet({ rolloverId: 'r1', result: 'cash-out', cashout: 185, updatedAt: now, wouldHave: 'lost' });
    expect(tabBets(openParts([b1, b2], TODAY).later)).toEqual([]);
  });
});

describe('BT-95: the Open and Settled tabs', () => {
  const due = bet({ gameDate: '2026-11-22' });
  const dueToday = bet({ gameDate: TODAY });
  const nextWeek = bet({ gameDate: '2026-11-30' });
  const tomorrow = bet({ gameDate: '2026-11-24' });
  const won = bet({ gameDate: '2026-11-21', result: 'won' });
  const lost = bet({ gameDate: '2026-11-22', result: 'lost' });
  const shot = bet({ rolloverId: 'r9', banked: true, result: 'won' });
  const all = [due, dueToday, nextWeek, tomorrow, won, lost, shot];

  it('Open: the bets ready to settle first (oldest first), then the later ones (soonest first), each day marked with its group', () => {
    const days = tabDays(all, 'open', TODAY);
    expect(days.map((d) => [d.section, d.date])).toEqual([
      ['ready', '2026-11-22'],
      ['ready', TODAY],
      ['later', '2026-11-24'],
      ['later', '2026-11-30'],
    ]);
    expect(rowKeys(days)).toEqual([`bet:${due.id}`, `bet:${dueToday.id}`, `bet:${tomorrow.id}`, `bet:${nextWeek.id}`]);
    // the same rows, in the same order, as To settle and Upcoming had
    const p = openParts(all, TODAY);
    expect(rowKeys(days)).toEqual([...rowKeys(p.ready), ...rowKeys(p.later)]);
  });

  it('Open with nothing ready has only the Later group (and the other way round)', () => {
    expect(tabDays([nextWeek], 'open', TODAY).map((d) => d.section)).toEqual(['later']);
    expect(tabDays([due], 'open', TODAY).map((d) => d.section)).toEqual(['ready']);
  });

  it('Settled: every settled row, latest game first, never a pending bet or an open shot', () => {
    const days = tabDays(all, 'settled', TODAY);
    expect(rowKeys(days)).toEqual([`bet:${lost.id}`, `bet:${won.id}`]);
    expect(days.every((d) => d.section === undefined)).toBe(true);
  });

  it('a settled dutch is on Settled; one with a split pending is on Open', () => {
    const a = bet({ dutchId: 'sd', result: 'won' });
    const b = bet({ dutchId: 'sd', result: 'lost' });
    const c = bet({ dutchId: 'pd', result: 'lost' });
    const d = bet({ dutchId: 'pd' });
    expect(rowKeys(tabDays([a, b, c, d], 'settled', TODAY))).toEqual(['dutch:sd']);
    expect(rowKeys(tabDays([a, b, c, d], 'open', TODAY))).toEqual(['dutch:pd']);
  });
});

// BT-106: a rollover whose second bet is a two-split dutch, both splits pending, is ONE row on Open (two rows with one
// key made the page show a stale copy, so W / L on its splits seemed to do nothing)
describe('BT-106: a shot with a dutch leg pending', () => {
  const first = bet({ rolloverId: 'r1', result: 'won', banked: true });
  const s1 = bet({ rolloverId: 'r1', dutchId: 'd1' });
  const s2 = bet({ rolloverId: 'r1', dutchId: 'd1' });
  it('is one row on Open and counts once', async () => {
    const { settleCount } = await import('@/lib/view');
    expect(rowKeys(openParts([s2, s1, first], TODAY).ready)).toEqual(['rollover:r1']);
    expect(rowKeys(tabDays([s2, s1, first], 'open', TODAY))).toEqual(['rollover:r1']);
    expect(settleCount([s2, s1, first], TODAY)).toBe(1);
  });
});
