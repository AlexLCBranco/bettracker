// BT-99: every card of a day's answer says whether it is settled and what it won or lost, as the Bets table's profit.
import { describe, expect, it } from 'vitest';
import { dayCards } from '@/lib/dayCards';
import { dutchSummary, dutchWithShots } from '@/lib/dutch';
import { profit } from '@/lib/money';
import { chainSummary } from '@/lib/rollover';
import { bet, dutchBets } from './helpers';

const at = (i: number) => `2026-11-20T13:00:0${i}.000Z`;

const win = bet({ betText: 'win', result: 'won', stake: 100, odds: 2 });
const loss = bet({ betText: 'loss', result: 'lost', stake: 50 });
const cashOut = bet({ betText: 'cash out', result: 'cash-out', stake: 100, cashout: 140 });
const bonusWin = bet({ betText: 'bonus win', money: 'bonus', result: 'won', stake: 25, odds: 3 });
const pending = bet({ betText: 'pending' });
const dutch = dutchBets('d-won', [
  { stake: 60, odds: 2.5, result: 'won' },
  { stake: 40, odds: 3, result: 'lost' },
]);
const rollover = [
  bet({ rolloverId: 'ro-lost', betText: 'first', stake: 50, odds: 1.5, result: 'won', banked: true, createdAt: at(1) }),
  bet({ rolloverId: 'ro-lost', betText: 'second', stake: 75, odds: 1.4, result: 'lost', createdAt: at(2) }),
];
// a dutch whose winning split started a shot: dutch + shot count as one bet
const block = [
  ...dutchBets('d-shot', [
    { stake: 60, odds: 2.5, result: 'won', rolloverId: 'ro-shot', banked: true },
    { stake: 60, odds: 2.5, result: 'lost' },
  ]),
  bet({ rolloverId: 'ro-shot', betText: 'shot second', stake: 150, odds: 1.6, result: 'won', createdAt: at(3) }),
];
const all = [win, loss, cashOut, bonusWin, pending, ...dutch, ...rollover, ...block];
const cards = dayCards('2026-11-20', { bets: all }).cards;
const card = (key: string) => cards.find((c) => c.key === key)!;

describe('BT-99: each day card says what it won or lost', () => {
  it('gives every card the net the Bets table shows', () => {
    expect(card(`bet:${win.id}`)).toMatchObject({ settled: true, net: profit(win) });
    expect(card(`bet:${loss.id}`)).toMatchObject({ settled: true, net: profit(loss) });
    expect(card(`bet:${cashOut.id}`)).toMatchObject({ settled: true, net: profit(cashOut) });
    expect(card(`bet:${bonusWin.id}`)).toMatchObject({ settled: true, net: profit(bonusWin) });
    expect(card('dutch:d-won')).toMatchObject({ settled: true, net: dutchSummary(dutch).profit });
    expect(card('rollover:ro-lost')).toMatchObject({ settled: true, net: chainSummary(rollover, all).profit });
    // the figures themselves: +100, −50, +40, the bonus's winnings only (+50), +90 − 40, the first stake lost
    expect([win, loss, cashOut, bonusWin].map((b) => card(`bet:${b.id}`).net)).toEqual([100, -50, 40, 50]);
    expect([card('dutch:d-won').net, card('rollover:ro-lost').net]).toEqual([50, -50]);
  });

  it('only the pending card is not settled, with a net of 0', () => {
    expect(card(`bet:${pending.id}`)).toMatchObject({ settled: false, net: 0 });
    expect(cards.filter((c) => !c.settled).map((c) => c.key)).toEqual([`bet:${pending.id}`]);
  });

  it('a dutch and the shot its split started add up once: the dutch card carries the block, the shot 0', () => {
    const shot = block.filter((b) => b.rolloverId);
    const whole = dutchWithShots(block.filter((b) => b.dutchId), [shot]).profit;
    expect(whole).toBe(-60 + (150 * 1.6 - 60));
    expect(card('dutch:d-shot')).toMatchObject({ settled: true, net: whole });
    expect(card('rollover:ro-shot')).toMatchObject({ settled: true, net: 0 });
  });

  it('an open rollover and a dutch with a split to settle are not settled', () => {
    const open = [bet({ rolloverId: 'ro-open', stake: 50, odds: 1.5, result: 'won', banked: true })];
    const half = dutchBets('d-half', [{ result: 'won' }, { result: 'pending' }]);
    const c = dayCards('2026-11-20', { bets: [...open, ...half] }).cards;
    expect(c.map((x) => [x.key, x.settled, x.net])).toEqual(
      expect.arrayContaining([
        ['rollover:ro-open', false, 0],
        ['dutch:d-half', false, 0],
      ]),
    );
  });

  it('the stamp changes when a card is settled', () => {
    const before = dayCards('2026-11-20', { bets: [pending] }).stamp;
    expect(dayCards('2026-11-20', { bets: [{ ...pending, result: 'won' }] }).stamp).not.toBe(before);
  });
});
