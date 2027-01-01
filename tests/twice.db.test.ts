// BT-212: a no brainer logged twice with one save.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, expect, it, describe, vi } from 'vitest';
import { betCards } from '@/lib/cards';
import { dayCards } from '@/lib/dayCards';
import { countBets, groupRows, rowBets, type BetRow } from '@/lib/dutch';
import { DAY_ORDERS, orderRows } from '@/lib/dayOrder';
import { cardAmounts, panelRows } from '@/lib/dayPanel';
import { formatMoney, profit } from '@/lib/money';
import { planSplit } from '@/lib/splitShot';
import { summarize } from '@/lib/stats';
import { dayGroups, mergeHalves } from '@/lib/table';
import { buildExport, parseImport } from '@/lib/transfer';
import { findTwin, mirrorPatch, pairInputs, tied, twiceText, twinGroup, twinsOf } from '@/lib/twice';
import type { Bet, BetInput } from '@/lib/types';
import { validateBet } from '@/lib/validate';
import { bet, dutchBets } from './helpers';

vi.mock('server-only', () => ({}));
process.env.TURSO_DATABASE_URL = `file:${join(mkdtempSync(join(tmpdir(), 'bt212-')), 't.db').replace(/\\/g, '/')}`;
let api: typeof import('@/app/api/bets/route');
let one: typeof import('@/app/api/bets/[id]/route');
let notes: typeof import('@/app/api/card-notes/route');
let db: typeof import('@/lib/server/db');
beforeAll(async () => {
  [api, one, notes, db] = await Promise.all([import('@/app/api/bets/route'), import('@/app/api/bets/[id]/route'), import('@/app/api/card-notes/route'), import('@/lib/server/db')]);
});

const input = (b: Bet): BetInput => {
  const v = validateBet(b);
  if (!v.ok) throw new Error(v.error);
  return v.value;
};
/** As the server makes them. */
const made = (inputs: BetInput[]): Bet[] => inputs.map((x, i) => bet({ ...x, legs: x.legs.map((l, k) => ({ ...l, id: `l${i}-${k}` })), createdAt: `2026-12-24T10:00:00.00${i}Z` }));
const nb = (over: Partial<Bet> = {}) => bet({ noBrainer: true, betText: 'wemby 30 pts', odds: 1.6, ...over });
const drawn = (all: Bet[], n = {}) => dayGroups(groupRows(all)).flatMap((d) => mergeHalves(d.rows, all, n));
/** The table's rows; " x2" on each one that has the chip. */
const shape = (all: Bet[], n = {}) => drawn(all, n).map((x) => `${x.row.kind}${twinsOf(rowBets(x.row)[0], all, n) ? ' x2' : ''}`);
const change = (all: Bet[], id: string, over: Partial<Bet>) => all.map((b) => (b.id === id ? { ...b, ...over } : b));

describe('the pair made from one form', () => {
  it('two bets the same but for their tie, two rows and counted as two', () => {
    const [a, b] = pairInputs([input(nb())]);
    expect(a!.pair).toEqual({ id: b!.pair!.id, n: 1 });
    expect(b!.pair!.n).toBe(2);
    expect({ ...a, pair: null }).toEqual({ ...b, pair: null });
    const all = made([a!, b!]);
    expect(shape(all)).toEqual(['bet x2', 'bet x2']);
    expect(drawn(all).some((x) => x.twin)).toBe(false);
    expect(dayGroups(groupRows(all))[0]!.count).toBe(2);
    expect(countBets(all).count).toBe(2);
  });

  it('a dutch: the second has its own dutch id, each split its own tie', () => {
    const all = made(pairInputs(dutchBets('d', [{ noBrainer: true }, { noBrainer: true, odds: 3 }]).map(input)));
    expect(new Set(all.map((b) => b.dutchId)).size).toBe(2);
    expect(new Set(all.map((b) => b.pair!.id)).size).toBe(2);
    expect(shape(all)).toEqual(['dutch x2', 'dutch x2']);
    expect(countBets(all).count).toBe(2);
    expect(twinGroup('d', all)).toBe(all[2]!.dutchId);
  });

  it('every total is the one of two bets typed by hand', () => {
    for (const result of ['pending', 'won', 'lost'] as const) {
      const all = made(pairInputs([input(nb({ result }))]));
      const typed = [nb({ result }), nb({ result })];
      expect(summarize(all)).toEqual(summarize(typed));
      expect(countBets(all)).toEqual(countBets(typed));
    }
  });

  it('says what is staked', () => expect(twiceText(100, (n) => `${n / 100}u`)).toBe('2 bets of 1u = 2u'));
});

