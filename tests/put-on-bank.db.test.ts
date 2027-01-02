// BT-380: a pending bet or dutch already logged becomes the next bet of a banked win.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { groupRows } from '@/lib/dutch';
import { bankPlace, offersBank, onBank, whyNotOnBank } from '@/lib/putOnBank';
import { chainLegs, chainOrder, chainSummary, detachPlan } from '@/lib/rollover';
import { buildExport, parseImport } from '@/lib/transfer';
import type { Bet } from '@/lib/types';
import { validateBet } from '@/lib/validate';
import { bet, dutchBets } from './helpers';

vi.mock('server-only', () => ({}));
process.env.TURSO_DATABASE_URL = `file:${join(mkdtempSync(join(tmpdir(), 'bt380-')), 't.db').replace(/\\/g, '/')}`;

const sizes = { real: 100, bonus: 50, hypothetical: 1000 };
const won = (over: Partial<Bet> = {}) => bet({ stake: 100, odds: 1.55, result: 'won', rolloverId: 'ro', banked: true, book: 'Betano', createdAt: '2027-01-02T12:00:00.000Z', ...over });
const put = (bets: Bet[], all: Bet[], now?: Date) => {
  const plan = onBank(bets, bankPlace(all.filter((b) => b.rolloverId === 'ro'), all)!, sizes, now);
  return [...all.filter((b) => !bets.includes(b)), ...bets.map((b) => ({ ...b, ...plan.find((p) => p.id === b.id)!.patch }) as Bet)];
};

describe('a plain bet', () => {
  it('takes all that is banked, its money and its book; its odds stay', () => {
    const win = won();
    const one = bet({ stake: 1000, odds: 1.2, money: 'hypothetical', unitSize: 1000, book: 'Bet365', bankOnWin: true, createdAt: '2027-01-02T13:00:00.000Z' });
    const after = put([one], [win, one]).find((b) => b.id === one.id)!;
    expect(after).toMatchObject({ rolloverId: 'ro', stake: 155, money: 'real', unitSize: 100, book: 'Betano', odds: 1.2, bankOnWin: false, result: 'pending' });
  });

  it('logged before the win it goes on, it is still the second bet, whatever this clock says', () => {
    const win = won();
    const one = bet({ stake: 100, odds: 1.2, createdAt: '2027-01-01T09:00:00.000Z' });
    for (const now of [new Date('2027-01-02T15:00:00Z'), new Date('2026-01-01T00:00:00Z')]) {
      const chain = put([one], [one, win], now);
      expect(chainOrder(chain).map((b) => b.id)).toEqual([win.id, one.id]);
      const s = chainSummary(chain);
      expect([s.outcome, s.stake]).toEqual(['pending', 100]);
      const row = groupRows(chain)[0]!;
      expect(row.kind === 'rollover' && row.bets.map((b) => b.id)).toEqual([win.id, one.id]);
      expect(chainSummary(chain.map((b) => ({ ...b, result: 'won' as const }))).profit).toBe(86);
      // taken out again it is a plain bet, its place forgotten
      expect(detachPlan(chain, chain.find((b) => b.id === one.id)!)[0]!.patch).toMatchObject({ rolloverId: null, joinedAt: null });
    }
  });
});

it('a dutch keeps its splits’ shares, to the cent, and is one leg', () => {
  const win = won({ stake: 100, odds: 1.57 });
  const dutch = dutchBets('d', [{ stake: 41, odds: 3.7 }, { stake: 59, odds: 2.52 }]);
  const all = put(dutch, [win, ...dutch], new Date('2027-01-02T15:00:00Z'));
  expect(all.filter((b) => b.dutchId).map((b) => b.stake)).toEqual([64.37, 92.63]);
  expect(chainLegs(all).map((l) => l.length)).toEqual([1, 2]);
  expect(chainSummary(all).outcome).toBe('pending');
});

it('what is refused, each with its sentence', () => {
  expect(whyNotOnBank([bet()])).toBeNull();
  expect(whyNotOnBank(dutchBets('d', [{}, {}]))).toBeNull();
  const no: [Bet[], RegExp][] = [
    [[bet({ result: 'won' })], /settled already/],
    [dutchBets('d', [{ result: 'lost' }, {}]), /A split of this dutch is settled/],
    [[bet({ money: 'bonus' })], /bonus money/],
    [[bet({ money: 'hypothetical', hypoBonus: true })], /hypothetical bonus/],
    [[bet({ rolloverId: 'x' })], /in a rollover/],
    [[bet({ rolloverId: 'x', ladder: { goalRungs: null, goalAmount: null, taken: false } })], /in a ladder/],
  ];
  for (const [bets, why] of no) expect(whyNotOnBank(bets)).toMatch(why);
  // the menu has it on what is pending and in no chain only; the bonus is told why
  expect([[bet()], [bet({ money: 'bonus' })], [bet({ result: 'won' })], [bet({ rolloverId: 'x' })]].map(offersBank)).toEqual([true, true, false, false]);
  expect(bankPlace([won({ banked: false })], [])).toBeNull();
});

it('the place in the chain is saved, exported, and taken back by an undo', async () => {
  const [{ createBets }, { editBet }] = await Promise.all([import('@/lib/server/db'), import('@/lib/server/editBet')]);
  const v = validateBet(bet({ stake: 100, odds: 1.2 }));
  if (!v.ok) throw new Error(v.error);
  const [one] = await createBets([v.value]);
  const on = await editBet(one!, { rolloverId: 'ro', stake: 155, joinedAt: '2027-01-02T15:00:00.000Z' });
  expect(on.ok && on.bet.joinedAt).toBe('2027-01-02T15:00:00.000Z');
  if (!on.ok) return;
  const file = parseImport(JSON.parse(JSON.stringify(buildExport([on.bet], '2027-01-02T15:00:00.000Z'))));
  expect(file.ok && file.bets[0]!.input.joinedAt).toBe('2027-01-02T15:00:00.000Z');
  const off = await editBet(on.bet, { rolloverId: null, stake: 100, joinedAt: null });
  expect(off.ok && [off.bet.joinedAt ?? null, off.bet.rolloverId, off.bet.stake]).toEqual([null, null, 100]);
});
