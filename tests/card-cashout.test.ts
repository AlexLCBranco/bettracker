// BT-117: a cashed-out card says what the cash-out paid, what it made or lost, and BT-37's woulda mark.
import { describe, expect, it } from 'vitest';
import { betCards, cardCashout, rowCard } from '@/lib/cards';
import { dayCards } from '@/lib/dayCards';
import { groupRows } from '@/lib/dutch';
import { bet } from './helpers';

const co = (over: Parameters<typeof bet>[0]) => bet({ result: 'cash-out', stake: 1000, odds: 1.88, money: 'hypothetical', ...over });

describe('the cash-out line', () => {
  it('below the stake: the amount, the net as a loss, the share on hover', () => {
    expect(cardCashout(co({ cashout: 850 }))).toEqual({
      amount: 850,
      net: -150,
      text: 'Cashed out H$ 850,00',
      netText: '-H$ 150,00',
      title: '85% of the stake · 45.21% of full payout',
    });
  });
  it('above the stake: a gain', () => {
    expect(cardCashout(co({ cashout: 1200 }))).toMatchObject({ net: 200, netText: '+H$ 200,00' });
  });
  it('equal to the stake: nothing made or lost', () => {
    expect(cardCashout(co({ cashout: 1000 }))).toMatchObject({ net: 0, netText: 'H$ 0,00' });
  });
  it('woulda won adds what it would have paid; woulda lost the words only; none adds nothing', () => {
    expect(cardCashout(co({ cashout: 850, wouldHave: 'won' }))).toMatchObject({ woulda: 'won', wouldaTitle: 'would have paid H$ 1.880,00' });
    const lost = cardCashout(co({ cashout: 850, wouldHave: 'lost' }))!;
    expect(lost.woulda).toBe('lost');
    expect(lost.wouldaTitle).toBeUndefined();
    expect(cardCashout(co({ cashout: 850 }))!.woulda).toBeUndefined();
  });
  it('in units when the view is on and the bet has a unit size', () => {
    expect(cardCashout(co({ cashout: 850, unitSize: 1000 }), true)).toMatchObject({ text: 'Cashed out 0,85u', netText: '-0,15u' });
  });
  it('none on any other result', () => {
    expect(cardCashout(bet({ result: 'won' }))).toBeNull();
    expect(rowCard({ kind: 'bet', bet: bet({ result: 'lost' }) }).cashout).toBeUndefined();
  });
  it('a single bet carries it on the card; a dutch split and a rollover bet on their line', () => {
    const single = rowCard({ kind: 'bet', bet: co({ cashout: 850 }) });
    expect(single.cashout?.text).toBe('Cashed out H$ 850,00');
    const d1 = bet({ dutchId: 'd', result: 'cash-out', cashout: 30, stake: 40, createdAt: '2026-11-20T12:00:01.000Z' });
    const d2 = bet({ dutchId: 'd', result: 'lost', stake: 30, createdAt: '2026-11-20T12:00:02.000Z' });
    const r1 = bet({ rolloverId: 'r', result: 'won', banked: true, odds: 1.5, stake: 50, createdAt: '2026-11-20T12:00:03.000Z' });
    const r2 = bet({ rolloverId: 'r', result: 'cash-out', cashout: 90, odds: 1.4, stake: 75, createdAt: '2026-11-20T12:00:04.000Z' });
    const [dutch, roll] = betCards(groupRows([d1, d2, r1, r2]));
    expect(dutch!.cashout).toBeUndefined();
    expect(dutch!.lines.map((l) => l.cashout?.netText ?? '')).toEqual(['-R$ 10,00', '']);
    expect(roll!.lines.map((l) => l.cashout?.text ?? '')).toEqual(['', 'Cashed out R$ 90,00']);
  });
});

describe('the gauntlet feed (contract)', () => {
  it('a cashed-out card carries the amount and the net', () => {
    const b = bet({ result: 'cash-out', cashout: 850, stake: 1000, odds: 1.88, wouldHave: 'lost', placedDate: '2026-12-14', gameDate: '2026-12-14' });
    const day = dayCards('2026-12-14', { bets: [b] });
    expect(day.cards[0]!.cashout).toMatchObject({ amount: 850, net: -150, woulda: 'lost' });
    // round-trips as JSON, as the route sends it
    expect(JSON.parse(JSON.stringify(day)).cards[0].cashout).toMatchObject({ amount: 850, net: -150 });
  });
});