describe('the same, until anything differs', () => {
  const all = made(pairInputs([input(nb({ result: 'won' }))]));
  const [a, b] = all as [Bet, Bet];
  it.each<[string, Partial<Bet>]>([
    ['result', { result: 'lost' }],
    ['stake', { stake: 50 }],
    ['odds', { odds: 1.7 }],
    ['label', { label: 'mine' }],
    ['note', { postAnalysis: 'why' }],
    ['banked', { rolloverId: 'r', banked: true }],
    ['cash-out', { result: 'cash-out', cashout: 120 }],
    ['confidence', { confidence: 4 }],
    ['the real number', { legs: [{ ...b.legs[0]!, actual: '31' }] }],
    ['the bank tick', { bankOnWin: true }],
    ['its tie', { pair: null }],
  ])('%s', (_what, over) => {
    expect(shape(change(all, b.id, over)).filter((x) => !x.endsWith('x2'))).toHaveLength(2);
    expect(twinsOf(a, change(all, b.id, over))).toBeNull();
  });
  it('a picture on either one, or the other gone: no error', () => {
    for (const x of [a, b]) expect(shape(change(all, x.id, { pictures: { pre: 1, live: 0, post: 0 } as Bet['pictures'] }))).toEqual(['bet x2', 'bet x2']);
    expect(shape([b])).toEqual(['bet']);
  });
  it('both banked: tied; the next leg on one: not; on both: tied', () => {
    const banked = [{ ...a, rolloverId: 'r1', banked: true }, { ...b, rolloverId: 'r2', banked: true }];
    expect(shape(banked)).toEqual(['rollover x2', 'rollover x2']);
    const [n1, n2] = made(tied(input(nb({ rolloverId: 'r1', stake: 160 })), input(nb({ rolloverId: 'r2', stake: 160 }))));
    expect(shape([...banked, n1!])).toEqual(['rollover', 'rollover']);
    expect(shape([...banked, n1!, n2!])).toEqual(['rollover x2', 'rollover x2']);
    // BT-252: the next leg added from the second one's row
    const [m2, m1] = made(tied(input(nb({ rolloverId: 'r2', stake: 160 })), input(nb({ rolloverId: 'r1', stake: 160 }))));
    expect(shape([...banked, m1!, m2!])).toEqual(['rollover x2', 'rollover x2']);
    expect(betCards(groupRows([...banked, m1!, m2!]), { all: [...banked, m1!, m2!] })).toMatchObject([{ times: 2 }]);
    expect(shape(banked, { r1: { dutchId: 'r1', label: 'x' } })).toEqual(['rollover', 'rollover']);
  });
  it('a split of one: its half is nobody’s twin', () => {
    const big = [{ ...a, stake: 1000, rolloverId: 'r1', banked: true }, { ...b, stake: 1000, rolloverId: 'r2', banked: true }];
    const p = planSplit('r1', big);
    if (!p.ok) throw new Error(p.error);
    expect(p.put.filter((x) => x.pair)).toEqual([]);
    // the two halves are one row still (BT-149)
    const all = [...p.put, big[1]!];
    expect(shape(all)).toEqual(['rollover', 'rollover']);
    expect(drawn(all).filter((x) => x.twin)).toHaveLength(1);
  });
});

describe('an edit', () => {
  const [a, b] = made(pairInputs(dutchBets('d', [{ noBrainer: true }]).map(input))) as [Bet, Bet];
  it('is the twin’s too, but for whose bet it is', () => {
    expect(mirrorPatch(a, b, { result: 'won', dutchId: 'd', rolloverId: null })).toEqual({ result: 'won' });
    expect(mirrorPatch({ ...a, ladder: { goalRungs: null, goalAmount: null, taken: false, from: ['a'] } }, { ...b, ladder: { goalRungs: null, goalAmount: null, taken: false, from: ['b'] } }, { ladder: { goalRungs: null, goalAmount: 500, taken: false, from: ['a'] } })).toEqual({ ladder: { goalRungs: null, goalAmount: 500, taken: false, from: ['b'] } });
  });
  it('that moves one alone is not', () => {
    expect(mirrorPatch(a, b, { rolloverId: 'r', banked: true })).toBeNull();
    expect(mirrorPatch(a, b, { dutchId: null })).toBeNull();
    expect(mirrorPatch(a, b, { pair: null })).toBeNull();
  });
});

