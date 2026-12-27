// BT-81: one day's cards read from the database equal what "Copy cards" builds from every bet, without reading every bet.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { betNames } from '@/lib/autocomplete';
import { betCards } from '@/lib/cards';
import { dayCards, dayRows, DAY_CARDS_API, type DayCard } from '@/lib/dayCards';
import { toDutchNotes } from '@/lib/dutchNotes';
import type { MoneyScope } from '@/lib/money';
import { byMoney } from '@/lib/scope';
import type { Bet } from '@/lib/types';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-daycards-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'test.db').replace(/\\/g, '/')}`;
process.env.NBA_SCHEDULE_FILE = 'tests/fixtures/nba-schedule.json';

const db = await import('@/lib/server/db');
const { validateBet } = await import('@/lib/validate');
const { GET } = await import('@/app/api/cards/route');

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const D0 = '2026-11-19';
const D1 = '2026-11-20';
const D2 = '2026-11-21';
const FAR = '2026-10-01';

const input = (over: Record<string, unknown> = {}) => {
  const v = validateBet({ stake: 100, odds: 2, result: 'pending', placedDate: D1, gameDate: D1, book: 'Betano', betText: 'lakers ml', legs: [{ sport: 'Basketball', game: 'Lakers vs Celtics', selection: 'Lakers' }], ...over });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};
const add = (over: Record<string, unknown> = {}) => db.createBet(input(over));
const settle = (b: Bet, result: string) => db.updateBet(b, input({ ...b, result }));

/** What "Copy cards" builds for a day in the app, which holds every bet. */
async function fromEveryBet(date: string, unitsView: boolean, money: MoneyScope = 'real') {
  const all = await db.listBets();
  return betCards(dayRows(byMoney(all, money), date), { unitsView, names: betNames(all), dutchNotes: toDutchNotes(await db.listDutchNotes()), all });
}
const answer = async (date: string, unitsView = false, money?: MoneyScope) => dayCards(date, { ...(await db.readDay(date)), unitsView, money });
/** The cards as "Copy cards" draws them: without BT-99's settled / net, BT-145's banked BT-158's notes and confidence, and BT-239's ladder status. */
const drawn = async (date: string, unitsView = false, money?: MoneyScope) => (await answer(date, unitsView, money)).cards.map((c) => {
    const { settled, net, banked, notes, confidence, confidenceAt, ladder, legs, ...drawn } = c;
    void [settled, net, banked, notes, confidence, confidenceAt, ladder, legs];
    return { ...drawn, lines: drawn.lines.map(({ banked: b, notes: n, confidence: k, confidenceAt: at, ...l }) => (void [b, n, k, at], l)) };
  });

let plain: Bet;
let far: Bet;

beforeAll(async () => {
  // the proper spelling is only known from another day's bet
  await add({ placedDate: D0, gameDate: D0, betText: 'McCain 20+ pts', legs: [{ sport: 'Basketball', game: 'Sixers vs Knicks', selection: 'McCain 20+ pts' }] });
  far = await add({ placedDate: FAR, gameDate: FAR, betText: 'far away bet' });
  plain = await add({ betText: 'Mccain 25+ pts', label: 'Good read', noBrainer: true, legs: [{ sport: 'Basketball', game: 'Sixers vs Nets', selection: 'Mccain 25+ pts', actual: '27' }] });
  await add({
    type: 'combination',
    odds: 3.4,
    betText: 'combo',
    legs: [
      { sport: 'Basketball', game: 'Nuggets vs Lakers', selection: 'Jokic 12+ ass', odds: 1.8, result: 'won', actual: '13' },
      { sport: 'Football', game: 'Flamengo vs Palmeiras', selection: 'Flamengo ML', odds: 1.9 },
    ],
  });
  // a dutch with its own label
  await db.createBets([input({ dutchId: 'd-plain', betText: 'Split A', odds: 3, stake: 40, unitSize: 20 }), input({ dutchId: 'd-plain', betText: 'Split B', odds: 4, stake: 30, unitSize: 20 })]);
  await db.patchDutchNote('d-plain', { label: 'injury' });
  // a rollover over two days, with its own label
  await add({ rolloverId: 'ro-two', betText: 'Celtics ML', result: 'won', banked: true, odds: 1.5, stake: 50 });
  await add({ rolloverId: 'ro-two', betText: 'Knicks ML', odds: 1.4, stake: 75, placedDate: D2, gameDate: D2 });
  await db.patchDutchNote('ro-two', { label: 'hot streak' });
  // a ladder over two days
  const ladder = { goalRungs: 3, goalAmount: null, taken: false };
  await add({ rolloverId: 'ro-ladder', betText: 'Rung one', result: 'won', banked: true, ladder });
  await add({ rolloverId: 'ro-ladder', betText: 'Rung two', stake: 200, ladder, placedDate: D2, gameDate: D2 });
  // a dutch whose winning split started a shot that goes on the next day: the whole block sits on the later day
  await db.createBets([input({ dutchId: 'd-shot', betText: 'Shot split A', odds: 2.5, stake: 60, result: 'won', rolloverId: 'ro-shot', banked: true }), input({ dutchId: 'd-shot', betText: 'Shot split B', odds: 2.5, stake: 60, result: 'lost' })]);
  await add({ rolloverId: 'ro-shot', betText: 'Shot second bet', odds: 1.6, stake: 150, placedDate: D2, gameDate: D2 });
  await add({ betText: 'Cashed out', result: 'cash-out', cashout: 140 });
  await add({ betText: 'Bonus bet', money: 'bonus', stake: 25, unitSize: 25, label: 'fun' });
  await add({ betText: 'Hypothetical bet', money: 'hypothetical', stake: 10, unitSize: 10 });
  await db.saveLabelTones({ 'good read': 'positive', fun: 'neutral', 'not on any card': 'positive' });
});

describe('one day read from the database', () => {
  it.each([D0, D1, D2])('the cards of %s are the ones built from every bet, in money and in units', async (date) => {
    for (const units of [false, true]) {
      const want = await fromEveryBet(date, units);
      expect(want.length).toBeGreaterThan(0);
      expect(await drawn(date, units)).toEqual(want);
    }
    // the money shown follows the app's switch: Real unless asked otherwise
    for (const money of ['bonus', 'hypothetical', 'both'] as const) expect(await drawn(date, false, money)).toEqual(await fromEveryBet(date, false, money));
  });

  it('BT-145: what is banked is the same read from the day alone as from every bet', async () => {
    const bets = await db.listBets();
    const banked = (cards: DayCard[]) => cards.map((c) => [c.key, c.banked, c.lines.map((l) => l.banked)]);
    for (const date of [D0, D1, D2]) expect(banked((await answer(date)).cards)).toEqual(banked(dayCards(date, { bets }).cards));
  });

  it('the day holds every kind of card, with the name casing known from another day', async () => {
    const d1 = await answer(D1);
    expect(d1.cards.map((c) => c.kind).sort()).toEqual(['bet', 'bet', 'bet', 'bet', 'dutch']);
    expect(d1.cards.find((c) => c.key === `bet:${plain.id}`)).toMatchObject({ title: 'McCain 25+ pts', label: 'Good read', noBrainer: true, actual: '27' });
    expect(d1.cards.find((c) => c.kind === 'dutch')).toMatchObject({ title: 'Split A / Split B', count: '×2', label: 'injury' });
    expect(d1.money).toBe('real');
    expect(d1.cards.map((c) => c.title)).not.toContain('Hypothetical bet');
    expect((await answer(D1, false, 'both')).cards.map((c) => c.title)).toContain('Hypothetical bet');
    expect((await answer(D1, false, 'hypothetical')).cards.map((c) => c.title)).toEqual(['Hypothetical bet']);
    // the rollover, the ladder and the dutch with its shot sit on their latest day, with the bets of the day before
    const d2 = await answer(D2);
    expect(d2.cards.map((c) => [c.kind, c.lines.length]).sort()).toEqual([['dutch', 2], ['ladder', 2], ['rollover', 2], ['rollover', 2]]);
    expect(d2.cards.find((c) => c.key === 'rollover:ro-two')).toMatchObject({ label: 'hot streak' });
  });

  it('reads the day and its groups, not every bet', async () => {
    const day = await db.readDay(D1);
    expect(day.bets.map((b) => b.id)).not.toContain(far.id);
    expect(day.bets.every((b) => b.gameDate === D1 || b.dutchId || b.rolloverId)).toBe(true);
    expect(day.bets.length).toBeLessThan((await db.listBets()).length);
  });

  it('gives the tones of the labels on the cards only', async () => {
    expect((await answer(D1)).labelTones).toEqual({ fun: 'neutral', 'good read': 'positive' });
  });

  it('a day with no bets answers an empty list', async () => {
    expect(await answer('2031-01-01')).toMatchObject({ api: DAY_CARDS_API, date: '2031-01-01', cards: [], labelTones: {} });
  });

  it('the stamp changes on a settle and stays the same otherwise', async () => {
    const before = (await answer(D1)).stamp;
    expect((await answer(D1)).stamp).toBe(before);
    // another day's bet settled, and a note the answer does not hold
    await settle(far, 'won');
    plain = await db.updateBet(plain, input({ ...plain, liveAnalysis: 'a note' }));
    expect((await answer(D1)).stamp).toBe(before);
    expect((await answer(D1, true)).stamp).not.toBe(before);
    plain = await settle(plain, 'won');
    const after = (await answer(D1)).stamp;
    expect(after).not.toBe(before);
    await settle(plain, 'pending');
    expect((await answer(D1)).stamp).toBe(before);
  });
});

describe('GET /api/cards', () => {
  const get = (query: string, headers: Record<string, string> = {}) => GET(new Request(`http://localhost/bets/api/cards${query}`, { headers }));

  it('answers the day, and 304 with no body once the reader holds that stamp', async () => {
    const res = await get(`?date=${D1}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual(await answer(D1));
    expect(res.headers.get('etag')).toBe(`"${body.stamp}"`);
    const again = await get(`?date=${D1}`, { 'If-None-Match': `"${body.stamp}"` });
    expect(again.status).toBe(304);
    expect(await again.text()).toBe('');
    expect((await (await get(`?date=${D1}&units=1`)).json()).unitsView).toBe(true);
  });

  it('a missing or wrong date is a 400', async () => {
    for (const q of ['', '?date=20/11/2026', '?date=2026-02-31', `?date=${D1}&money=euros`]) expect((await get(q)).status).toBe(400);
  });
});

describe('BT-250: a won bet and the ladder its winnings started, on different days', () => {
  it('are read together, whichever is on the day', async () => {
    const [A, B, C] = ['2026-09-01', '2026-09-02', '2026-09-03'];
    const won = await add({ betText: 'Won one', stake: 100, odds: 3, result: 'won', placedDate: A, gameDate: A });
    const source = { kind: 'bet-win', of: 'bet', id: won.id };
    await add({ betText: 'Rung', stake: 200, result: 'lost', rolloverId: 'ro-winnings', ladder: { goalRungs: null, goalAmount: null, taken: false }, source, placedDate: B, gameDate: B });
    const nets = async (day: string) => dayCards(day, await db.readDay(day)).cards.map((c) => c.net);
    // 200 won, moved to the ladder, lost there: it is off one day only
    expect([await nets(A), await nets(B)]).toEqual([[0], [0]]);
    // waiting for its first bet
    const other = await add({ betText: 'Won two', stake: 100, odds: 3, result: 'won', placedDate: C, gameDate: C });
    expect(await nets(C)).toEqual([200]);
    await db.saveLadderSeed({ id: 'ro-w2', amount: 200, money: 'real', book: '', source: { kind: 'bet-win', of: 'bet', id: other.id }, goalRungs: null, goalAmount: null, createdAt: '2026-09-04T00:00:00.000Z' });
    expect(await nets(C)).toEqual([0]);
  });
});