describe('two typed by hand', () => {
  const tie = (all: Bet[], ties: ReturnType<typeof findTwin>) => all.map((b) => ({ ...b, pair: ties?.find((t) => t.id === b.id)?.pair ?? b.pair }));
  it('are not tied until he says so', () => {
    const all = [nb(), nb({ createdAt: '2026-11-20T13:00:00.000Z' })];
    expect(shape(all)).toEqual(['bet', 'bet']);
    const tiedNow = tie(all, findTwin(all[1]!, all));
    expect(shape(tiedNow)).toEqual(['bet x2', 'bet x2']);
    // next to each other, whatever was logged between them, in every order of the day
    const day = dayGroups(groupRows([tiedNow[0]!, bet({ id: 'between' }), tiedNow[1]!]))[0]!;
    const at = (rows: BetRow[]) => rows.map((r) => rowBets(r)[0]!.id);
    expect(at(day.rows)).toEqual([all[0]!.id, all[1]!.id, 'between']);
    for (const o of DAY_ORDERS) {
      const ids = at(orderRows(day.rows, o, day.date, { schedule: { teams: [], games: [] }, teams: new Map() }));
      expect(Math.abs(ids.indexOf(all[0]!.id) - ids.indexOf(all[1]!.id)), o).toBe(1);
    }
    expect(tie(all, findTwin(all[1]!, all))[0]!.pair!.n).toBe(1);
  });
  it('dutches too; never one that differs, is no no brainer or is one of two already', () => {
    const d = [...dutchBets('d', [{ noBrainer: true }, { noBrainer: true, odds: 3 }]), ...dutchBets('e', [{ noBrainer: true }, { noBrainer: true, odds: 3 }])];
    expect(shape(tie(d, findTwin(d[0]!, d)))).toEqual(['dutch x2', 'dutch x2']);
    const no = (all: Bet[]) => expect(findTwin(all[0]!, all)).toBeNull();
    no([nb(), nb({ stake: 50 })]);
    no([nb({ noBrainer: false }), nb({ noBrainer: false })]);
    no([nb(), nb({ gameDate: '2026-11-21' })]);
    no([nb(), ...made(pairInputs([input(nb())]))]);
    no(d.slice(0, 2));
  });
});

describe('cards', () => {
  it('one card with ×2 in the app', () => {
    const all = made(pairInputs([input(nb({ result: 'won', gameDate: '2026-12-24' }))]));
    const cards = betCards(groupRows(all), { all });
    expect(cards).toMatchObject([{ times: 2, stake: formatMoney(200, 'real') }]);
    const row = panelRows(all, '2026-12-24', all)[0]!;
    expect(cardAmounts(row, all, false, 2).net!.text.replace(/ /g, ' ')).toBe('+R$ 120,00');
  });
  it('BT-364: every amount on it is both bets\' added up, in units and in money', () => {
    const say = (over: Partial<Bet>, unitsView = true) => {
      const all = made(pairInputs([input(nb({ gameDate: '2026-12-24', unitSize: 100, ...over }))]));
      const [card] = betCards(groupRows(all), { all, unitsView });
      return [card!.stake, cardAmounts(panelRows(all, '2026-12-24', all)[0]!, all, unitsView, card!.times).net?.text, card!.cashout?.text, card!.cashout?.netText, card!.cashout?.title].map((t) => t?.replace(/\s/g, ' '));
    };
    expect(say({ result: 'lost' })).toEqual(['2u', '-2u', undefined, undefined, undefined]);
    expect(say({ result: 'won', odds: 1.86 })).toEqual(['2u', '+1,72u', undefined, undefined, undefined]);
    // how much of the stake came back is the same for both
    expect(say({ result: 'cash-out', cashout: 80, odds: 2 })).toEqual(['2u', '-0,4u', 'Cashed out 1,6u', '-0,4u', '80% of the stake · 40% of full payout']);
    expect(say({ result: 'lost' }, false).slice(0, 2)).toEqual(['R$ 200,00', '-R$ 200,00']);
  });
  it('BT-278: two in the day’s answer, each with its own key, amounts, result and legs', () => {
    const all = made(pairInputs([input(nb({ result: 'won', gameDate: '2026-12-24' }))]));
    const { cards } = dayCards('2026-12-24', { bets: all });
    expect(cards.map((c) => c.key).sort()).toEqual(all.map((b) => `bet:${b.id}`).sort());
    const one = { twice: true, stake: formatMoney(100, 'real'), settled: true, net: 60, pill: { label: 'Won' } };
    expect(cards).toMatchObject([one, one]);
    expect(cards.map((c) => c.times)).toEqual([undefined, undefined]);
    for (const c of cards) expect(c.legs.map((l) => `bet:${l.bet}`)).toEqual([c.key]);
    expect(cards.reduce((s, c) => s + c.net, 0)).toBeCloseTo(all.reduce((s, b) => s + profit(b), 0));
    // once they differ: two still, with no mark
    expect(dayCards('2026-12-24', { bets: change(all, all[1]!.id, { label: 'x' }) }).cards.map((c) => c.twice)).toEqual([undefined, undefined]);
  });
  it('BT-278: a dutch logged twice is two as well, and a shot that went on is two under its first day', () => {
    const two = made(pairInputs(dutchBets('d', [{ noBrainer: true, gameDate: '2026-12-24' }, { noBrainer: true, odds: 3, gameDate: '2026-12-24' }]).map(input)));
    const day = dayCards('2026-12-24', { bets: two });
    expect(day.cards.map((c) => [c.kind, c.twice, c.lines.length])).toEqual([['dutch', true, 2], ['dutch', true, 2]]);
    expect(new Set(day.cards.map((c) => c.key)).size).toBe(2);
    const first = made(pairInputs([input(nb({ result: 'won', gameDate: '2026-12-24' }))])).map((b, i) => ({ ...b, rolloverId: `r${i}`, banked: true }));
    const next = made(tied(input(nb({ rolloverId: 'r0', stake: 160, gameDate: '2026-12-25' })), input(nb({ rolloverId: 'r1', stake: 160, gameDate: '2026-12-25' }))));
    const { movedOn } = dayCards('2026-12-24', { bets: [...first, ...next] });
    expect(movedOn.map((c) => [c.key, c.twice]).sort()).toEqual([['rollover:r0', true], ['rollover:r1', true]]);
  });
  it('two that differ are two cards with no mark', () => {
    const all = made(pairInputs([input(nb())]));
    const cards = betCards(groupRows(change(all, all[1]!.id, { label: 'x' })), { all: change(all, all[1]!.id, { label: 'x' }) });
    expect(cards.map((c) => c.times)).toEqual([undefined, undefined]);
  });
});

describe('the server', () => {
  const post = async (body: unknown) => (await (await api.POST(new Request('http://x', { method: 'POST', body: JSON.stringify(body) }))).json()) as Bet[];
  const patch = async (id: string, body: unknown) => one.PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify(body) }) as never, { params: Promise.resolve({ id }) } as never);
  it('keeps the tie when both are made, takes it off, puts it back', async () => {
    const [a, b] = await post(pairInputs([input(nb())]));
    expect((await db.getBet(b!.id))!.pair).toEqual({ id: a!.pair!.id, n: 2 });
    await patch(a!.id, { label: 'x' });
    expect((await db.getBet(a!.id))!.pair).toEqual(a!.pair);
    await patch(a!.id, { pair: null });
    expect((await db.getBet(a!.id))!.pair).toBeUndefined();
    await patch(a!.id, { pair: a!.pair });
    expect((await db.getBet(a!.id))!.pair).toEqual(a!.pair);
    const file = parseImport(JSON.parse(JSON.stringify(buildExport([a!], '1.0.0'))));
    expect(file).toMatchObject({ ok: true, bets: [{ input: { pair: a!.pair } }] });
  });
  it('a bet copied from one alone has no tie', async () => {
    const [a] = pairInputs([input(nb())]);
    expect((await post([a]))[0]!.pair).toBeUndefined();
  });
  it('a note from the whiteboard goes on both, only while they are the same', async () => {
    const [a, b] = await post(pairInputs([input(nb({ gameDate: '2026-12-23', betText: 'acuff 30 pts' }))]));
    const save = async (text: string) => {
      const { stamp } = (await import('@/lib/cardNotes')).noteOf((await db.getBet(a!.id))!.preAnalysis);
      return notes.PUT(new Request('http://x', { method: 'PUT', body: JSON.stringify({ of: { kind: 'bet', id: a!.id }, slot: 'pre', text, stamp }) }));
    };
    expect((await save('hot')).status).toBe(200);
    expect((await db.getBet(b!.id))!.preAnalysis).toBe('hot');
    await patch(a!.id, { pair: null });
    await save('cold');
    expect((await db.getBet(b!.id))!.preAnalysis).toBe('hot');
  });
});
